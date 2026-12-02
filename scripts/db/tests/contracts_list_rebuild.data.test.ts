// rebuild_contracts_list() (000_search_fns.sql) recreates the contracts_list view ONLY when
// its shape changed — the decision that keeps five per-load migrations from taking an
// AccessExclusiveLock on the contracts browser's view to recreate it byte-identically
// (docs/plans/postgres-lock-hygiene-v1.md). That decision is now also the ONLY thing that
// makes the view pick up a new `contracts` column (`SELECT c.*` is frozen at CREATE), so
// both directions are pinned here:
//   • nothing changed       → same view OID (skipped);
//   • a column was added    → new OID, and the view carries the column;
//   • the stamp was cleared → new OID, and the stamp is written back.
// The view's OID is the witness: a DROP + CREATE always mints a new one.
//
// All in one rolled-back transaction. Adding a column to `contracts` takes an
// AccessExclusiveLock until the rollback, so it is bounded by a short lock_timeout rather
// than queueing behind a long reader.

import { test, afterAll } from "vitest";
import assert from "node:assert/strict";
import { allRows, dbReachable, end, exec, withClient } from "../lib/pg";
import { reportSkip } from "../../lib/report_skip";

afterAll(async () => {
  await end();
});

const haveDb = await dbReachable();
const haveContracts =
  haveDb &&
  (
    await allRows<{ ok: boolean }>(
      `SELECT to_regclass('public.contracts') IS NOT NULL
          AND to_regprocedure('public.rebuild_contracts_list()') IS NOT NULL AS ok`,
    )
  )[0]?.ok === true;
const skip = !haveDb
  ? "Postgres unreachable"
  : !haveContracts
    ? "no contracts table / rebuild_contracts_list() on this database"
    : false;
reportSkip(import.meta.url, skip);

test.skipIf(skip)(
  "contracts_list is rebuilt exactly when its shape changed",
  async () => {
    await exec("SELECT 1");
    await withClient(async (c) => {
      const viewOid = async (): Promise<number | null> =>
        (await c.query(`SELECT to_regclass('public.contracts_list')::oid AS o`))
          .rows[0].o;
      const rebuild = () => c.query(`SELECT rebuild_contracts_list()`);

      await c.query("BEGIN");
      try {
        await c.query("SET LOCAL lock_timeout = '5s'");
        await rebuild(); // stamp, whatever the starting state
        const stamped = await viewOid();

        await rebuild();
        assert.equal(
          await viewOid(),
          stamped,
          "unchanged shape: rebuild_contracts_list() recreated the view anyway",
        );

        await c.query(`ALTER TABLE contracts ADD COLUMN zz_rebuild_probe int`);
        await rebuild();
        const afterColumn = await viewOid();
        assert.notEqual(
          afterColumn,
          stamped,
          "a new contracts column did not force a rebuild — contracts_list would never expose it",
        );
        const { rows: col } = await c.query(
          `SELECT 1 FROM pg_attribute WHERE attrelid = 'contracts_list'::regclass
              AND attname = 'zz_rebuild_probe'`,
        );
        assert.equal(col.length, 1, "the rebuilt view lacks the new column");

        await c.query(`COMMENT ON VIEW contracts_list IS NULL`);
        await rebuild();
        assert.notEqual(
          await viewOid(),
          afterColumn,
          "a view with no stamp was not rebuilt",
        );
        const { rows: stamp } = await c.query(
          `SELECT obj_description('contracts_list'::regclass, 'pg_class') AS d`,
        );
        assert.match(String(stamp[0].d), /^sig:[0-9a-f]{32}$/);
      } finally {
        await c.query("ROLLBACK");
      }
    });
  },
);
