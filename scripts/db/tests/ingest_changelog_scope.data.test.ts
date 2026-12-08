// recordIngestBatch's `scopeKeys` — the scoped TR and tenders loads pass the keys they
// replaced so the first-seen insert does not probe the whole table. Runs inside a
// rolled-back transaction over a TEMP table; auto-skips without Postgres or 005.
import { test, afterAll } from "vitest";
import assert from "node:assert/strict";
import { allRows, withClient, end } from "../lib/pg";
import { recordIngestBatch } from "../lib/ingest_changelog";
import { reportSkip } from "../../lib/report_skip";

const probe = async (): Promise<string | false> => {
  try {
    await allRows("SELECT 1");
  } catch {
    return "no Postgres — run pnpm run db:pg:up";
  }
  const [r] = await allRows<{ t: string | null }>(
    "SELECT to_regclass('ingest_first_seen')::text AS t",
  );
  return r?.t
    ? false
    : "ingest_first_seen absent — apply 005_ingest_tracking.sql";
};

const skip = await probe();
reportSkip(import.meta.url, skip);
afterAll(async () => {
  await end();
});

test.skipIf(skip)(
  "scopeKeys limits the first-seen insert to the given keys",
  async () => {
    await withClient(async (c) => {
      await c.query("BEGIN");
      try {
        await c.query("CREATE TEMP TABLE scope_probe (k text) ON COMMIT DROP");
        await c.query("INSERT INTO scope_probe VALUES ('a'), ('b'), ('c')");
        const source = `scope_probe_${process.pid}`;
        const opts = {
          source,
          table: "scope_probe",
          keyExpr: "t.k",
          rowsTotal: 3,
        };

        const scoped = await recordIngestBatch(c, {
          ...opts,
          scopeKeys: ["b", "not-in-table"],
        });
        assert.equal(scoped.rowsNew, 1);
        const seen = await c.query<{ key: string }>(
          "SELECT key FROM ingest_first_seen WHERE source = $1 ORDER BY key",
          [source],
        );
        assert.deepEqual(
          seen.rows.map((r) => r.key),
          ["b"],
        );

        const empty = await recordIngestBatch(c, { ...opts, scopeKeys: [] });
        assert.equal(empty.rowsNew, 0);

        // Without scopeKeys the whole table is considered, so the two keys the
        // scoped call left out are new now.
        const full = await recordIngestBatch(c, opts);
        assert.equal(full.rowsNew, 2);
      } finally {
        await c.query("ROLLBACK");
      }
    });
  },
);
