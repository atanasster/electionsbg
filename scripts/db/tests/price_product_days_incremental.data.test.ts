// Gate: the incrementally built price_product_days equals a full rebuild.
//
// build_product_days.ts (docs/plans/nightly-speed-v1.md B2) rebuilds a head product only
// from its mark's built_through when its SKU fingerprint is unchanged, and load_day lowers
// a mark when it rewrites a day. A mistake in that rule serves a wrong price history while
// every row count reconciles. This recomputes a sample of head products from the first
// day, with the build's own SQL, and requires the stored rows to match exactly.
//
// Requires DB_VERIFY=1 and a loaded local Postgres.

import { test, afterAll } from "vitest";
import assert from "node:assert/strict";
import { allRows, end, withClient } from "../lib/pg";
import { materializeSql } from "../../prices/build_product_days";

afterAll(async () => {
  await end();
});

const RUN = process.env.DB_VERIFY === "1";
const SAMPLE = 12;

test.skipIf(!RUN)(
  "a sample of head products matches a recompute from the first day",
  { timeout: 300_000 },
  async () => {
    const marks = await allRows<{ n: string }>(
      `SELECT count(*)::text AS n FROM price_product_days_mark`,
    ).catch(() => [{ n: "0" }]);
    if (Number(marks[0].n) === 0) {
      console.warn(
        "[skip] price_product_days_mark is empty — no build has run",
      );
      return;
    }

    await withClient(async (c) => {
      await c.query("BEGIN");
      try {
        const { rows: sample } = await c.query<{ product_id: string }>(
          `SELECT product_id::text FROM price_product_days_mark
            ORDER BY md5(product_id::text) LIMIT $1`,
          [SAMPLE],
        );
        const ids = sample.map((r) => r.product_id);
        const {
          rows: [{ d0 }],
        } = await c.query<{ d0: string }>(
          "SELECT min(day)::text AS d0 FROM price_grid_days",
        );
        await c.query(
          `CREATE TEMP TABLE pd_check (product_id bigint, day date,
             min_eur double precision, min_promo_eur double precision, chains int)
             ON COMMIT DROP`,
        );
        await c.query(materializeSql("pd_check"), [ids, d0]);

        const {
          rows: [cmp],
        } = await c.query<{ fresh: string; stale: string; missing: string }>(
          `WITH stored AS (
             SELECT product_id, day, min_eur, min_promo_eur, chains
               FROM price_product_days WHERE product_id = ANY($1::bigint[])
           )
           SELECT (SELECT count(*) FROM pd_check)::text AS fresh,
                  (SELECT count(*) FROM (SELECT * FROM stored EXCEPT
                                         SELECT * FROM pd_check) x)::text AS stale,
                  (SELECT count(*) FROM (SELECT * FROM pd_check EXCEPT
                                         SELECT * FROM stored) x)::text AS missing`,
          [ids],
        );
        // Not vacuous: the sample produced rows to compare.
        assert.ok(Number(cmp.fresh) > 0, "the recompute produced no rows");
        assert.equal(
          Number(cmp.stale),
          0,
          `${cmp.stale} stored row(s) differ from a full recompute — the incremental ` +
            "rule kept a day it should have rebuilt; run `pnpm run prices:product-days` " +
            "with FORCE_REBUILD=1 and find the rule that skipped it",
        );
        assert.equal(
          Number(cmp.missing),
          0,
          `${cmp.missing} recomputed row(s) are missing from price_product_days`,
        );
      } finally {
        await c.query("ROLLBACK");
      }
    });
  },
);
