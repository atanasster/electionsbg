// Materialize the per-product daily minimum for the products we serve pages for.
//
// WHY THIS EXISTS
// The /product/:slug history chart needs `min price per day since euro day`.
// Deriving it live means expanding each SKU's step-function runs across the day
// series. For the worst product — БАНАНИ, 90 chains, 133 SKUs — that is ~190k
// row-days and ~370ms, over the 200ms budget. Materializing every one of the
// 118k products would cost roughly 380M row-days, which is absurd.
//
// So it is bounded to the prerendered head (same ORDER BY as export_slugs.ts).
// The long tail falls back to the live query in the price-history route, which
// is fast there precisely because those products have one or two SKUs.
//
// TWO MASKS, both load-bearing (design §3.2):
//   1. A run only counts on days its SKU was actually listed
//      (`day BETWEEN k.first_seen AND k.last_seen`). Without this, a delisted
//      SKU's open run drags its last price forward forever.
//   2. A day only counts when that chain actually reported (price_chain_days).
//      A reporting gap is a gap, never a flat line.
//
// UNIT-OUTLIER GUARD (unit_priced products only). Loose produce is a per-kg
// basket item, but a few small chains enter a PER-PIECE price (a single banana
// at €0.76, priced where the feed expects €/kg). One such store-fact then pins
// the whole product's daily MIN far below the real market — БАНАНИ read €0.76
// while the median chain sold at €1.89/kg, and a transient one-day €0.50 glitch
// dropped it further. So for unit_priced products we take the MIN only among
// facts at or above half that day's cross-store median; packaged goods (legit
// small-vs-large-pack spreads) keep the raw MIN. Half-median is a conservative
// floor: it removes gross per-piece/typo outliers while preserving real promos
// (a genuine €0.99 banana promo above the €0.95 floor survives).

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { PoolClient } from "pg";
import {
  withClient,
  withTx,
  allRows,
  exec,
  vacuumAfterReload,
} from "../db/lib/pg";
import {
  forceRebuild,
  readMark,
  schemaFileSha,
  writeMark,
} from "../db/lib/input_mark";
import {
  createStageTable,
  addStagePrimaryKey,
  type StageMergeSpec,
} from "../db/lib/stage_merge";
import { PRERENDER_HEAD } from "./limits";

// Non-blocking reload (see scripts/db/lib/stage_merge.ts): build into the stage
// twin, then merge. price-history reads this table on its fast path, so it must
// never be TRUNCATEd out from under a serving read.
const PRODUCT_DAYS_MERGE: StageMergeSpec = {
  table: "price_product_days",
  source: "price_product_days_stage",
  keys: ["product_id", "day"],
  cols: ["product_id", "day", "min_eur", "min_promo_eur", "chains"],
};

// The build's own definition: this file (the materialize SQL) and the schema it reads.
// A change rebuilds every product in full, so no history mixes two definitions.
const CODE_MARK = "price-product-days-code";
const codeSha = (): string =>
  createHash("sha256")
    .update(readFileSync(fileURLToPath(import.meta.url)))
    .update(schemaFileSha("048_prices.sql"))
    .digest("hex");

// INCREMENTAL BUILD (docs/plans/nightly-speed-v1.md B2). A head product's row for day
// t depends only on (a) its SKU set and each SKU's listed window, (b) the facts valid
// on t, (c) which chains reported on t, (d) its unit_priced flag. A daily load_day
// changes none of these for days BEFORE the day it loads — it closes runs at day-1,
// opens new ones at day, and stamps last_seen = day — EXCEPT that stamping last_seen
// on a SKU that had gone quiet re-opens its listed window across the gap. So a
// product is rebuilt from its previous `built_through` (one day of overlap) when:
//   - it has a mark, built over the same first day d0, and
//   - its SKUs, with last_seen capped at that built_through, still hash to the mark
//     (a new SKU, a re-mapped SKU, a relisted SKU or a unit_priced flip all differ), and
//   - no load since then rewrote a day at or before that built_through. load_day
//     records that itself: in the transaction that rewrites a day it lowers every
//     mark at or past it (a --force re-load of an older day, a backfill), so the
//     record survives a run that fails before this build or skips it (--no-build).
//     A lowered mark caps the fingerprint below SKUs still listed, so in practice
//     such a product is rebuilt in full.
// Anything else — a changed build definition (CODE_MARK) or FORCE_REBUILD=1 — is
// rebuilt in full. The full rebuild was 12 of the 33 minutes `prices:ingest:cloud` took on
// 2026-12-07; the incremental one recomputes ~1–2 days per product.
// A SKU first seen after the cap cannot touch a day up to it, so it is left out: a
// product that only gained a new SKU is still rebuilt from built_through.
const SKU_FP = (cap: string): string => `
  md5(coalesce(string_agg(
        k.sku_id::text || ':' || k.first_seen::text || ':' ||
        LEAST(k.last_seen, ${cap})::text, ',' ORDER BY k.sku_id)
        FILTER (WHERE k.first_seen <= ${cap}), '')
      || '|' || pr.unit_priced::text)`;

/** The per-(product, day) materialize: $1 the product ids, $2 the first day to build.
 *  Inserts into `target`. Shared with price_product_days_incremental.data.test.ts, which
 *  recomputes a sample from d0 and compares it with the stored rows. */
export const materializeSql = (
  target: string,
): string => `WITH head AS (SELECT unnest($1::bigint[]) AS product_id),
 span AS (SELECT min(day) AS d0, max(day) AS d1 FROM price_grid_days),
 -- Every masked store-fact for the head, per REBUILT day. store_id lives on
 -- the fact, so this is the full cross-store panel the median is taken over.
 pd AS (
   SELECT k.product_id, d.day::date AS day, k.eik,
          f.price_eur, f.promo_eur, pr.unit_priced
     FROM span
     CROSS JOIN generate_series(GREATEST(span.d0, $2::date), span.d1,
                                interval '1 day') AS d(day)
     JOIN price_products pr ON pr.product_id IN (SELECT product_id FROM head)
     JOIN price_skus  k ON k.product_id = pr.product_id
                       AND d.day::date BETWEEN k.first_seen AND k.last_seen
     JOIN price_facts f ON f.sku_id = k.sku_id
                       AND f.valid_from <= d.day::date
                       AND (f.valid_to IS NULL OR f.valid_to >= d.day::date)
     -- st.eik is always k.eik (a SKU belongs to exactly one chain; verified
     -- zero cross-chain facts), so the price_stores join is pure overhead.
     JOIN price_chain_days cd ON cd.day = d.day::date AND cd.eik = k.eik
 ),
 med AS (
   SELECT product_id, day,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY price_eur) AS m
     FROM pd GROUP BY product_id, day
 )
 INSERT INTO ${target} (product_id, day, min_eur, min_promo_eur, chains)
 SELECT pd.product_id, pd.day,
        MIN(pd.price_eur),
        -- effective min = min over LEAST(regular, promo); dips below
        -- min_eur exactly when a real promo is active. Same fact panel /
        -- outlier guard, so a per-piece glitch can't fake a promo either.
        MIN(LEAST(pd.price_eur, COALESCE(pd.promo_eur, pd.price_eur))),
        COUNT(DISTINCT pd.eik)
   FROM pd JOIN med USING (product_id, day)
  -- unit-outlier guard: per-kg products drop facts below half the daily
  -- cross-store median; packaged goods keep the raw min (see header).
  WHERE NOT pd.unit_priced OR pd.price_eur >= 0.5 * med.m
  GROUP BY pd.product_id, pd.day`;

export const buildProductDays = async (
  limit = PRERENDER_HEAD,
): Promise<void> => {
  const [{ today, d0 }] = await allRows<{
    today: string | null;
    d0: string | null;
  }>(
    "SELECT max(day)::text AS today, min(day)::text AS d0 FROM price_grid_days",
  );
  if (!today || !d0) {
    console.log("[product-days] no data — skipping");
    return;
  }

  // The head, each product's mark, and its SKU fingerprint capped at that mark's
  // built_through (to compare) and uncapped (to store). Same ORDER BY as
  // export_slugs.ts, so the materialized set is exactly the prerendered one.
  const headRows = await allRows<{
    product_id: string;
    mark_fp: string | null;
    mark_d0: string | null;
    built_through: string | null;
    fp_at_mark: string;
    fp_now: string;
  }>(
    `WITH head AS (
       SELECT product_id FROM price_products
        WHERE last_seen = $1::date AND chain_count > 0
        ORDER BY chain_count DESC, sku_count DESC, slug COLLATE "C" ASC
        LIMIT $2
     )
     SELECT h.product_id, m.sku_fp AS mark_fp, m.d0::text AS mark_d0,
            m.built_through::text AS built_through,
            ${SKU_FP("m.built_through")} AS fp_at_mark,
            ${SKU_FP("k.last_seen")} AS fp_now
       FROM head h
       JOIN price_products pr ON pr.product_id = h.product_id
       LEFT JOIN price_product_days_mark m ON m.product_id = h.product_id
       LEFT JOIN price_skus k ON k.product_id = h.product_id
      GROUP BY h.product_id, pr.unit_priced, m.sku_fp, m.d0, m.built_through`,
    [today, limit],
  );
  const code = codeSha();
  const full =
    forceRebuild() ||
    (await withClient((c) => readMark(c, CODE_MARK))) !== code;
  const fromOf = new Map<string, string>();
  let incremental = 0;
  for (const r of headRows) {
    const reuse =
      !full &&
      r.built_through !== null &&
      r.mark_d0 === d0 &&
      r.mark_fp === r.fp_at_mark;
    fromOf.set(r.product_id, reuse ? (r.built_through as string) : d0);
    if (reuse) incremental++;
  }
  const ids = headRows.map((r) => r.product_id);
  const froms = ids.map((id) => fromOf.get(id) as string);

  // The materialize below is run in WEIGHT-BALANCED product BATCHES: the daily
  // min / cross-store median are strictly per (product_id, day), so splitting the
  // head by product is exact, and batch order is irrelevant to the output (every
  // head product gets its rows regardless of which batch it lands in). Batching is
  // ONLY to bound temp — the whole-head run materializes a ~42M-row `pd` panel and
  // sorts it twice, spilling past Cloud SQL's ~1GB temp_file_limit (53400). That
  // footprint grows every day as the since-euro span (span.d0 fixed, span.d1 =
  // today) lengthens. work_mem can't be raised on this small instance (~1.7GB RAM)
  // without risking OOM, and temp_file_limit isn't settable without superuser, so
  // the lever is batch size. (Runtime is NOT the constraint: the full head builds
  // in ~6-7 min; fact-driven pd rewrites measured SLOWER here because SCD-2 churn
  // gives some skus thousands of short price versions.)
  //
  // The batch weight is each product's ACTUAL pd-row count — Σ over its facts of
  // the fact's valid-day overlap with (its rebuilt days ∩ sku-active-window). A
  // per-sku or per-day proxy is wrong: price_facts is per-STORE, so a product's panel
  // fans out by its store count (a top product sells in ~170 stores), and a proxy that
  // ignores that under-counts the heavy head by ~10-50× and lets a batch blow the
  // limit. Packed first-fit-decreasing to PD_ROWS_CAP; measured temp is ~585MB per
  // 7M pd rows, so 4M keeps peak ~340MB. Heaviest single product ~227k rows ⇒ no
  // batch overflows.
  const PD_ROWS_CAP = 4_000_000;
  const weighted = await allRows<{ product_id: string; w: string }>(
    `WITH head AS (
       SELECT unnest($1::bigint[]) AS product_id, unnest($2::date[]) AS d_from
     ),
     span AS (SELECT max(day) AS d1 FROM price_grid_days)
     SELECT h.product_id,
            COALESCE(SUM(GREATEST(
              LEAST(f.valid_to, s.d1, k.last_seen)
                - GREATEST(f.valid_from, h.d_from, k.first_seen) + 1, 0)), 0) AS w
       FROM head h
       CROSS JOIN span s
       LEFT JOIN price_skus k ON k.product_id = h.product_id
                             AND k.last_seen >= h.d_from AND k.first_seen <= s.d1
       LEFT JOIN price_facts f ON f.sku_id = k.sku_id
                             AND f.valid_from <= s.d1
                             AND (f.valid_to IS NULL OR f.valid_to >= h.d_from)
      GROUP BY h.product_id
      ORDER BY w DESC`, // first-fit-decreasing: place the heavy products first
    [ids, froms],
  );

  // Batches never mix rebuild-from dates: each carries ONE `from`, passed as a
  // scalar, so the materialize keeps the plain since-euro plan shape (a per-row
  // d_from join filter planned the series-explosion first and ran ~2.4x slower on
  // a 30-product sample). In practice there are two groups — full products (d0)
  // and reused ones (their common built_through).
  const batches: { from: string; ids: string[] }[] = [];
  const open = new Map<string, { from: string; ids: string[]; w: number }>();
  for (const r of weighted) {
    const from = fromOf.get(r.product_id) as string;
    const w = Number(r.w);
    let cur = open.get(from);
    if (cur && cur.ids.length && cur.w + w > PD_ROWS_CAP) {
      batches.push({ from, ids: cur.ids });
      cur = undefined;
    }
    if (!cur) {
      cur = { from, ids: [], w: 0 };
      open.set(from, cur);
    }
    cur.ids.push(r.product_id);
    cur.w += w;
  }
  for (const cur of open.values()) {
    if (cur.ids.length) batches.push({ from: cur.from, ids: cur.ids });
  }
  console.log(
    `[product-days] ${weighted.length.toLocaleString()} head products ` +
      `(${incremental.toLocaleString()} incremental, ${(weighted.length - incremental).toLocaleString()} full) ` +
      `in ${batches.length} weight-balanced batches`,
  );

  // Build into an UNLOGGED stage twin, NOT into the live table. `TRUNCATE
  // price_product_days` + the batched INSERTs used to run in ONE transaction, so
  // the AccessExclusiveLock TRUNCATE takes was held for the entire multi-minute
  // rebuild — and /api/db/price-history reads this table. Every reader that
  // arrived meanwhile hit the serving pool's 2 s lock_timeout and 500'd, in
  // clusters ~26 minutes long (measured on prod, 2026-07-28 and 07-30). Nothing
  // reads the stage, so this phase locks nothing; the live table keeps serving
  // yesterday's vintage until the flip below. Same fix, same reason, as the
  // contracts corpus (reference_contracts_reload_lock).
  await withClient(async (c: PoolClient) => {
    await createStageTable(c, PRODUCT_DAYS_MERGE);
    for (const batch of batches) {
      await c.query(materializeSql(PRODUCT_DAYS_MERGE.source), [
        batch.ids,
        batch.from,
      ]);
    }
    // Fails loudly if the batching ever produced a product/day twice — the
    // guarantee that made splitting the head by product safe in the first place.
    await addStagePrimaryKey(c, PRODUCT_DAYS_MERGE);
  });

  // Flip, scoped: the stage holds only the REBUILT (product, day) rows, so the
  // unscoped anti-join of mergeFromStage would delete every older day. Instead, in
  // one transaction: drop products that left the head, drop each head product's
  // rebuilt days, insert the stage, and record the marks. DELETE/INSERT take
  // RowExclusiveLock only, which does not conflict with the AccessShare a SELECT
  // needs, so price-history readers never block — and they see the old vintage or
  // the new one, never a partial rebuild.
  await withTx(async (c) => {
    await c.query(
      `DELETE FROM price_product_days WHERE product_id <> ALL($1::bigint[])`,
      [ids],
    );
    await c.query(
      `DELETE FROM price_product_days d
         USING unnest($1::bigint[], $2::date[]) AS h(product_id, d_from)
        WHERE d.product_id = h.product_id AND d.day >= h.d_from`,
      [ids, froms],
    );
    await c.query(
      `INSERT INTO price_product_days (product_id, day, min_eur, min_promo_eur, chains)
       SELECT product_id, day, min_eur, min_promo_eur, chains
         FROM ${PRODUCT_DAYS_MERGE.source}`,
    );
    await c.query(
      `DELETE FROM price_product_days_mark WHERE product_id <> ALL($1::bigint[])`,
      [ids],
    );
    await c.query(
      `INSERT INTO price_product_days_mark (product_id, sku_fp, d0, built_through)
       SELECT product_id, sku_fp, $3::date, $4::date
         FROM unnest($1::bigint[], $2::text[]) AS m(product_id, sku_fp)
       ON CONFLICT (product_id) DO UPDATE
         SET sku_fp = EXCLUDED.sku_fp, d0 = EXCLUDED.d0,
             built_through = EXCLUDED.built_through`,
      [ids, headRows.map((r) => r.fp_now), d0, today],
    );
    await writeMark(c, CODE_MARK, code);
  });
  await exec(`DROP TABLE IF EXISTS ${PRODUCT_DAYS_MERGE.source}`);
  // A rebuilt product's days are deleted and re-inserted, so a full rebuild leaves a
  // whole generation of dead tuples and a short visibility map behind.
  if (incremental < headRows.length)
    await vacuumAfterReload("price_product_days");

  const [{ n, p }] = await allRows<{ n: string; p: string }>(
    "SELECT count(*) AS n, count(DISTINCT product_id) AS p FROM price_product_days",
  );
  console.log(
    `[product-days] ${Number(n).toLocaleString()} rows for ${Number(p).toLocaleString()} products`,
  );
};

if (process.argv[1] && /build_product_days\.ts$/.test(process.argv[1])) {
  const { end } = await import("../db/lib/pg");
  buildProductDays()
    .then(() => end())
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
