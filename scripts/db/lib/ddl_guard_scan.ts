// Which schema files a LOADER re-applies, and which of their top-level statements take an
// AccessExclusiveLock on a table that already exists — the static half of the lock-hygiene
// gate (docs/plans/postgres-lock-hygiene-v1.md, T4). The dynamic half,
// warm_reapply_locks.data.test.ts, runs the same files against Postgres.
//
// There is no migration ledger here: a loader re-applies its schema files on every run, so
// every top-level `ALTER TABLE` and `DROP INDEX` in one of them runs against the live,
// served table on every publish — and takes its AccessExclusiveLock even when it changes
// nothing. The `ensure_*` helpers in 210_ddl_guards.sql exist so that a reconcile can say
// what it wants without paying that lock; this scan is what keeps a new bare ALTER out.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { splitSqlStatements } from "./split_sql";

const SCRIPTS = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
export const SCHEMA_DIR = path.join(SCRIPTS, "db/schema/pg");

const tsIn = (dir: string, re: RegExp) =>
  readdirSync(path.join(SCRIPTS, dir))
    .filter((f) => re.test(f) && !f.endsWith(".test.ts"))
    .map((f) => path.join(dir, f));

/** Source files that apply schema files on a loader's path. `load_*.ts` and the shared
 *  libs they call, the person resolver, the prices ingest, the КЗК rejoin — and every
 *  module a loader imports from outside `scripts/db/` (`load_agri_pg.ts` delegates its
 *  whole body to `scripts/agri/ingest.ts`). Derived, not listed, for the reason
 *  reload_visibility_map.data.test.ts gives: a hand list misses the next loader. */
export const applierSources = (): string[] => {
  const loaders = tsIn("db", /^load_.*\.ts$/);
  const delegates = loaders.flatMap((f) => {
    const src = readFileSync(path.join(SCRIPTS, f), "utf8");
    return [...src.matchAll(/from "(\.\.\/[^"]+)"/g)]
      .map((m) => path.normalize(path.join("db", m[1])))
      .filter((p) => !p.startsWith("db/") && !p.startsWith(".."))
      .map((p) => (p.endsWith(".ts") ? p : `${p}.ts`));
  });
  return [
    ...new Set([
      ...loaders,
      ...tsIn("db/lib", /\.ts$/),
      ...tsIn("prices", /\.ts$/),
      "person/resolve_persons.ts",
      "procurement/kzk_rejoin.ts",
      ...delegates,
    ]),
  ]
    .filter((p) => existsSync(path.join(SCRIPTS, p)))
    .sort();
};

/** Every `NNN_name.sql` an applier source names that exists in schema/pg. */
export const loaderAppliedFiles = (): string[] => {
  const names = new Set<string>();
  for (const src of applierSources()) {
    const text = readFileSync(path.join(SCRIPTS, src), "utf8");
    for (const m of text.matchAll(/\b(\d{3}_[a-z0-9_]+\.sql)\b/g))
      if (existsSync(path.join(SCHEMA_DIR, m[1]))) names.add(m[1]);
  }
  return [...names].sort();
};

/** A statement with its leading comments — `--` lines and `/* … *\/` blocks — removed: the
 *  prefix is what is scanned. Prose that mentions a keyword is not an occurrence of it. */
export const head = (stmt: string): string => {
  let s = stmt.trimStart();
  for (;;) {
    if (s.startsWith("--")) {
      const nl = s.indexOf("\n");
      s = nl < 0 ? "" : s.slice(nl + 1).trimStart();
    } else if (s.startsWith("/*")) {
      const end = s.indexOf("*/");
      s = end < 0 ? "" : s.slice(end + 2).trimStart();
    } else return s.trimEnd();
  }
};

/** A top-level statement that rebuilds or bulk-fills a relation. */
const REBUILD_HEAD =
  /^(CREATE\s+(?:UNLOGGED\s+)?MATERIALIZED\s+VIEW|REFRESH\s+MATERIALIZED\s+VIEW|DROP\s+(?:TABLE|MATERIALIZED\s+VIEW)|TRUNCATE|INSERT\s+INTO)\b/i;

/** True when one of the file's TOP-LEVEL statements rebuilds or bulk-fills a relation —
 *  locking it is what the file is for, and probing it would be slow. Read off statement
 *  heads, never the raw text: a comment or a function body that mentions `DROP TABLE` does
 *  not make a file a rebuild. */
export const rebuildsByDesign = (sql: string): boolean =>
  splitSqlStatements(sql).some((s) => REBUILD_HEAD.test(head(s)));

const ident = String.raw`("?[\w$]+"?(?:\."?[\w$]+"?)?)`;
const unq = (s: string) => s.replace(/"/g, "").replace(/^public\./, "");

export type Violation = { file: string; statement: string };

/**
 * Top-level statements in `sql` that lock an existing table on every apply:
 *   • `ALTER TABLE t …` — unless an earlier statement in the same file creates `t` FRESH
 *     (a `CREATE TABLE` without IF NOT EXISTS, i.e. after a DROP): then the table is new in
 *     this transaction and nothing else can be reading it;
 *   • `DROP INDEX i` — unless nothing in the file creates `i` again. A drop with no matching
 *     CREATE is a TOMBSTONE, a no-op once the index is gone; a drop followed by its own
 *     CREATE is the rebuild-every-apply idiom `ensure_index` replaces.
 * Statements inside `DO` blocks and function bodies are not scanned — the dynamic gate
 * covers those.
 */
export const scanSql = (file: string, sql: string): Violation[] => {
  const stmts = splitSqlStatements(sql).map(head).filter(Boolean);
  const out: Violation[] = [];
  const fresh = new Set<string>();
  const createdIndexes = new Set(
    stmts.flatMap((s) => {
      const m = s.match(
        new RegExp(
          String.raw`^CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?${ident}`,
          "i",
        ),
      );
      return m ? [unq(m[1])] : [];
    }),
  );
  for (const s of stmts) {
    const create = s.match(
      new RegExp(
        String.raw`^CREATE\s+(?:UNLOGGED\s+)?TABLE\s+(?!IF\s+NOT\s+EXISTS)${ident}`,
        "i",
      ),
    );
    if (create) fresh.add(unq(create[1]));
    const alter = s.match(
      new RegExp(
        String.raw`^ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?${ident}`,
        "i",
      ),
    );
    if (alter && !fresh.has(unq(alter[1])))
      out.push({ file, statement: s.split("\n")[0] });
    const drop = s.match(
      new RegExp(
        String.raw`^DROP\s+INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+EXISTS\s+)?${ident}`,
        "i",
      ),
    );
    if (drop && createdIndexes.has(unq(drop[1])))
      out.push({ file, statement: s.split("\n")[0] });
  }
  return out;
};

/**
 * Loader-applied files that take an AccessExclusiveLock on purpose, with the reason. A file
 * here is skipped by BOTH gates, so each entry has to say why the lock is the design rather
 * than an accident — and an entry whose file stops being loader-applied fails the static
 * gate, so the list cannot outlive its reason.
 */
export const AE_BY_DESIGN: Record<string, string> = {};
