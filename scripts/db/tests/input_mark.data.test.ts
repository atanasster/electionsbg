// The input-fingerprint gate (scripts/db/lib/input_mark.ts) may only ever err toward
// rebuilding. These pin the moves it must see: a committed write by ANOTHER backend that
// has exited (the loader-after-loader shape the pipeline runs), a TRUNCATE, and a table
// appearing — plus the one thing it must not see as a change: a read.
//
// Auto-skips when Postgres is down.
//
//   pnpm run test:data

import { test, afterAll, beforeAll } from "vitest";
import assert from "node:assert/strict";
import pg from "pg";
import { connectionUrl, end, withClient } from "../lib/pg";
import {
  clearMark,
  inputFingerprint,
  matviewsPopulated,
  readMark,
  writeMark,
} from "../lib/input_mark";
import { reportSkip } from "../../lib/report_skip";

const T = "zz_input_mark_probe";
const MV = "zz_input_mark_mv";
const MARK = "zz-input-mark-test";

// The probe needs only a server: every relation it uses, the test creates itself.
const probe = async (): Promise<string | false> => {
  try {
    await withClient((c) => c.query("SELECT 1"));
    return false;
  } catch {
    return "Postgres unreachable — run pnpm run db:pg:up";
  }
};
const skip = await probe();
const haveDb = skip === false;
reportSkip(import.meta.url, skip);

/** A write from a separate backend that then exits — exit is what flushes its stats.
 *  `end()` resolves before the server backend has gone, so wait for its pid to leave
 *  pg_stat_activity rather than for a fixed interval. */
const writeFromOtherBackend = async (sql: string): Promise<void> => {
  const c = new pg.Client({ connectionString: connectionUrl() });
  await c.connect();
  const pid = (await c.query<{ pid: number }>("SELECT pg_backend_pid() AS pid"))
    .rows[0].pid;
  await c.query(sql);
  await c.end();
  const deadline = Date.now() + 10_000;
  for (;;) {
    const gone = await withClient(
      async (q) =>
        (
          await q.query<{ n: string }>(
            "SELECT count(*)::text AS n FROM pg_stat_activity WHERE pid = $1",
            [pid],
          )
        ).rows[0].n === "0",
    );
    if (gone) return;
    if (Date.now() > deadline)
      throw new Error(`backend ${pid} did not exit within 10 s`);
    await new Promise((r) => setTimeout(r, 50));
  }
};

const fp = () => withClient((c) => inputFingerprint(c, [T]));

beforeAll(async () => {
  if (!haveDb) return;
  await withClient(async (c) => {
    await c.query(`DROP MATERIALIZED VIEW IF EXISTS ${MV}`);
    await c.query(`DROP TABLE IF EXISTS ${T}`);
    await clearMark(c, MARK);
  });
});

afterAll(async () => {
  if (haveDb)
    await withClient(async (c) => {
      await c.query(`DROP MATERIALIZED VIEW IF EXISTS ${MV}`);
      await c.query(`DROP TABLE IF EXISTS ${T}`);
      await clearMark(c, MARK);
    });
  await end();
});

test.skipIf(skip)(
  "an absent table, then its creation, then a write, then a TRUNCATE all move it",
  async () => {
    const absent = await fp();
    await writeFromOtherBackend(`CREATE TABLE ${T} (x int)`);
    const created = await fp();
    assert.notEqual(created, absent, "creation must change the fingerprint");

    await writeFromOtherBackend(`INSERT INTO ${T} VALUES (1)`);
    const written = await fp();
    assert.notEqual(written, created, "a committed insert must change it");

    await writeFromOtherBackend(`SELECT count(*) FROM ${T}`);
    assert.equal(await fp(), written, "a read must not change it");

    await writeFromOtherBackend(`TRUNCATE ${T}`);
    assert.notEqual(await fp(), written, "a TRUNCATE must change it");
  },
);

test.skipIf(skip)("extras are part of the fingerprint", async () => {
  const a = await withClient((c) => inputFingerprint(c, [T], ["v1"]));
  const b = await withClient((c) => inputFingerprint(c, [T], ["v2"]));
  assert.notEqual(a, b);
});

test.skipIf(skip)("a mark round-trips and clears", async () => {
  await withClient(async (c) => {
    assert.equal(await readMark(c, MARK), null);
    await writeMark(c, MARK, "abc");
    assert.equal(await readMark(c, MARK), "abc");
    await writeMark(c, MARK, "def");
    assert.equal(await readMark(c, MARK), "def");
    await clearMark(c, MARK);
    assert.equal(await readMark(c, MARK), null);
  });
});

test.skipIf(skip)(
  "matviewsPopulated is false for an unbuilt or absent matview",
  async () => {
    await withClient(async (c) => {
      await c.query(`DROP MATERIALIZED VIEW IF EXISTS ${MV}`);
      await c.query(
        `CREATE MATERIALIZED VIEW ${MV} AS SELECT 1 AS x WITH NO DATA`,
      );
      assert.equal(await matviewsPopulated(c, [MV]), false, "WITH NO DATA");
      await c.query(`REFRESH MATERIALIZED VIEW ${MV}`);
      assert.equal(await matviewsPopulated(c, [MV]), true, "after REFRESH");
      assert.equal(
        await matviewsPopulated(c, [MV, "zz_no_such_matview"]),
        false,
        "an absent name",
      );
      await c.query(`DROP MATERIALIZED VIEW ${MV}`);
    });
  },
);
