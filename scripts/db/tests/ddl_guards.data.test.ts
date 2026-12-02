// 210_ddl_guards.sql — the catalog-guarded `ensure_*` helpers every reconcile calls.
//
// What these assert, and why each one matters:
//   • The runner bootstrap (`exec()` → ensureDdlGuards) leaves the helpers installed and
//     stamped with the CURRENT file's md5, so an edit to 210 reaches a database on its
//     next load without a hand-bumped version.
//   • The WARM path takes no AccessExclusiveLock — the whole point of the file. A helper
//     that ran its DDL anyway would bring back the per-load lock on every served table.
//   • A changed CHECK still reaches a warm database (ensure_constraint rebuilds on a
//     definition mismatch), and an argument the engine spells differently RAISES instead of
//     re-running its DDL on every load.
//
// Every probe runs inside a transaction that is rolled back, against a TEMP table.

import { test, afterAll } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  allRows,
  dbReachable,
  ddlGuardsStamp,
  end,
  exec,
  withClient,
} from "../lib/pg";
import { reportSkip } from "../../lib/report_skip";

afterAll(async () => {
  await end();
});

const haveDb = await dbReachable();
const skipDb = haveDb ? false : "Postgres unreachable";
reportSkip(import.meta.url, skipDb);

const GUARDS_SQL = fs.readFileSync(
  path.resolve(import.meta.dirname, "../schema/pg/210_ddl_guards.sql"),
  "utf8",
);

/** Run `body` in a rolled-back transaction over a fresh temp table `_g`. */
const inTx = async <T>(
  body: (q: (sql: string) => Promise<Record<string, unknown>[]>) => Promise<T>,
): Promise<T> =>
  withClient(async (c) => {
    await c.query("BEGIN");
    try {
      await c.query(
        "CREATE TEMP TABLE _g (a int NOT NULL, b int DEFAULT 1, CONSTRAINT g_ck CHECK (a > 0))",
      );
      return await body((sql) => c.query(sql).then((r) => r.rows));
    } finally {
      await c.query("ROLLBACK");
    }
  });

const AE_HELD = `SELECT c.relname FROM pg_locks l JOIN pg_class c ON c.oid = l.relation
                  WHERE l.pid = pg_backend_pid() AND l.mode = 'AccessExclusiveLock'
                    AND c.relname = '_g'`;

test.skipIf(skipDb)(
  "exec() installs the helpers stamped with the current file",
  async () => {
    await exec("SELECT 1");
    const [row] = await allRows<{ stamp: string | null }>(
      `SELECT obj_description(to_regprocedure('public.ensure_column(text,text,text)'), 'pg_proc') AS stamp`,
    );
    assert.equal(row.stamp, ddlGuardsStamp(GUARDS_SQL));
  },
);

test.skipIf(skipDb)(
  "the warm path of every helper takes no AccessExclusiveLock",
  async () => {
    await exec("SELECT 1");
    await inTx(async (q) => {
      // `_g` was created in this transaction, so it already holds AccessExclusive; the
      // all-false row is the witness that no helper reached its DDL. The test below checks
      // the lock itself on a pre-existing table.
      const before = (await q(AE_HELD)).length;
      const [r] = await q(`SELECT
        ensure_column('_g', 'a', 'ALTER TABLE _g ADD COLUMN a int') AS c,
        drop_column_if_present('_g', 'zz') AS dc,
        ensure_constraint('_g', 'g_ck', 'ALTER TABLE _g ADD CONSTRAINT g_ck CHECK (a > 0)',
                          'CHECK ((a > 0))') AS k,
        drop_constraint_if_present('_g', 'zz') AS dk,
        ensure_column_nullability('_g', 'a', true) AS n,
        ensure_column_type('_g', 'b', 'integer') AS t`);
      assert.deepEqual(r, {
        c: false,
        dc: false,
        k: false,
        dk: false,
        n: false,
        t: false,
      });
      assert.equal((await q(AE_HELD)).length, before);
    });
  },
);

test.skipIf(skipDb)(
  "the warm path takes no lock on a pre-existing table",
  async () => {
    await exec("SELECT 1");
    const [{ rel }] = await allRows<{ rel: string | null }>(
      `SELECT to_regclass('public.contracts')::text AS rel`,
    );
    if (!rel) return;
    await withClient(async (c) => {
      await c.query("BEGIN");
      try {
        await c.query(
          `SELECT ensure_column('contracts', 'key', 'ALTER TABLE contracts ADD COLUMN key text')`,
        );
        const { rows } = await c.query(
          `SELECT 1 FROM pg_locks WHERE pid = pg_backend_pid()
            AND relation = 'contracts'::regclass AND mode = 'AccessExclusiveLock'`,
        );
        assert.equal(
          rows.length,
          0,
          "ensure_column locked contracts on its warm path",
        );
      } finally {
        await c.query("ROLLBACK");
      }
    });
  },
);

test.skipIf(skipDb)(
  "a changed CHECK is rebuilt, an unchanged one is not",
  async () => {
    await exec("SELECT 1");
    await inTx(async (q) => {
      const [r] = await q(`SELECT ensure_constraint('_g', 'g_ck',
        'ALTER TABLE _g ADD CONSTRAINT g_ck CHECK (a > 1)', 'CHECK ((a > 1))') AS ran`);
      assert.equal(r.ran, true);
      const [d] = await q(
        `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'g_ck'
          AND conrelid = '_g'::regclass`,
      );
      assert.equal(d.def, "CHECK ((a > 1))");
    });
  },
);

test.skipIf(skipDb)(
  "ensure_index rebuilds a changed definition and leaves a matching one alone",
  async () => {
    await exec("SELECT 1");
    await inTx(async (q) => {
      await q("CREATE INDEX g_ix ON _g (a)");
      const def = async () =>
        String((await q(`SELECT pg_get_indexdef('g_ix'::regclass) AS d`))[0].d);
      const was = await def();
      const [same] = await q(
        `SELECT ensure_index('g_ix', 'CREATE INDEX g_ix ON _g (a)', '${was}') AS ran`,
      );
      assert.equal(same.ran, false);
      const want = was.replace("(a)", "(b)");
      const [changed] = await q(
        `SELECT ensure_index('g_ix', 'CREATE INDEX g_ix ON _g (b)', '${want}') AS ran`,
      );
      assert.equal(changed.ran, true);
      assert.equal(await def(), want);
      // Built under a temporary name and renamed into place: nothing left behind.
      const [left] = await q(`SELECT to_regclass('g_ix__next') AS r`);
      assert.equal(left.r, null);
    });
    // p_expect must be pg_get_indexdef's rendering (schema-qualified, `USING btree`).
    await assert.rejects(
      inTx(async (q) =>
        q(
          `SELECT ensure_index('g_ix', 'CREATE INDEX g_ix ON _g (a)', 'CREATE INDEX g_ix ON _g (a)')`,
        ),
      ),
      /ensure_index/,
    );
  },
);

test.skipIf(skipDb)(
  "ensure_trigger re-creates a changed trigger and leaves a matching one alone",
  async () => {
    await exec("SELECT 1");
    await inTx(async (q) => {
      await q(
        "CREATE FUNCTION pg_temp.g_tf() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RETURN NULL; END'",
      );
      const ddl = (ev: string) =>
        `CREATE TRIGGER g_tr AFTER ${ev} ON _g FOR EACH STATEMENT EXECUTE FUNCTION pg_temp.g_tf()`;
      await q(ddl("INSERT"));
      const def = async () =>
        String(
          (
            await q(
              `SELECT pg_get_triggerdef(oid) AS d FROM pg_trigger WHERE tgname = 'g_tr'`,
            )
          )[0].d,
        );
      const was = await def();
      const [same] = await q(
        `SELECT ensure_trigger('_g', 'g_tr', '${ddl("INSERT")}', '${was}') AS ran`,
      );
      assert.equal(same.ran, false);
      const want = was.replace("INSERT", "DELETE");
      const [changed] = await q(
        `SELECT ensure_trigger('_g', 'g_tr', '${ddl("DELETE")}', '${want}') AS ran`,
      );
      assert.equal(changed.ran, true);
      assert.equal(await def(), want);
    });
  },
);

test.skipIf(skipDb)(
  "arguments the engine spells differently raise instead of re-running",
  async () => {
    await exec("SELECT 1");
    const cases = [
      // p_expect is the source text, not pg_get_constraintdef's rendering.
      `SELECT ensure_constraint('_g', 'g_ck', 'ALTER TABLE _g ADD CONSTRAINT g_ck CHECK (a > 2)', 'CHECK (a > 2)')`,
      // `float8` is not what format_type() returns.
      `SELECT ensure_column_type('_g', 'b', 'float8')`,
      // The DDL adds a different column than the one guarded.
      `SELECT ensure_column('_g', 'typo', 'ALTER TABLE _g ADD COLUMN c text')`,
    ];
    for (const sql of cases) {
      await assert.rejects(
        inTx(async (q) => q(sql)),
        /ensure_/,
        `expected a raise from: ${sql}`,
      );
    }
  },
);

test.skipIf(skipDb)(
  "an absent table raises for ensure_*, is satisfied for drop_*",
  async () => {
    await exec("SELECT 1");
    await assert.rejects(
      allRows(`SELECT ensure_column('no_such_table_x', 'a', 'SELECT 1')`),
      /does not exist/,
    );
    const [r] = await allRows<{ a: boolean; b: boolean }>(
      `SELECT drop_column_if_present('no_such_table_x', 'a') AS a,
            drop_constraint_if_present('no_such_table_x', 'k') AS b`,
    );
    assert.deepEqual(r, { a: false, b: false });
  },
);
