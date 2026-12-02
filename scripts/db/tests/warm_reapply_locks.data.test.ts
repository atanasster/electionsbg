// Re-applying a loader's schema file to a WARM database must not take an
// AccessExclusiveLock on anything that already existed — the dynamic half of the
// lock-hygiene gate (docs/plans/postgres-lock-hygiene-v1.md, T4). The static half,
// ../schema/ddl_guard.test.ts, reads the SQL; this runs it, because only the engine knows
// which lock a statement actually takes (`ADD COLUMN IF NOT EXISTS` takes its
// AccessExclusiveLock BEFORE it finds the column already there) and only this sees
// inside `DO` blocks.
//
// Each file runs in its own transaction that is ROLLED BACK, under a short lock_timeout
// so a busy table fails fast instead of queueing. Views are exempt — `CREATE OR REPLACE
// VIEW` takes a brief AccessExclusiveLock on the view itself, which the plan accepts.
// Files that rebuild a matview or a table by design (AE_BY_DESIGN, plus any file whose
// TOP-LEVEL statements create or refresh a matview, rebuild a table or bulk-load one —
// `rebuildsByDesign`) are skipped: they are both slow and expected to lock.
//
// Pinned to the local database: this applies schema files and must never reach the
// serving one, whatever DATABASE_URL the shell carries.

import { test, afterAll, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  dbReachable,
  end,
  exec,
  pinLocalDatabase,
  withClient,
} from "../lib/pg";
import {
  AE_BY_DESIGN,
  SCHEMA_DIR,
  loaderAppliedFiles,
  rebuildsByDesign,
} from "../lib/ddl_guard_scan";
import { reportSkip } from "../../lib/report_skip";

afterAll(async () => {
  await end();
});

pinLocalDatabase();
const haveDb = await dbReachable();
const skip = haveDb ? false : "Postgres unreachable";
reportSkip(import.meta.url, skip);

const sqlOf = (f: string) => fs.readFileSync(path.join(SCHEMA_DIR, f), "utf8");

const PROBED = loaderAppliedFiles().filter(
  (f) => !(f in AE_BY_DESIGN) && !rebuildsByDesign(sqlOf(f)),
);

test.skipIf(skip)("the probe set is not vacuous", () => {
  expect(PROBED.length).toBeGreaterThan(50);
  // 003 carries the largest ensure_column block; prose mentioning DROP TABLE once kept it out.
  expect(PROBED).toContain("003_tr_search.sql");
});

type Client = Parameters<Parameters<typeof withClient>[0]>[0];

/** Apply `sql` in a rolled-back transaction and return the pre-existing tables and matviews
 *  it locked AccessExclusive. */
const lockedBy = async (c: Client, sql: string): Promise<string[]> => {
  const { rows: before } = await c.query<{ oid: number }>(
    `SELECT oid FROM pg_class WHERE relkind IN ('r', 'p', 'm')`,
  );
  const existed = new Set(before.map((r) => Number(r.oid)));
  await c.query("BEGIN");
  try {
    await c.query("SET LOCAL lock_timeout = '1s'");
    await c.query(sql);
    const { rows } = await c.query<{ oid: number; relname: string }>(
      `SELECT c.oid, c.relname FROM pg_locks l JOIN pg_class c ON c.oid = l.relation
        WHERE l.pid = pg_backend_pid() AND l.mode = 'AccessExclusiveLock'
          AND c.relkind IN ('r', 'p', 'm')`,
    );
    return rows.filter((r) => existed.has(Number(r.oid))).map((r) => r.relname);
  } finally {
    await c.query("ROLLBACK");
  }
};

const isLockTimeout = (e: unknown) =>
  (e as { code?: string } | null)?.code === "55P03";

test.skipIf(skip)(
  "no loader-applied file locks an existing table or matview on a warm re-apply",
  { timeout: 600_000 },
  async () => {
    await exec("SELECT 1"); // installs the 210 helpers, as every loader does
    const offenders: string[] = [];
    await withClient(async (c) => {
      for (const f of PROBED) {
        const sql = sqlOf(f);
        try {
          // A concurrent test worker holding a table can time the probe out; that says
          // nothing about the file, so it gets one more try before it is reported.
          const locked = await lockedBy(c, sql).catch((e) =>
            isLockTimeout(e) ? lockedBy(c, sql) : Promise.reject(e),
          );
          for (const rel of locked) offenders.push(`${f}: ${rel}`);
        } catch (e) {
          offenders.push(
            isLockTimeout(e)
              ? `${f}: lock_timeout twice — another session held a table it needs`
              : `${f}: failed to apply — ${(e as Error).message}`,
          );
        }
      }
    });
    expect(
      offenders,
      "use the ensure_* helpers in 210_ddl_guards.sql, or add the file to AE_BY_DESIGN with a reason",
    ).toEqual([]);
  },
);
