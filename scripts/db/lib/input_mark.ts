// Skip a derived-cache rebuild when nothing it reads has changed since the last build.
// docs/plans/nightly-speed-v1.md B6/B10.
//
// The fingerprint of a table is its relfilenode (moves on TRUNCATE, VACUUM FULL, a
// non-concurrent REFRESH or DROP+CREATE) plus the cumulative insert/update/delete
// counters from pg_stat_all_tables (move on every committed write, CONCURRENT refreshes
// included). Hashing CONTENT would cost as much as the rebuilds this gate exists to
// avoid — the agri inputs alone are ~3M rows.
//
// Every way the counters can be wrong errs toward REBUILDING, never toward a stale skip:
//
//   - a crash or pg_stat_reset() zeroes the counters, so the fingerprint differs;
//   - an absent table hashes as "absent", so its arrival differs;
//   - a write still uncommitted when the mark is taken is counted on a later run, which
//     then differs.
//
// The one direction that would skip wrongly — a committed write whose counters were not
// yet flushed — cannot happen across loaders: Postgres flushes a backend's pending stats
// when it exits, and every loader closes its pool before the next step starts. Do not
// call this from inside a process that has just written one of its own inputs.
//
// Extra strings (a migration file's sha, a projection version) go in `extra`, so a
// definition change forces a rebuild even when no input moved.

import { createHash } from "node:crypto";
import { globSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PoolClient } from "pg";

const SCHEMA_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../schema/pg",
);
const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

/** `--force` on the command line, or FORCE_REBUILD=1, bypasses every gate. */
export const forceRebuild = (): boolean =>
  process.argv.includes("--force") || process.env.FORCE_REBUILD === "1";

/** sha256 of a schema file, for `extra` — a changed definition must rebuild. */
export const schemaFileSha = (file: string): string =>
  createHash("sha256")
    .update(readFileSync(path.join(SCHEMA_DIR, file)))
    .digest("hex");

const ensureMarkTable = async (c: PoolClient): Promise<void> => {
  if (
    (
      await c.query<{ r: string | null }>(
        "SELECT to_regclass('public.pipeline_input_mark')::text AS r",
      )
    ).rows[0].r
  )
    return;
  await c.query(
    readFileSync(path.join(SCHEMA_DIR, "211_pipeline_input_mark.sql"), "utf8"),
  );
};

/** One line per input, in the caller's order, then the extras — hashed together. */
export const inputFingerprint = async (
  c: PoolClient,
  tables: readonly string[],
  extra: readonly string[] = [],
): Promise<string> => {
  const { rows } = await c.query<{ name: string; line: string }>(
    `SELECT t.name,
            coalesce(
              c.relfilenode::text || ':' || coalesce(s.n_tup_ins, 0) || ':' ||
              coalesce(s.n_tup_upd, 0) || ':' || coalesce(s.n_tup_del, 0),
              'absent') AS line
       FROM unnest($1::text[]) AS t(name)
       LEFT JOIN pg_class c ON c.oid = to_regclass('public.' || t.name)
       LEFT JOIN pg_stat_all_tables s ON s.relid = c.oid`,
    [tables],
  );
  const byName = new Map(rows.map((r) => [r.name, r.line]));
  const h = createHash("sha256");
  for (const t of tables) h.update(`${t}=${byName.get(t) ?? "absent"}\n`);
  for (const e of extra) h.update(`+${e}\n`);
  return h.digest("hex");
};

export const readMark = async (
  c: PoolClient,
  name: string,
): Promise<string | null> => {
  await ensureMarkTable(c);
  const { rows } = await c.query<{ fingerprint: string }>(
    "SELECT fingerprint FROM pipeline_input_mark WHERE name = $1",
    [name],
  );
  return rows[0]?.fingerprint ?? null;
};

export const writeMark = async (
  c: PoolClient,
  name: string,
  fingerprint: string,
): Promise<void> => {
  await ensureMarkTable(c);
  await c.query(
    `INSERT INTO pipeline_input_mark (name, fingerprint) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET fingerprint = EXCLUDED.fingerprint, built_at = now()`,
    [name, fingerprint],
  );
};

/** Drop a mark so the next run rebuilds (e.g. after a path that rebuilt the cache
 *  without going through the gated loader). A missing table is already "no mark". */
export const clearMark = async (c: PoolClient, name: string): Promise<void> => {
  if (
    (
      await c.query<{ r: string | null }>(
        "SELECT to_regclass('public.pipeline_input_mark')::text AS r",
      )
    ).rows[0].r
  )
    await c.query("DELETE FROM pipeline_input_mark WHERE name = $1", [name]);
};

/** Are all of these matviews populated? A WITH NO DATA matview raises 55000 on read, so
 *  a skip is only safe when every output is actually built. */
export const matviewsPopulated = async (
  c: PoolClient,
  names: readonly string[],
): Promise<boolean> => {
  const { rows } = await c.query<{ ok: boolean }>(
    `SELECT count(*) = cardinality($1::text[]) AS ok
       FROM pg_class
      WHERE oid IN (SELECT to_regclass('public.' || n) FROM unnest($1::text[]) n)
        AND relispopulated`,
    [names],
  );
  return rows[0].ok;
};

// ── Content fingerprints (B6) ────────────────────────────────────────────────
// The counters above move on every reload, including one that rewrites identical
// rows — which most nightly loaders do (TR is TRUNCATE + COPY every night). For a
// gate whose inputs are reloaded nightly but rarely CHANGE, fingerprint the content.

/** Order-independent content hash of each relation: row count plus the sum of a
 *  64-bit hash of every row's text. No sort, one sequential scan per table. A table
 *  that is absent hashes as "absent". `predicate` narrows one table to the rows a
 *  consumer reads (a SQL boolean over alias `t`); `exclude` drops columns the
 *  consumer does not read — a `person_id` a later step rewrites, say — so a change
 *  there does not count as a change of input. */
export type ContentSpec =
  | string
  | { table: string; predicate?: string; exclude?: readonly string[] };

export const contentFingerprint = async (
  c: PoolClient,
  tables: readonly ContentSpec[],
): Promise<string> => {
  const h = createHash("sha256");
  for (const spec of tables) {
    const s = typeof spec === "string" ? { table: spec } : spec;
    const where = s.predicate ? ` WHERE ${s.predicate}` : "";
    const present = (
      await c.query<{ r: string | null }>(
        "SELECT to_regclass('public.' || $1)::text AS r",
        [s.table],
      )
    ).rows[0].r;
    if (!present) {
      h.update(`${s.table}=absent\n`);
      continue;
    }
    let row = "t";
    if (s.exclude?.length) {
      const { rows: cols } = await c.query<{ attname: string }>(
        `SELECT attname FROM pg_attribute
          WHERE attrelid = to_regclass('public.' || $1) AND attnum > 0
            AND NOT attisdropped AND NOT (attname = ANY($2::text[]))
          ORDER BY attnum`,
        [s.table, s.exclude],
      );
      row = `ROW(${cols.map((x) => `t."${x.attname.replace(/"/g, '""')}"`).join(", ")})`;
    }
    const { rows } = await c.query<{ n: string; s: string }>(
      `SELECT count(*)::text AS n,
              coalesce(sum(hashtextextended(${row}::text, 0)::numeric), 0)::text AS s
         FROM ${s.table} t${where}`,
    );
    const label = s.exclude?.length ? `-${s.exclude.join(",")}` : "";
    h.update(`${s.table}${label}${where}=${rows[0].n}:${rows[0].s}\n`);
  }
  return h.digest("hex");
};

/** sha256 over the (path, size, mtime) of every file under `roots` (files or
 *  directories, relative to `repoRoot`; a `*` segment is a glob). Reads no file
 *  content, so it costs a directory walk. A rewrite with identical bytes still moves
 *  mtime — that rebuilds, which is the safe direction. */
export const fileTreeFingerprint = (
  repoRoot: string,
  roots: readonly string[],
): string => {
  const h = createHash("sha256");
  const walk = (p: string): void => {
    let st: import("node:fs").Stats;
    try {
      st = statSync(p);
    } catch {
      h.update(`${path.relative(repoRoot, p)}=absent\n`);
      return;
    }
    if (st.isDirectory()) {
      for (const e of readdirSync(p).sort()) walk(path.join(p, e));
      return;
    }
    h.update(`${path.relative(repoRoot, p)}=${st.size}:${st.mtimeMs}\n`);
  };
  for (const r of roots) {
    const matches = r.includes("*")
      ? globSync(r, { cwd: repoRoot }).sort()
      : [r];
    if (!matches.length) h.update(`${r}=no-match\n`);
    for (const m of matches) walk(path.join(repoRoot, m));
  }
  return h.digest("hex");
};

/** sha256 over a module and every repo-local module it imports, transitively — so a
 *  code change anywhere the build can reach rebuilds. Follows relative specifiers and
 *  the `@/` alias (→ src/), in `from "…"`, `import("…")` and bare `import "…"`, to
 *  .ts/.tsx files (a `.js` specifier resolves to its .ts source); packages are not
 *  followed. */
export const sourceClosure = (entry: string): string[] => {
  const seen = new Set<string>();
  const resolve = (from: string, spec: string): string | null => {
    const raw = spec.startsWith("@/")
      ? path.join(REPO_ROOT, "src", spec.slice(2))
      : path.resolve(path.dirname(from), spec);
    const base = raw.replace(/\.js$/, "");
    for (const cand of [
      base,
      `${base}.ts`,
      `${base}.tsx`,
      path.join(base, "index.ts"),
      path.join(base, "index.tsx"),
    ])
      try {
        if (statSync(cand).isFile()) return cand;
      } catch {
        /* next */
      }
    return null;
  };
  const visit = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    if (!/\.tsx?$/.test(file)) return;
    const src = readFileSync(file, "utf8");
    for (const m of src.matchAll(
      /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)["']((?:\.{1,2}|@)\/[^"']+)["']/g,
    )) {
      const dep = resolve(file, m[1]);
      if (dep) visit(dep);
    }
  };
  visit(path.resolve(entry));
  return [...seen].sort();
};

export const sourceClosureSha = (entry: string): string => {
  const h = createHash("sha256");
  // Paths relative to the repo root, so the same tree hashes the same from any checkout.
  for (const f of sourceClosure(entry))
    h.update(`${path.relative(REPO_ROOT, f)}\n`).update(readFileSync(f));
  return h.digest("hex");
};

/** Every mark whose name starts with `prefix`, keyed by the rest of the name. */
export const readMarksByPrefix = async (
  c: PoolClient,
  prefix: string,
): Promise<Map<string, string>> => {
  await ensureMarkTable(c);
  const { rows } = await c.query<{ name: string; fingerprint: string }>(
    "SELECT name, fingerprint FROM pipeline_input_mark WHERE starts_with(name, $1)",
    [prefix],
  );
  return new Map(rows.map((r) => [r.name.slice(prefix.length), r.fingerprint]));
};

/** Replace every mark under `prefix` with `marks` (names relative to the prefix), so a
 *  key that disappeared loses its mark. Run it inside the transaction that wrote the
 *  data the marks describe, so the two commit together. */
export const replaceMarksByPrefix = async (
  c: PoolClient,
  prefix: string,
  marks: ReadonlyMap<string, string>,
): Promise<void> => {
  await ensureMarkTable(c);
  await c.query("DELETE FROM pipeline_input_mark WHERE starts_with(name, $1)", [
    prefix,
  ]);
  await c.query(
    `INSERT INTO pipeline_input_mark (name, fingerprint)
     SELECT $1 || k, v FROM unnest($2::text[], $3::text[]) AS m(k, v)`,
    [prefix, [...marks.keys()], [...marks.values()]],
  );
};
