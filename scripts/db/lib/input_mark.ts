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
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PoolClient } from "pg";

const SCHEMA_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../schema/pg",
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
