import { installProcurementQuery } from "./lib/installProcurementQuery";
// Load the tenders (procedures) corpus into Postgres — the tender-stage sibling
// of load_pg.ts. Loaded from the month shards (data/procurement/tenders/
// YYYY/YYYY-MM.json), which stay the ingest artifact — only the months whose shard
// changed since this database last loaded them, with a full rebuild on Sundays and
// whenever the ledger cannot vouch for that (lib/shard_ledger.ts); PG becomes the queryable +
// joinable store and (next) the source the derived tenders JSON is generated
// from. Reuses the shared column⇄field map (lib/tenders_schema).
//
//   pnpm run db:load:tenders:pg     (needs `pnpm run db:pg:up` first)
//
// See docs/plans/pg-datasets-roadmap.md §0 (Tenders).

import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PROC_DIR } from "./lib/paths";
import {
  allRows,
  getPool,
  exec,
  execEach,
  withTx,
  vacuumAfterReload,
  end,
} from "./lib/pg";
import { copyRows } from "./lib/copy";
import { shipTable, targetIsCloud } from "./lib/shipTable";
import { COLUMN_NAMES, tenderToRow } from "./lib/tenders_schema";
import { recordIngestBatch } from "./lib/ingest_changelog";
import type { Tender } from "../../src/lib/tenderTypes";
import {
  planShardLoad,
  readMonthShards,
  writeShardMarks,
} from "./lib/shard_ledger";
import { sourceClosureSha } from "./lib/input_mark";
import { createHash } from "node:crypto";

const SCHEMA_DIR = path.join(
  PROC_DIR,
  "..",
  "..",
  "scripts",
  "db",
  "schema",
  "pg",
);
const FN_FILE = path.join(SCHEMA_DIR, "000_search_fns.sql");
const SCHEMA_FILE = path.join(SCHEMA_DIR, "009_tenders.sql");
const TRACKING_FILE = path.join(SCHEMA_DIR, "005_ingest_tracking.sql");
const API_FILE = path.join(SCHEMA_DIR, "010_tenders_api.sql");
// КЗК appeals schema (table + tender_appeals / kzk_recent_appeals) — joins
// tenders by УНП; created here so db:load:tenders:pg[:cloud] ships it. Data comes from the separate
// headed-Playwright ingest (scripts/procurement/kzk_appeals.ts --apply).
const KZK_FILE = path.join(SCHEMA_DIR, "042_kzk_appeals.sql");
// AI-chat serving fns over the tenders + kzk_appeals tables (tender_corpus_search
// for openTenders' corpus path, kzk_appeals_summary for procurementAppeals) —
// applied after KZK_FILE since both read those tables.
const AI_FILE = path.join(SCHEMA_DIR, "044_procurement_ai.sql");
// Covering indexes for the DbDataTable browsers — touches BOTH contracts and
// tenders, so it is applied here (this loader runs after both base tables exist
// and after 042 built the *_list views), NOT from load_pg.ts which can run before
// `tenders` exists on a fresh db:refresh. Idempotent (CREATE INDEX IF NOT EXISTS
// + DROP IF EXISTS of the narrower originals). See the file header.
const BROWSER_IDX_FILE = path.join(
  SCHEMA_DIR,
  "113_procurement_browser_covering_indexes.sql",
);
// "How typical is this tender?" cohort payloads (fn + set-based cache matview).
const TENDER_NORMALCY_FILE = path.join(SCHEMA_DIR, "067_tender_normalcy.sql");
// The named CPV-code catalogue (121). Derived from `tenders`, so it is applied
// and rebuilt here rather than recomputed per request — the route it replaces was
// a full scan + external sort on every browser mount (17-21 s on prod, one 500).
const CPV_CATALOG_FILE = path.join(SCHEMA_DIR, "121_cpv_catalog.sql");
// ⚠️ NOT this loader's own data — applied here because db_table.js reads
// `tender_search_text` on EVERY global search of the `tenders` resource with no
// degrade path (a 42P01 there is a 500, not a narrower answer). Its natural owner,
// load_tender_dossier_pg.ts, cannot be the only applier: it is a REFRESH_EXCLUSIONS
// member and its input is a gitignored ~26 h capture, so on most machines it has
// nothing to do. Applying it from the loader that owns `tenders` makes the table
// exist wherever the column it protects exists. Creating it EMPTY is correct — the
// search arm then simply adds no hits, which is the pre-B3 behaviour.
const SEARCH_TEXT_FILE = path.join(SCHEMA_DIR, "147_tender_search_text.sql");
// Award-criterion lens (ЗОП чл. 70) over `tenders` — the serving fn behind
// /api/db/procurement-award-criteria, plus its covering index. Applied here
// because this loader owns `tenders`: the function reads no other table, and a
// serving fn carries no data, so nothing else would ever ship it. Without an
// applier the route degrades to null for ever on Cloud SQL (the tile simply
// never appears) and `db:refresh` FAILS at its final test:data step rather than
// skipping, since the gate's skip predicate covers an empty corpus, not a
// missing function.
const AWARD_CRITERIA_FILE = path.join(
  SCHEMA_DIR,
  "164_procurement_award_criteria.sql",
);
const TENDER_NORMALCY_BUILD_FILE = path.join(
  SCHEMA_DIR,
  "067b_tender_normalcy_build.sql",
);

// Populate tender_normalcy_cache (067, a TABLE) — v2-f: BUILD IN-PLACE, both sides.
//
// The 067b windowed build once needed shipping from local because the shared-core
// db-g1-small could not build it at all: the rank() sort spilled past that tier's
// temp_file_limit → 53400. On the upgraded db-perf-optimized-N-2 that failure was
// gone — measured 2026-08-21, 067b completes under that tier's 3.04 GB
// temp_file_limit at its own work_mem=512MB (92 s locally, peak temp < 3.04 GB).
// The box moved to db-custom-2-13312 on 2026-08-27; re-checked 2026-10-21 BY SETTING
// ONLY (not re-run): its temp_file_limit is 3.63 GB (3,807,390 kB), above the 3.04 GB
// the build fit under — but the corpus has grown since, so the ship fallback stays.
// Building in-place removes the F36 coupling (db:load:tenders:pg:cloud no longer
// reads local Postgres for this cache). See docs/plans/cloud-deploy-speed-v1.md §v2-f.
//
// SHIP FALLBACK, kept until a few cloud runs confirm the in-place build: the local
// test ran on 8 cores; the cloud's 2-vCPU plan could parallelise differently and
// spill more. If the in-place build throws (a 53400 would mean the sort still
// exceeds temp_file_limit there), fall back to the old COPY-from-local rather than
// failing the whole tenders load. 067b is `TRUNCATE … ; INSERT …` in one implicit
// transaction, so a failed build rolls back and leaves the cache's prior rows
// intact for shipTable to replace. Delete this fallback once the cloud build is
// confirmed over a run or two.
const buildOrShipTenderNormalcy = async (): Promise<void> => {
  if (!targetIsCloud()) {
    // The local build is the SOURCE the cloud fallback below ships from, so it must
    // complete even when it spills past the cloud-matching temp_file_limit that
    // docker-compose.yml sets (measured 2026-12-02: 53400 at 2,569,247 kB). Lift it
    // for this transaction only; the cloud in-place build keeps its own limit.
    await exec(
      "SET LOCAL temp_file_limit = -1;\n" +
        readFileSync(TENDER_NORMALCY_BUILD_FILE, "utf8"),
    );
    return;
  }
  try {
    await exec(readFileSync(TENDER_NORMALCY_BUILD_FILE, "utf8"));
    console.log(
      "  tender normalcy: built in-place on cloud (ship retired — v2-f)",
    );
  } catch (e) {
    // Fall back to the ship ONLY for the temp-spill the fallback exists for
    // (53400 = configuration_limit_exceeded, the rank() sort exceeding
    // temp_file_limit). Any OTHER failure — a missing function (42883), an ACL
    // (42501), a dropped connection — is NOT ship-fixable and must fail the load
    // loudly rather than be masked by a silent fallback (which would also hide the
    // very signal that tells us the in-place build is confirmed).
    const code = (e as { code?: string }).code;
    if (code !== "53400") throw e;
    console.warn(
      "  tender normalcy: in-place cloud build hit 53400 (temp_file_limit) — " +
        "falling back to ship-from-local. The v2-f retire needs a higher work_mem " +
        "in 067b before the fallback can be removed.",
    );
    await shipTable("tender_normalcy_cache");
  }
};
const tendersDir = path.join(PROC_DIR, "tenders");

const gitSha = (): string => {
  try {
    return execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
};

// The month-shard ledger (B5): the shard writer files a tender under its
// publicationDate's month, and the scoped DELETE below selects rows by the same rule.
// readMonthShards walks only the YYYY/ dirs, so by-ocid / by-tender / by_year and the
// top-level index files (derived, not source rows) stay out.
const SHARD_PREFIX = "tenders-shard:";
const tenderMonth = (r: unknown): string =>
  ((r as Tender).publicationDate ?? "").slice(0, 7);
// This loader's whole import closure (the row mapping, the COPY encoder) plus the
// table DDL.
const tendersCodeSha = (): string =>
  createHash("sha256")
    .update(sourceClosureSha(fileURLToPath(import.meta.url)))
    .update(readFileSync(SCHEMA_FILE))
    .digest("hex");

const waitForPg = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) {
    try {
      await getPool().query("SELECT 1");
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error("Postgres not reachable — run `pnpm run db:pg:up`.");
};

export const loadTendersPg = async (): Promise<{
  rows: number;
  years: string[];
}> => {
  await waitForPg();
  await exec(readFileSync(FN_FILE, "utf8"));
  await exec(readFileSync(SCHEMA_FILE, "utf8"));
  // Changelog tracking tables (ingest_batches + ingest_first_seen). Idempotent;
  // ensures they exist even when the tenders loader runs standalone (not via the
  // full db:refresh where load_pg applies 005 first).
  await exec(readFileSync(TRACKING_FILE, "utf8"));
  await exec(readFileSync(SEARCH_TEXT_FILE, "utf8"));

  const shards = readMonthShards(tendersDir);
  const rows = shards.flatMap((s) => s.rows as Tender[]);
  const years = new Set(shards.map((s) => s.month.slice(0, 4)));
  const codeSha = tendersCodeSha();

  await withTx(async (c) => {
    const plan = await planShardLoad(c, {
      prefix: SHARD_PREFIX,
      shards,
      codeSha,
      monthOf: tenderMonth,
    });
    let staged: Tender[] = rows;
    if (plan.mode === "full") {
      console.log(`[tenders] full load (${plan.reason})`);
      await c.query("TRUNCATE tenders");
    } else {
      // Scoped: replace only the changed months. DELETE takes RowExclusiveLock, so
      // unlike the full path's TRUNCATE it does not lock readers out. A tender that
      // moved month changed both shard files, so both months are replaced.
      const changed = new Set(plan.changed);
      staged = rows.filter((r) => changed.has(tenderMonth(r)));
      console.log(
        `[tenders] scoped load: ${plan.changed.length} changed month(s)` +
          `${plan.changed.length ? ` (${plan.changed.join(", ")})` : ""}, ` +
          `${staged.length.toLocaleString()} of ${rows.length.toLocaleString()} rows staged`,
      );
      await c.query(
        "DELETE FROM tenders WHERE left(publication_date, 7) = ANY($1::text[])",
        [plan.changed],
      );
    }
    // Streamed COPY rather than batched multi-row INSERT. `tenders` is the
    // trickiest of the three: it carries a jsonb column (lots) and four booleans
    // alongside float8/int — all covered by tests/copy.data.test.ts. Lazy generator
    // so the encoded rows never form a second full array beside `rows`.
    await copyRows(
      c,
      "tenders",
      COLUMN_NAMES,
      (function* () {
        for (const row of staged) yield tenderToRow(row);
      })(),
    );
    // Parity guard: the table must now hold exactly the shard corpus.
    const live = Number(
      (await c.query<{ n: string }>("SELECT count(*) AS n FROM tenders"))
        .rows[0].n,
    );
    if (live !== rows.length)
      throw new Error(
        `tenders load parity check failed (${plan.mode}): live=${live} shards=${rows.length}`,
      );
    await writeShardMarks(c, SHARD_PREFIX, shards, codeSha);

    const sorted = [...years].sort();
    for (const [k, v] of [
      ["tenders_schema_version", "pg/009_tenders.sql"],
      ["tenders_generated_at", new Date().toISOString()],
      ["tenders_code_git_sha", gitSha()],
      ["tenders", String(rows.length)],
      ["tenders_coverage", `${sorted[0]}..${sorted.at(-1)}`],
    ])
      await c.query(
        "INSERT INTO meta (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
        [k, v],
      );
    // "What changed" changelog — atomic with the tender load (same txn). Small
    // daily deltas surface per-row in recent_updates; a bulk backfill summarises.
    await recordIngestBatch(c, {
      source: "tender",
      table: "tenders",
      keyExpr: "t.unp",
      nameExpr: "t.buyer_name",
      detailExpr: "t.subject",
      rowsTotal: rows.length,
      scopeKeys: plan.mode === "scoped" ? staged.map((r) => r.unp) : undefined,
    });
  });

  // API functions last (post-commit) — they reference contracts, so validation
  // is deferred (SET check_function_bodies=off in the file) and a contracts-less
  // DB still gets a durable data load.
  await exec(readFileSync(API_FILE, "utf8"));
  // КЗК appeals table + serving fns (idempotent; preserves any ingested rows —
  // CREATE TABLE IF NOT EXISTS, functions replaced).
  await exec(readFileSync(KZK_FILE, "utf8"));
  // AI-chat serving fns (functions only; replaced each run).
  await exec(readFileSync(AI_FILE, "utf8"));
  // Award-criterion lens (functions + covering index; idempotent, replaced each run).
  await exec(readFileSync(AWARD_CRITERIA_FILE, "utf8"));
  // Browser covering indexes (contracts + tenders). Both base tables + the
  // *_list views (042 above) now exist. The count/sum + facet queries in
  // functions/db_table.js aggregate over the BASE tables and these serve them
  // index-only.
  //
  // execEach, NOT exec: this file is the only one that DDLs both hot tables, and
  // as a single implicit transaction it held AccessExclusive on `contracts`
  // (first DROP INDEX) across the whole contracts rebuild while reaching for
  // `tenders` — which deadlocked (40P01) against live prod traffic holding
  // `tenders` and waiting on `contracts` on 2026-07-29. Per statement, each lock
  // is released immediately and CREATE INDEX's ShareLock never blocks readers.
  // CPV catalogue (121): apply + rebuild HERE, immediately after the corpus
  // transaction commits and BEFORE the DDL below.
  //
  // Not inside withTx: the rebuild scans `tenders`, and folding it in would
  // extend that transaction's AccessExclusive window by the very 17-21 s scan
  // this table exists to remove. Not after the index file either — that step
  // carries a documented 40P01 deadlock against live traffic (see its comment),
  // and a deadlock there would leave a fresh corpus with a stale catalogue,
  // which is the exact silent-staleness state the gate has to catch.
  await exec(readFileSync(CPV_CATALOG_FILE, "utf8"));
  const [cpvRow] = await allRows<{ n: string }>(
    "SELECT rebuild_cpv_catalog()::text AS n",
  );
  const cpvCount = Number(cpvRow?.n ?? 0);
  // THROW on zero. This loader is the only actor holding both the corpus row
  // count and the catalogue count, so it is the only place that can tell "the
  // corpus genuinely has no described CPV codes" from "the rebuild silently did
  // nothing". Downstream, an empty catalogue is a 200 with an empty picker.
  if (rows.length > 0 && cpvCount === 0) {
    throw new Error(
      `cpv_catalog rebuilt to 0 codes from ${rows.length} tenders — the CPV ` +
        `filter would render empty. Check rebuild_cpv_catalog() and cpv_desc.`,
    );
  }
  console.log(`  cpv_catalog: ${cpvCount} code(s)`);

  await execEach(readFileSync(BROWSER_IDX_FILE, "utf8"));

  // Refresh planner statistics immediately — same reason as load_pg.ts: a
  // freshly TRUNCATE+INSERT'd table carries reltuples=0 and no column histograms
  // until autovacuum happens to run, so the first queries after a load plan
  // blind. `tenders` was the one loaded table missing this.
  //
  // 2026-07-10: Cloud SQL's kzk_appeals_summary() (which LEFT JOINs
  // kzk_appeals→tenders on unp) took 113s, past the /api/db route timeout — the
  // appeals tile and procurementAppeals both 500'd. `tenders` showed
  // n_mod_since_analyze=126042. `ANALYZE tenders; ANALYZE kzk_appeals;` brought
  // it to 168ms and it stayed fast. The stale-stats → bad-plan chain is the
  // leading explanation but was NOT reproduced locally (same row counts give
  // 93ms with reltuples=0 vs 36ms after ANALYZE — a 2.5× gap, not 3000×), so a
  // cold/evicted Cloud SQL buffer cache that the ANALYZE scan happened to warm
  // is not ruled out. Either way this ANALYZE is correct and cheap (~8s).
  await exec("ANALYZE tenders");

  // Rebuild the kzk-appeals-summary serving cache (044) now that tenders (buyer
  // names) + stats are fresh — the route reads this matview, not the live
  // function, precisely to avoid the tenders-join plan blowups this ANALYZE
  // guards against. Present since AI_FILE ran above.
  await exec("REFRESH MATERIALIZED VIEW kzk_appeals_summary_cache");

  // Per-tender "how typical is this tender?" payloads (067). 067 installs the fn
  // + the empty cache TABLE (migrating the old matview if present); then 067b
  // computes the windowed payloads IN-PLACE on both local and cloud (v2-f — the
  // shared-core 53400 that once forced shipping was gone on db-perf-optimized-N-2;
  // on the current db-custom-2-13312 only the temp_file_limit SETTING was re-checked),
  // with a ship fallback only for a residual temp-spill. See buildOrShipTenderNormalcy.
  await exec(readFileSync(TENDER_NORMALCY_FILE, "utf8"));
  await buildOrShipTenderNormalcy();

  // Fill contracts.unp for the OCDS-sourced rows, whose releases carry no УНП.
  // Mirrors the call at the end of load_pg.ts: contracts and tenders load in
  // either order, so both loaders run this idempotent resolver and whichever
  // finishes second is the one that actually fills them. Skipped when 049 has
  // not been applied yet (tenders-only load against a contracts-less DB).
  const { rows: fnRows } = await getPool().query<{ present: boolean }>(
    "SELECT to_regprocedure('resolve_contract_unp()') IS NOT NULL AS present",
  );
  if (fnRows[0].present) {
    const { rows: res } = await getPool().query<{
      resolve_contract_unp: string;
    }>("SELECT resolve_contract_unp()");
    console.log(
      `resolved unp for ${res[0].resolve_contract_unp} ocds contracts`,
    );

    // cais_id is DERIVED from (unp, ocid), so a resolver that just filled a unp
    // has invalidated it — re-derive here, in the same guard, or the row keeps a
    // cais_id computed from the null unp it had a moment ago. That is not
    // hypothetical: the 2026-08-03 tenders backfill (69 recovered days) let the
    // resolver fill 182 contracts, and `procurement_ingestion_regression`'s
    // "cais_id must equal unp when unp is present" failed on exactly those 182.
    // load_pg.ts derives cais_id BEFORE its own resolve_contract_unp() call, so
    // it has the same hole and carries the same re-derivation.
    await getPool().query(
      `UPDATE contracts SET cais_id = contract_cais_ref(unp, ocid)
       WHERE cais_id IS DISTINCT FROM contract_cais_ref(unp, ocid)`,
    );
  }

  // Recover contracts.lot_name from the now-fresh tenders (fuller per-lot text
  // than the АОП-truncated contract.title). Mirrors the call in load_pg.ts —
  // whichever loader runs second fills them. Guarded on 050 having been applied
  // (a contracts-less tenders load leaves the function absent). (050_contract_lot_name)
  const { rows: lotFn } = await getPool().query<{ present: boolean }>(
    "SELECT to_regprocedure('enrich_contract_lot_names()') IS NOT NULL AS present",
  );
  if (lotFn[0].present) {
    const { rows: res } = await getPool().query<{
      enrich_contract_lot_names: number;
    }>("SELECT enrich_contract_lot_names()");
    console.log(
      `lot names recovered for ${res[0].enrich_contract_lot_names} contracts`,
    );
  }

  // Fill the visibility map both tables were rebuilt without. Last, so nothing
  // else in this loader is still holding back the xmin horizon — see
  // vacuumAfterReload for why autovacuum never does this itself.
  //
  // `tenders` is the one on a hot serving path, and it had SILENTLY GIVEN BACK
  // migration 113. That file exists to make the /procurement/tenders browser's
  // count+sum and its two facet GROUP BYs Index-Only Scans over idx_tenders_order
  // (its measured target: 4,357 buffers → 75), and db_table.js routes them at the
  // base table rather than the tenders_list view for the same reason. With
  // relallvisible = 0 the plan is still *named* an Index Only Scan but every tuple
  // visits the heap: measured 2026-08-11 on the default (this-parliament) scope,
  // 5,047 buffers with `Heap Fetches: 6088`, restored to 87 with `Heap Fetches: 0`.
  // Nothing about 113 or the corpus had changed — the reload shape alone undid it.
  //
  // tender_normalcy_cache is here because the same transaction shape leaves it in
  // the same state, not because it costs anything today: its only reader is a PK
  // point lookup returning `payload`, which is not in the index, so no index-only
  // scan was ever possible for it (5 buffers either way).
  await vacuumAfterReload("tenders", "tender_normalcy_cache");

  await installProcurementQuery();
  return { rows: rows.length, years: [...years].sort() };
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (!existsSync(tendersDir)) {
    console.error(`No tenders data at ${tendersDir} — run the ingest first.`);
    process.exit(1);
  }
  const t0 = Date.now();
  loadTendersPg()
    .then(async ({ rows, years }) => {
      console.log(
        `loaded ${rows} tenders → Postgres (${years[0]}..${years.at(-1)}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
      );
      await end();
    })
    .catch(async (e) => {
      console.error(e);
      await end();
      process.exit(1);
    });
}
