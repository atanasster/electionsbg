import { installProcurementQuery } from "./lib/installProcurementQuery";
// Load the contract corpus into Postgres — the PG port of load_procurement.ts.
// Reuses the shared column⇄field map (lib/procurement_schema) so the loaded rows
// are identical to the SQLite loader's; the generators (source-agnostic) then
// read from PG instead of node:sqlite. Full rebuild from the month shards.
//
//   pnpm run db:load:pg          (needs `pnpm run db:pg:up` first)
//
// See docs/plans/postgres-migration-v1.md.

import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PROC_DIR } from "./lib/paths";
import {
  allRows,
  getPool,
  exec,
  withClient,
  withTx,
  vacuumAfterReload,
  refreshMatviewConcurrently,
  end,
} from "./lib/pg";
import { copyRows } from "./lib/copy";
import { shipTable, targetIsCloud } from "./lib/shipTable";
import { rebuildRiskGradeScoped } from "./lib/riskGradeScoped";
import {
  COLUMN_NAMES,
  contractToRow,
  CONTRACTS_MERGE_UPSERT_SQL,
  CONTRACTS_MERGE_DELETE_SQL,
} from "./lib/procurement_schema";
import {
  INGEST_SUMMARY_THRESHOLD,
  upsertChangelogDay,
} from "./lib/ingest_changelog";
import { refreshScopedPrecomputes } from "./lib/scopedMatviews";
import type { Contract } from "../procurement/types";
import { execRebuildRiskCache } from "./lib/rebuildRiskCache";
import {
  planShardLoad,
  readMonthShards,
  writeShardMarks,
  type ShardLoadPlan,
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
const SCHEMA_FILE = path.join(SCHEMA_DIR, "001_procurement.sql");
const CONTRACTS_UNP_FILE = path.join(SCHEMA_DIR, "049_contracts_unp.sql");
const CONTRACT_LOT_FILE = path.join(SCHEMA_DIR, "050_contract_lot_name.sql");
const CONTRACT_CURRENT_VALUE_FILE = path.join(
  SCHEMA_DIR,
  "078_contracts_current_value.sql",
);
const CONTRACT_CAIS_ID_FILE = path.join(
  SCHEMA_DIR,
  "079_contracts_cais_id.sql",
);
const CONSORTIUM_FILE = path.join(SCHEMA_DIR, "087_procurement_consortium.sql");
const DROP_CURRENT_VALUE_FILE = path.join(
  SCHEMA_DIR,
  "088_drop_current_amount_eur.sql",
);
const TRACKING_FILE = path.join(SCHEMA_DIR, "005_ingest_tracking.sql");
const CONTRACTOR_SEARCH_FILE = path.join(
  SCHEMA_DIR,
  "006_contractor_search.sql",
);
const COMPANY_API_FILE = path.join(SCHEMA_DIR, "011_company_api.sql");
const CABINETS_FILE = path.join(SCHEMA_DIR, "013_cabinets.sql");
const DEBARRED_SCHEMA_FILE = path.join(SCHEMA_DIR, "014_debarred.sql");
const RELATIONSHIPS_FILE = path.join(
  SCHEMA_DIR,
  "017_company_relationships.sql",
);
const SECTOR_STATS_FILE = path.join(SCHEMA_DIR, "018_sector_stats.sql");
const FUNDS_SCHEMA_FILE = path.join(SCHEMA_DIR, "015_funds.sql");
const FUND_PROJECTS_SCHEMA_FILE = path.join(
  SCHEMA_DIR,
  "016_fund_projects.sql",
);
const INSTITUTION_FILE = path.join(SCHEMA_DIR, "020_institution.sql");
const AWARDER_SEATS_FILE = path.join(SCHEMA_DIR, "021_awarder_seats.sql");
const AWARDER_API_FILE = path.join(SCHEMA_DIR, "023_awarder_api.sql");
const PROC_OVERVIEW_FILE = path.join(
  SCHEMA_DIR,
  "025_procurement_overview.sql",
);
// 167 is a FUNCTION over `contracts` and carries no data, so no db:load:* would
// ever ship it on its own — and `/api/db/national-competition` has NO
// missingMigration degrade, so an unapplied 167 is a 500 on every sector page
// that puts a baseline beside its own rate. It rides here because this loader
// owns the table it reads.
const NATIONAL_COMPETITION_FILE = path.join(
  SCHEMA_DIR,
  "167_national_competition.sql",
);
const PROC_CONCENTRATION_FILE = path.join(
  SCHEMA_DIR,
  "026_procurement_concentration.sql",
);
const PROC_FLOW_FILE = path.join(SCHEMA_DIR, "027_procurement_flow.sql");
const PROC_SCANNER_FILE = path.join(SCHEMA_DIR, "028_procurement_scanner.sql");
const PROC_RISK_FEED_FILE = path.join(
  SCHEMA_DIR,
  "029_procurement_risk_feed.sql",
);
const PROC_BY_SETTLEMENT_FILE = path.join(
  SCHEMA_DIR,
  "030_procurement_by_settlement.sql",
);
const PROC_RANKINGS_FILE = path.join(
  SCHEMA_DIR,
  "031_procurement_rankings.sql",
);
const DUAL_CORPUS_FILE = path.join(SCHEMA_DIR, "077_dual_corpus_rankings.sql");
const TENDER_DETAIL_FILE = path.join(SCHEMA_DIR, "032_tender_detail.sql");
const PROC_RISK_INDEXES_FILE = path.join(
  SCHEMA_DIR,
  "033_procurement_risk_indexes.sql",
);
const CONTRACT_RISK_CACHE_FILE = path.join(
  SCHEMA_DIR,
  "112_contract_risk_cache.sql",
);
const REF_PROCUREMENT_FILE = path.join(SCHEMA_DIR, "034_ref_procurement.sql");
const PROC_SEARCH_FILE = path.join(SCHEMA_DIR, "035_procurement_search.sql");
const PROC_SECTORS_FILE = path.join(SCHEMA_DIR, "036_procurement_sectors.sql");
const PROC_BENCHMARKS_FILE = path.join(
  SCHEMA_DIR,
  "037_procurement_benchmarks.sql",
);
const SECTOR_PEERS_WINDOW_FILE = path.join(
  SCHEMA_DIR,
  "038_sector_peers_window.sql",
);
const PROC_NORMALCY_FILE = path.join(
  SCHEMA_DIR,
  "063_procurement_normalcy.sql",
);
const PROC_NORMALCY_CACHE_FILE = path.join(
  SCHEMA_DIR,
  "064_procurement_normalcy_cache.sql",
);
const PROC_NORMALCY_BUILD_FILE = path.join(
  SCHEMA_DIR,
  "064b_procurement_normalcy_build.sql",
);
const GOVERNMENTS_FILE = path.join(PROC_DIR, "..", "governments.json");
const DEBARRED_FILE = path.join(PROC_DIR, "debarred.json");
const monthShardDir = path.join(PROC_DIR, "contracts");

// Populate procurement_normalcy_cache (064, a TABLE). LOCAL: run the 064b build
// query in-place — cheap on dedicated cores. CLOUD: the build would take ~40 min
// on the shared-core instance, so instead stream the already-computed rows from
// local Postgres straight into the cloud table (COPY TO STDOUT → COPY FROM STDIN).
// The cohort payload is a deterministic function of `contracts`, and we've just
// loaded the identical corpus on both sides, so local rows == what cloud would
// compute (percentiles are ROUNDed, masking any last-ULP float drift).
const buildOrShipNormalcy = async (): Promise<void> => {
  if (!targetIsCloud()) {
    // This build runs ONLY here (cloud receives the rows by COPY), and it spills
    // more than the cloud-matching temp_file_limit docker-compose.yml sets
    // (measured: 53400 at 2,569,247 kB). That limit exists to surface steps that
    // would fail on Cloud SQL; this one never runs there, so lift it for this
    // transaction only. exec() sends the file as one implicit transaction, which
    // is what scopes SET LOCAL.
    await exec(
      "SET LOCAL temp_file_limit = -1;\n" +
        readFileSync(PROC_NORMALCY_BUILD_FILE, "utf8"),
    );
    return;
  }
  // CLOUD path: pull precomputed rows from local docker (:5433). The COPY
  // pipeline + emptiness guard + row-count verification live in lib/shipTable.
  await shipTable("procurement_normalcy_cache");
};

const gitSha = (): string => {
  try {
    return execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
};

// The month-shard ledger (B5): a contract is filed under `date`'s month by every
// shard writer, and the scoped DELETE below selects database rows by the same rule.
const SHARD_PREFIX = "contracts-shard:";
const contractMonth = (r: unknown): string =>
  ((r as Contract).date ?? "").slice(0, 7);
// The ledger is invalidated by any change to how a shard row becomes a table row.
// This loader's whole import closure (the row mapping, the COPY encoder, the merge)
// plus the table DDL.
const contractsCodeSha = (): string =>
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

export const loadPg = async (): Promise<{
  /** Rows read from the month shards — NOT the final `contracts` row count. */
  rows: number;
  years: string[];
  batchId: number;
  rowsNew: number;
  /**
   * Synthetic `obed-` carrier rows rebuild_consortium() minted, which have no
   * shard row. `rows + consortiumCarriers` is `count(*) FROM contracts`.
   */
  consortiumCarriers: number;
}> => {
  await waitForPg();
  await exec(readFileSync(FN_FILE, "utf8"));
  await exec(readFileSync(SCHEMA_FILE, "utf8"));
  // 001's CREATE TABLE IF NOT EXISTS is a no-op on an existing database, so the
  // unp column + resolver arrive as their own ALTER-based migration.
  await exec(readFileSync(CONTRACTS_UNP_FILE, "utf8"));
  await exec(readFileSync(CONTRACT_LOT_FILE, "utf8"));
  await exec(readFileSync(CONTRACT_CURRENT_VALUE_FILE, "utf8"));
  await exec(readFileSync(CONTRACT_CAIS_ID_FILE, "utf8"));
  // Consortium/framework columns + rebuild_consortium(). Adds columns only here
  // (the fn is invoked post-MERGE below); references contract_cais_ref from 079.
  await exec(readFileSync(CONSORTIUM_FILE, "utf8"));
  // Idempotent cleanup: drop the vestigial local-only current_amount_eur column.
  await exec(readFileSync(DROP_CURRENT_VALUE_FILE, "utf8"));
  await exec(readFileSync(TRACKING_FILE, "utf8"));
  await exec(readFileSync(CONTRACTOR_SEARCH_FILE, "utf8"));
  await exec(readFileSync(COMPANY_API_FILE, "utf8"));
  await exec(readFileSync(CABINETS_FILE, "utf8"));
  await exec(readFileSync(DEBARRED_SCHEMA_FILE, "utf8"));
  await exec(readFileSync(RELATIONSHIPS_FILE, "utf8"));
  await exec(readFileSync(SECTOR_STATS_FILE, "utf8"));
  // Ensure the funds tables exist (data loaded by load_funds_pg) so
  // institution_identity / company_geography can reference them even on a
  // contracts-only load. awarder_seats data is loaded by load_awarder_seats_pg.
  await exec(readFileSync(FUNDS_SCHEMA_FILE, "utf8"));
  await exec(readFileSync(FUND_PROJECTS_SCHEMA_FILE, "utf8"));
  await exec(readFileSync(INSTITUTION_FILE, "utf8"));
  await exec(readFileSync(AWARDER_SEATS_FILE, "utf8"));
  await exec(readFileSync(AWARDER_API_FILE, "utf8"));
  await exec(readFileSync(PROC_OVERVIEW_FILE, "utf8"));
  await exec(readFileSync(NATIONAL_COMPETITION_FILE, "utf8"));
  await exec(readFileSync(PROC_CONCENTRATION_FILE, "utf8"));
  await exec(readFileSync(PROC_FLOW_FILE, "utf8"));
  await exec(readFileSync(PROC_SCANNER_FILE, "utf8"));
  await exec(readFileSync(PROC_RISK_FEED_FILE, "utf8"));
  await exec(readFileSync(PROC_BY_SETTLEMENT_FILE, "utf8"));
  await exec(readFileSync(PROC_RANKINGS_FILE, "utf8"));
  // Cross-corpus (ЗОП × ИСУН) leaderboard — the funds tables (015/016) are
  // applied above, so both relations exist here even before funds are loaded.
  await exec(readFileSync(DUAL_CORPUS_FILE, "utf8"));
  await exec(readFileSync(TENDER_DETAIL_FILE, "utf8"));
  await exec(readFileSync(PROC_RISK_INDEXES_FILE, "utf8"));
  // Per-contract risk index — depends on the shared risk views 033 just created
  // (and on is_direct_award from 041, applied by load_tr_pg; the rebuild guards
  // on it and returns 0 rather than failing when it is not there yet).
  await exec(readFileSync(CONTRACT_RISK_CACHE_FILE, "utf8"));
  await exec(readFileSync(REF_PROCUREMENT_FILE, "utf8"));
  await exec(readFileSync(PROC_SEARCH_FILE, "utf8"));
  await exec(readFileSync(PROC_SECTORS_FILE, "utf8"));
  await exec(readFileSync(PROC_BENCHMARKS_FILE, "utf8"));
  await exec(readFileSync(SECTOR_PEERS_WINDOW_FILE, "utf8"));
  await exec(readFileSync(PROC_NORMALCY_FILE, "utf8"));
  await exec(readFileSync(PROC_NORMALCY_CACHE_FILE, "utf8"));

  const shards = readMonthShards(monthShardDir);
  const rows = shards.flatMap((s) => s.rows as Contract[]);
  const years = new Set(shards.map((s) => s.month.slice(0, 4)));
  const codeSha = contractsCodeSha();
  const plan: ShardLoadPlan = await withClient((c) =>
    planShardLoad(c, {
      prefix: SHARD_PREFIX,
      shards,
      codeSha,
      monthOf: contractMonth,
    }),
  );
  // A scoped load stages the changed months, plus the rows a previous load rewrote
  // after the merge, so the upsert restores them to their shard state before the
  // same post-merge steps run again:
  //   - every row rebuild_consortium() rewrote (members zeroed, carriers re-valued,
  //     frameworks tagged) — that function needs the WHOLE corpus in its fresh
  //     equal-split state;
  //   - every row whose shard carries no УНП but whose table row does —
  //     resolve_contract_unp() filled it from `tenders` (and cais_id / lot_name
  //     follow), and a full load re-derives that from the current tenders every time.
  //     A row it has NOT filled needs nothing: the resolver revisits every NULL.
  let staged: Contract[] = rows;
  if (plan.mode === "scoped") {
    const changed = new Set(plan.changed);
    const rewritten = new Set(
      (
        await allRows<{ key: string }>(
          `SELECT key FROM contracts
            WHERE consortium_role IS NOT NULL OR joint_kind IS NOT NULL
               OR (unp IS NOT NULL AND key = ANY($1::text[]))`,
          [rows.filter((r) => !r.unp).map((r) => r.key)],
        )
      ).map((r) => r.key),
    );
    staged = rows.filter(
      (r) => changed.has(contractMonth(r)) || rewritten.has(r.key),
    );
    console.log(
      `[contracts] scoped load: ${plan.changed.length} changed month(s)` +
        `${plan.changed.length ? ` (${plan.changed.join(", ")})` : ""}, ` +
        `${staged.length.toLocaleString()} of ${rows.length.toLocaleString()} rows staged`,
    );
  } else console.log(`[contracts] full load (${plan.reason})`);
  let batchId = 0;
  let rowsNew = 0;
  let consortiumCarriers = 0;

  // Stage the fresh corpus into an unlogged table FIRST, on its own connection
  // and OUTSIDE the merge transaction — this streamed 754 MB COPY over the Cloud
  // SQL proxy takes minutes but touches only contracts_stage, so it never locks
  // the live `contracts` table. Streamed rather than batched INSERT; the
  // generator stays lazy so we don't hold a second copy of the in-memory corpus.
  // Encoder round-trip-verified in tests/copy.data.test.ts.
  await withClient(async (c) => {
    await c.query("DROP TABLE IF EXISTS contracts_stage");
    // INCLUDING GENERATED keeps title_fold + column types byte-identical to
    // contracts, so the INSERT … SELECT below needs no casts.
    await c.query(
      "CREATE UNLOGGED TABLE contracts_stage (LIKE contracts INCLUDING GENERATED INCLUDING DEFAULTS)",
    );
    await copyRows(
      c,
      "contracts_stage",
      COLUMN_NAMES,
      (function* () {
        for (const row of staged) yield contractToRow(row);
      })(),
    );
    // PK both dedupes the corpus (the ADD fails loudly on a duplicate key, as the
    // old COPY-into-contracts did) and speeds the merge join + anti-join delete.
    await c.query("ALTER TABLE contracts_stage ADD PRIMARY KEY (key)");
    await c.query("ANALYZE contracts_stage");
  });

  await withTx(async (c) => {
    // MERGE the staged corpus into the live table. Upsert (changed/new only) and
    // delete (removed keys) each take RowExclusiveLock, NOT AccessExclusive, so
    // concurrent /procurement reads never block — the fix for the reload-window
    // 500s (see reference_contracts_reload_lock; replaces TRUNCATE + COPY).
    await c.query(CONTRACTS_MERGE_UPSERT_SQL);
    if (plan.mode === "full") await c.query(CONTRACTS_MERGE_DELETE_SQL);
    // Scoped: the anti-join only reaches the reloaded months. Every row a shard
    // dropped lived in a month whose shard therefore changed, including a row that
    // moved to another month (both files changed).
    else
      await c.query(
        `${CONTRACTS_MERGE_DELETE_SQL} AND left(c.date, 7) = ANY($1::text[])`,
        [plan.changed],
      );
    // Parity guard: after the merge the live table must hold exactly the shard
    // corpus — every shard row, nothing else. Synthetic obed- carriers have no shard
    // row (a scoped load keeps the previous load's until rebuild_consortium() below
    // replaces them). A mismatch means a merge bug — fail the load rather than
    // silently serve a corrupted corpus.
    const chk = await c.query<{ live: string }>(
      "SELECT count(*) AS live FROM contracts WHERE coalesce(contractor_eik, '') NOT LIKE 'obed-%'",
    );
    const live = Number(chk.rows[0].live);
    if (live !== rows.length)
      throw new Error(
        `contracts merge parity check failed (${plan.mode}): live=${live} shards=${rows.length}`,
      );

    // Canonical ЦАИС join key (cais_id) — derived from unp/ocid so in-house /
    // negotiated awards (T-id only) reconcile against СИГМА. Not COPY'd (it's a
    // plain column, absent from COLUMN_NAMES), so set it here for new/changed
    // rows. IS DISTINCT guard → touches only rows that actually changed; the
    // UPDATE takes RowExclusiveLock (readers never block). See
    // 079_contracts_cais_id.sql for why this is a plain column, not GENERATED.
    await c.query(
      `UPDATE contracts SET cais_id = contract_cais_ref(unp, ocid)
       WHERE cais_id IS DISTINCT FROM contract_cais_ref(unp, ocid)`,
    );

    // date_signed invariant: the contracts table renders date_signed as its
    // single canonical date, so it must never be null/empty. Normalisation
    // already falls it back to `date` (normalize*.ts), but stale JSON shards
    // loaded without a re-normalise could still carry nulls — backfill from
    // `date` here so every load lands the invariant regardless of shard age.
    // Idempotent (touches only null/empty rows); mirrors the standalone
    // 107_contract_date_signed_backfill.sql for cloud no-reload deploys.
    await c.query(
      `UPDATE contracts SET date_signed = date
       WHERE date_signed IS NULL OR date_signed = ''`,
    );

    // Consortium/framework attribution. The MERGE just restored every joint-award
    // member row to its fresh equal split (a scoped load restages them for exactly
    // this), and rebuild_consortium() deletes every prior synthetic carrier itself
    // (a scoped DELETE leaves those of unchanged months), so the corpus is in the
    // equal-split state it needs: it moves each true consortium's full value onto one carrier entity
    // (real ДЗЗД or a synthetic obed-… keyed by member set), zeroes the members,
    // and tags рамк frameworks. Runs BEFORE the search rebuilds so the synthetic
    // carrier EIKs land in contractor_search. See 087_procurement_consortium.sql.
    await c.query("SELECT rebuild_consortium()");

    // Count the synthetic carriers it just minted, so the run's log line can
    // report the TABLE count beside the SHARD count. Those two legitimately
    // differ by exactly this number — the carriers have no shard row by
    // construction — and reporting only the shard count has already cost one
    // investigation into a 2,680-row "leak" that was this. Read inside the tx
    // so the figure belongs to this load rather than to whatever a later
    // concurrent write leaves behind.
    const carriers = await c.query<{ n: string }>(
      "SELECT count(*) AS n FROM contracts WHERE contractor_eik LIKE 'obed-%'",
    );
    consortiumCarriers = Number(carriers.rows[0].n);

    // Contract-name search index — distinct contractor as they appear in the
    // corpus (covers contractors absent from TR). Rebuilt each load.
    //
    // ⚠️ `own_eur` / `primary_name` ARE PER (EIK, NAME) AND PER EIK RESPECTIVELY, and the
    // whole point is that they are computed here rather than left to the query. The name on
    // a row is one buyer's spelling; the money `search_contractors` reports is the EIK's
    // whole history — so a name filed against the wrong ЕИК advertises a stranger's total.
    // Measured: „Клет българия" ООД appears once (€6,036) under EIK 103795327, which is
    // БИТ И ТЕХНИКА and holds €2,214,873. See 006's header for the corpus-wide numbers.
    //
    // The dominant name is picked by MONEY, tie-broken by `name` so two loads of the same
    // corpus cannot disagree about what a company is called.
    //
    // ⚠️ 1,226 EIKs (4.1%) HAVE NO MONEY TO BE DOMINANT WITH, so for those `primary_name`
    // is the collation-first name and NOT a dominance claim: `rebuild_consortium()` zeroes
    // joint-award member rows, and an amendment-only EIK sums to 0 by construction.
    // Consequence for every consumer: on those 1,271 rows `own_eur` and `contracts_eur`
    // are BOTH 0, so COMPARE (`own_eur < k * contracts_eur`, false at 0/0 — correct, they
    // escape suppression) and never DIVIDE. Zero is a third answer here — „no money to
    // apportion" — and is not the same claim as „a 0% share of real money", which is the
    // 467 rows the columns actually exist for.
    //
    // ⚠️ `own_eur` is a LOAD-time sum grouped by (eik, name); `contracts_eur` is a
    // QUERY-time sum over the whole EIK inside `search_contractors`. Two `double precision`
    // summations in different orders, so they do not agree bit-for-bit — measured drift
    // 6.2e-06. Fine for `<`, fatal for `=` or for rendering „100%".
    //
    // ⚠️ The `name` tiebreak resolves through `LC_COLLATE`, which is a per-DATABASE
    // property — and these tables are rebuilt independently by `db:load:pg` and
    // `db:load:pg:cloud`. ~80 EIKs of 29,689 (35 with a real tie at the top, ~45 from the
    // zero-money class) could therefore pick a different name on a differently-collated
    // instance. Not pinned with `COLLATE "C"` because that changes which name wins today,
    // i.e. it is a data change rather than a no-op.
    //
    // ⚠️ TWIN OF THE AWARDER BLOCK BELOW — change both, or one search side silently keeps
    // the old rule.
    await c.query("TRUNCATE contractor_search");
    await c.query(
      `WITH own AS (
         SELECT contractor_eik AS eik, contractor_name AS name,
                coalesce(sum(amount_eur) FILTER (WHERE tag = 'contract'), 0) AS own_eur
         FROM contracts WHERE contractor_eik <> '' GROUP BY 1, 2
       ),
       dom AS (
         SELECT DISTINCT ON (eik) eik, name AS primary_name
         FROM own ORDER BY eik, own_eur DESC, name
       )
       INSERT INTO contractor_search (eik, name, own_eur, primary_name)
       SELECT o.eik, o.name, o.own_eur, d.primary_name
       FROM own o JOIN dom d USING (eik)`,
    );

    // Buyer-name search index (combined procurement search) — same treatment
    // for the awarder side, plus the per-eik volume precomputed here so
    // search_awarders never touches contracts at query time. Alias rows of
    // the same eik carry the same totals. Rebuilt each load.
    await c.query("TRUNCATE awarder_search");
    await c.query(
      // `own_eur` / `primary_name`: the buy-side twin of the contractor block above, same
      // rule and same tiebreak. ⚠️ TWIN — change both. The per-EIK totals really are
      // repeated on every alias — all five spellings of EIK 000689061 carry 2791 /
      // €62,620,984 — which is exactly what makes a minority alias advertise the whole
      // buyer's money.
      //
      // ⚠️ ASYMMETRIC WITH THE SELL SIDE, DELIBERATELY. `own` filters `awarder_name <> ''`
      // and `agg` does not, so `Σ own_eur ≤ contracts_eur` for a buyer with blank-named
      // rows — that money belongs to no search row and can never be owned by one, while
      // `contracts_eur` must stay the buyer's WHOLE volume, since that is the figure the
      // dropdown prints. The contractor block above applies no name filter at all, so its
      // partition is exhaustive and `Σ own_eur ≡ contracts_eur` holds by construction.
      // Measured 2026-09-02: 0 rows with a blank or NULL `awarder_name` out of 410,486, so
      // the gap is 0 today — but a consumer must not read a shortfall as evidence of
      // aliasing.
      `WITH agg AS (
         SELECT awarder_eik AS eik, count(*) AS contracts,
                coalesce(sum(amount_eur) FILTER (WHERE tag = 'contract'), 0) AS contracts_eur
         FROM contracts WHERE awarder_eik <> '' GROUP BY awarder_eik
       ),
       own AS (
         SELECT awarder_eik AS eik, awarder_name AS name,
                coalesce(sum(amount_eur) FILTER (WHERE tag = 'contract'), 0) AS own_eur
         FROM contracts WHERE awarder_eik <> '' AND awarder_name <> '' GROUP BY 1, 2
       ),
       dom AS (
         SELECT DISTINCT ON (eik) eik, name AS primary_name
         FROM own ORDER BY eik, own_eur DESC, name
       )
       INSERT INTO awarder_search (eik, name, contracts, contracts_eur, own_eur, primary_name)
       SELECT o.eik, o.name, a.contracts, a.contracts_eur, o.own_eur, d.primary_name
       FROM own o JOIN agg a USING (eik) JOIN dom d USING (eik)`,
    );

    // Feature 2: open a batch, then record first-seen for any key not already
    // known (existing keys keep their original batch). rows_new = the delta.
    const b = await c.query(
      "INSERT INTO ingest_batches (source, rows_total) VALUES ('shards', $1) RETURNING id",
      [rows.length],
    );
    batchId = b.rows[0].id as number;
    const ins = await c.query(
      `INSERT INTO contract_first_seen (key, batch_id)
       SELECT key, $1 FROM contracts
       ON CONFLICT (key) DO NOTHING`,
      [batchId],
    );
    rowsNew = ins.rowCount ?? 0;
    // Same detail/summary gate as the other datasets: a normal daily delta is
    // itemised per-contract in recent_updates; a bulk backfill / cold load above
    // the threshold collapses to one summary line instead of 100k+ feed rows.
    const mode = rowsNew > INGEST_SUMMARY_THRESHOLD ? "summary" : "detail";
    await c.query(
      "UPDATE ingest_batches SET rows_new = $1, mode = $2 WHERE id = $3",
      [rowsNew, mode, batchId],
    );
    // Roll into the day-coalesced changelog history (same-day loads accumulate).
    await upsertChangelogDay(c, "shards", rowsNew, rows.length);
    // The ledger records what this database now holds, committed with it.
    await writeShardMarks(c, SHARD_PREFIX, shards, codeSha);

    // Upsert (not TRUNCATE) so the TR loader's meta stamps survive re-loads.
    const sorted = [...years].sort();
    for (const [k, v] of [
      ["schema_version", "pg/001_procurement.sql"],
      ["generated_at", new Date().toISOString()],
      ["code_git_sha", gitSha()],
      ["contracts", String(rows.length)],
      ["coverage", `${sorted[0]}..${sorted.at(-1)}`],
    ])
      await c.query(
        "INSERT INTO meta (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
        [k, v],
      );
  });

  // Staging table has served its purpose — drop it (unlogged, so it also
  // vanishes on a crash restart; this is the clean-exit path).
  await exec("DROP TABLE IF EXISTS contracts_stage");

  // Refresh planner statistics immediately — the merge touched an unknown slice
  // of rows and (for a cold load) grew the table from empty, so column
  // histograms and reltuples can lag until autovacuum runs and the FIRST queries
  // after a load would plan blind. (Harmless for correctness — every plan still
  // sorts globally — but it removes the "was it stale stats?" variable and keeps
  // first-hit /api/db/table + search plans honest.)
  // The OCDS releases publish no УНП, so those rows arrive with unp NULL and are
  // resolved from the tender that shares their ocid. A no-op when `tenders` has
  // not been loaded yet (fresh DB, contracts-first order) — load_tenders_pg.ts
  // calls the same function after its own COPY, so whichever runs second fills
  // them and neither ordering leaves the column stale.
  const { rows: unpRes } = await getPool().query<{
    resolve_contract_unp: string;
  }>("SELECT resolve_contract_unp()");
  console.log(
    `resolved unp for ${unpRes[0].resolve_contract_unp} ocds contracts`,
  );

  // Re-derive cais_id: the block above set it from (unp, ocid) BEFORE this
  // resolver ran, so every unp it just filled leaves a cais_id derived from the
  // null it replaced. The IS DISTINCT guard makes this a no-op in the common
  // case where the resolver filled nothing. Same re-derivation lives in
  // load_tenders_pg.ts, which calls the same resolver. (079_contracts_cais_id)
  await getPool().query(
    `UPDATE contracts SET cais_id = contract_cais_ref(unp, ocid)
     WHERE cais_id IS DISTINCT FROM contract_cais_ref(unp, ocid)`,
  );

  // Recover each contract's fuller per-lot description from its УНП-matched
  // tender (contracts.lot_name) — АОП truncates the lot tail in contracts.title.
  // Runs after unp resolution (its join key) and is a no-op if tenders are not
  // loaded yet; load_tenders_pg re-runs it after its own COPY. (050_contract_lot_name)
  const { rows: lotRes } = await getPool().query<{
    enrich_contract_lot_names: number;
  }>("SELECT enrich_contract_lot_names()");
  console.log(
    `lot names recovered for ${lotRes[0].enrich_contract_lot_names} contracts`,
  );

  await exec("ANALYZE contracts, contractor_search, awarder_search");

  // Cabinet timeline (governments.json → cabinets) for the government-correlation
  // view. Tiny (~18 rows); the /db pages read it from PG, not JSON.
  if (existsSync(GOVERNMENTS_FILE)) {
    const govs = (
      JSON.parse(readFileSync(GOVERNMENTS_FILE, "utf8")) as {
        governments: Array<{
          id: string;
          pmBg?: string;
          pmEn?: string;
          startDate: string;
          endDate?: string | null;
          type?: string;
          parties?: string[];
          partiesEn?: string[];
        }>;
      }
    ).governments;
    await withTx(async (c) => {
      // TRUNCATE takes an AccessExclusiveLock held to COMMIT, and `cabinets` is on
      // the /person serving path (082 joins it for a role's cabinet). Acceptable
      // ONLY because the table is ~18 rows — the whole reload is far under the
      // serving pool's 2 s lock_timeout — and this loader is operator-run, never
      // in a request. If cabinets ever grows or this starts running on a schedule,
      // switch to a stage merge (scripts/db/lib/stage_merge.ts).
      await c.query("TRUNCATE cabinets");
      for (const g of govs)
        await c.query(
          `INSERT INTO cabinets (id, pm_bg, pm_en, start_date, end_date, type, parties, parties_en)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
          [
            g.id,
            g.pmBg ?? null,
            g.pmEn ?? null,
            g.startDate,
            g.endDate ?? null,
            g.type ?? null,
            g.parties ?? null,
            g.partiesEn ?? null,
          ],
        );
    });
  }

  // АОП debarred-suppliers register (name-only) → debarred table; name_norm
  // computed via debar_norm() so the /db company page can flag it from PG.
  if (existsSync(DEBARRED_FILE)) {
    const deb =
      (
        JSON.parse(readFileSync(DEBARRED_FILE, "utf8")) as {
          entries?: Array<{
            name: string;
            publishedAt?: string;
            debarredUntil?: string;
            detailsUrl?: string;
          }>;
        }
      ).entries ?? [];
    await withTx(async (c) => {
      await c.query("TRUNCATE debarred");
      for (const d of deb)
        await c.query(
          `INSERT INTO debarred (name, name_norm, published_at, debarred_until, details_url)
           VALUES ($1, debar_norm($1), $2, $3, $4)`,
          [
            d.name,
            d.publishedAt ?? null,
            d.debarredUntil ?? null,
            d.detailsUrl ?? null,
          ],
        );
    });
  }

  // Precomputed aggregates over the freshly-loaded contracts (buyer grand-totals
  // for capture share; sector rank stats; the risk-indexes payload — a
  // full-corpus aggregate too slow to compute per request on Cloud SQL).
  // Refreshed here so they never go stale.
  await exec("REFRESH MATERIALIZED VIEW awarder_totals");
  await exec("REFRESH MATERIALIZED VIEW sector_contractor_stats");
  await exec("REFRESH MATERIALIZED VIEW procurement_risk_indexes_cache");
  // Per-contract risk index (112). Must run AFTER the risk-indexes refresh:
  // both read the same 033 views, and the browser column would otherwise serve
  // a CRI derived from a different snapshot than the contract page's chips.
  await execRebuildRiskCache(exec);
  // Full-corpus (all-years) cache for the by-settlement payload (030) — too slow to compute
  // per request; the route serves it when from/to are both absent.
  //
  // The overview (025) and rankings (031) caches that used to be refreshed here are RETIRED:
  // each answered exactly ONE of the thirty pscope windows, and procurement_payloads (124)
  // answers all thirty. Their matviews are dropped by their own migrations.
  await exec("REFRESH MATERIALIZED VIEW procurement_by_settlement_cache");
  // The PER-SCOPE precomputes (119, 122, 123, 124). They are created by
  // db:load:procurement-scopes:pg, which runs later in db:refresh because they read
  // place_dim (117) and procurement_scopes (118), both loaded after this script. Refreshed
  // here too, so a STANDALONE contracts reload cannot leave /procurement/by-settlement,
  // /procurement/contractors, the settlement pages or the six /procurement dashboard routes
  // (124) serving the previous corpus while every other view has moved on. Inside db:refresh
  // this build is redundant — the scopes loader rebuilds all of them a few steps later, after
  // the seats/place loaders — and that is the accepted price of the standalone case being
  // correct.
  //
  // The list, its order and the refresh semantics live in lib/scopedMatviews, not here: a
  // second copy is how a future migration ends up in one list and not the other.
  await refreshScopedPrecomputes();
  // company_browse_table (188) reads contractor_rank's scope_key='all' rows through a
  // plpgsql wrapper (so the DROP inside 122_contractor_rank.sql — just refreshed above —
  // cannot CASCADE it away), which means nothing else re-derives its contractor columns from
  // a fresh contracts publish. Without this a STANDALONE db:load:pg run leaves /companies'
  // "won a contract" signal and contractor totals on the previous vintage. Skips when 188 has
  // never been applied (returns false), same contract as load_graph_pg.ts's money refresh.
  // Vacuum after the refresh — a CONCURRENT refresh leaves the visibility map stale, and no
  // autovacuum threshold reaches it inside a chain. The `if` is required rather than defensive:
  // the refresh returns false on a database without 188, and VACUUM on an absent relation is
  // 42P01. Full reasoning and the measured cost sit at the same call in
  // scripts/db/load_tr_company_place_pg.ts.
  if (await refreshMatviewConcurrently("company_browse_table"))
    await vacuumAfterReload("company_browse_table");
  // Cross-corpus leaderboard cache (077). Both source relations exist (015/016
  // applied above), so this refresh always succeeds; the intersection is empty
  // until funds are loaded, at which point load_funds_pg re-refreshes it. Must
  // track a contracts reload too, or new contracts wouldn't surface here.
  await exec("REFRESH MATERIALIZED VIEW dual_corpus_rankings_cache");
  // Per-contract "how normal is this procurement?" payloads (064, now a TABLE).
  // The cohort build is a deterministic function of `contracts` — which we've
  // just loaded identically on both sides — so we compute it ONCE on the fast
  // local Postgres and SHIP the rows to Cloud SQL by COPY, instead of the
  // ~40-min REFRESH the shared-core prod instance used to pay (built twice:
  // once at CREATE MATERIALIZED VIEW in apply, once at REFRESH here).
  await buildOrShipNormalcy();
  // The awarder K-Index ranking (built by migration 039 in load_tr_pg) is
  // computed FROM this contract corpus, so it must track a contract reload too —
  // otherwise a procurement-only re-ingest leaves the ranking (and the AI
  // summary's topKindexAwarders) reflecting the previous corpus. Guarded on the
  // view existing (a contracts-first load may run before the TR load creates it).
  const hasKindexRanking = await getPool()
    .query("SELECT to_regclass('public.awarder_kindex_ranking') AS t")
    .then((r) => r.rows[0]?.t != null);
  if (hasKindexRanking)
    await exec("REFRESH MATERIALIZED VIEW awarder_kindex_ranking");

  // The buyer risk-grade leaderboard (migration 041) is likewise computed FROM
  // this corpus and must track a contract reload. Same existence guard.
  const hasGradeRanking = await getPool()
    .query("SELECT to_regclass('public.awarder_risk_grade_ranking') AS t")
    .then((r) => r.rows[0]?.t != null);
  if (hasGradeRanking)
    await exec("REFRESH MATERIALIZED VIEW awarder_risk_grade_ranking");

  // Per-scope risk-grade leaderboards (awarder_risk_grade_scoped, migration 041):
  // one ranking per pscope window the UI can request. Shared helper (also called
  // by load_tr_pg + kzk_appeals.ts --apply) so the served leaderboard tracks
  // every ingest that changes its inputs. Guarded on the 041 schema.
  const hasScoped = await getPool()
    .query("SELECT to_regclass('public.awarder_risk_grade_scoped') AS t")
    .then((r) => r.rows[0]?.t != null);
  if (hasScoped && hasGradeRanking) {
    const n = await withClient((c) => rebuildRiskGradeScoped(c));
    console.log(`  risk-grade scoped: ${n} scopes precomputed`);
  }

  // The spending unit → procurement cross-link (157) is computed FROM this
  // corpus, so a contract reload must refresh it or every ministry row on
  // /budget/ministries keeps the previous vintage's footprint at a 200. Guarded
  // on the function existing: the budget loader is a REFRESH_EXCLUSIONS member,
  // so a procurement-only machine may never have applied 157 at all.
  // The FUNCTION, not the table: they are what is called, and a database with
  // the table and no function (a partial apply) would raise 42883 and abort the
  // contracts load.
  const hasAdminProc = await getPool()
    .query(
      "SELECT to_regprocedure('public.rebuild_budget_admin_procurement()') AS t",
    )
    .then((r) => r.rows[0]?.t != null);
  if (hasAdminProc) {
    const n = await getPool()
      .query("SELECT rebuild_budget_admin_procurement()::text AS n")
      .then((r) => Number(r.rows[0]?.n ?? 0));
    console.log(`  admin↔procurement: ${n} row(s)`);
    // The rebuild is TRUNCATE + INSERT inside one transaction, so it leaves
    // relallvisible = 0 permanently — the same shape documented for
    // budget_personnel. The budget loader vacuums after its own call; this path
    // has to do it too, or a contracts reload silently undoes it.
    await vacuumAfterReload("budget_admin_procurement");
  }

  // NOTE: appealed_ocids / upheld_ocids (042) are NOT refreshed here — they are
  // defined over tenders × kzk_appeals (not contracts), so a contract reload
  // cannot change their contents. They're kept fresh by load_tenders_pg (which
  // re-runs 042's DROP+CREATE) and kzk_appeals.ts --apply. The contracts_list
  // VIEW that joins them picks up new contracts automatically (it's a view).

  // Fill the visibility map procurement_normalcy_cache is rebuilt without —
  // TRUNCATE + INSERT inside one transaction on the local path (064b via `exec`),
  // TRUNCATE + COPY on the cloud one (shipTable), both of which leave
  // relallvisible = 0 for good. See vacuumAfterReload. In the tail, after every `withTx`
  // has committed, so nothing else here is still holding the xmin horizon back.
  //
  // LATENT, not a live cost: the cache's only reader is a PK point lookup
  // returning `payload` (functions/db_routes.js, "procurement-normalcy"), and
  // `payload` is not in the index — so that Index Scan visits the heap either way
  // (5 buffers, measured). It is fixed here because 46,412 pages of permanently
  // unmarked heap is a trap for the NEXT reader, which is exactly how the
  // `tenders` case arrived: an aggregate written against an index that already
  // covered it, silently degraded to full heap fetches.
  //
  // `contracts` is NOT in this list and needs no vacuum — it is stage-MERGEd
  // rather than truncated (RowExclusiveLock, see the merge above), so its map
  // survives a reload: 102,366 of 120,624 pages marked, against 0 for every table
  // on the TRUNCATE path.
  //
  // The two search indexes are TRUNCATE + INSERT inside the transaction above, so they land
  // with `relallvisible = 0` on EVERY contracts load. `reload_visibility_map`'s RELOADED
  // list has named them since it was written, but attributed to „176 refold + its follow-up
  // VACUUM" — a one-off migration, i.e. nothing restored the map after an ORDINARY load.
  // Fixed here rather than left to that migration because this load is what empties it, and
  // because the two columns added 2026-09-02 widen both tables.
  //
  // ⚠️ ONE CALL, NOT THREE. `vacuumAfterReload(...tables)` validates the WHOLE list before
  // issuing any VACUUM — its own header's reason: so a caller cannot read the throw as
  // „nothing happened" — and separate calls give that up between them while opening a
  // connection each.
  await installProcurementQuery();
  await exec(
    readFileSync(
      path.join(SCHEMA_DIR, "198_funding_query_catalogs.sql"),
      "utf8",
    ),
  );
  await vacuumAfterReload(
    "procurement_normalcy_cache",
    "contractor_search",
    "awarder_search",
  );

  return {
    rows: rows.length,
    years: [...years].sort(),
    batchId,
    rowsNew,
    consortiumCarriers,
  };
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (!existsSync(path.join(PROC_DIR, "index.json"))) {
    console.error(`No procurement data at ${PROC_DIR} — run the ingest first.`);
    process.exit(1);
  }
  const t0 = Date.now();
  loadPg()
    .then(async ({ rows, years, batchId, rowsNew, consortiumCarriers }) => {
      // Report the SHARD count and the TABLE count separately. They differ by the
      // synthetic obed- consortium carriers rebuild_consortium() mints, which have
      // no shard row — so a line quoting only `rows` reads as a row leak against
      // `SELECT count(*) FROM contracts`. See 087_procurement_consortium.sql.
      console.log(
        `loaded ${rows} shard rows → ${rows + consortiumCarriers} contracts ` +
          `(+${consortiumCarriers} consortium carriers) in Postgres ` +
          `(${years[0]}..${years.at(-1)}) in ${((Date.now() - t0) / 1000).toFixed(1)}s` +
          `  [batch ${batchId}: ${rowsNew} new]`,
      );
      await end();
    })
    .catch(async (e) => {
      console.error(e);
      await end();
      process.exit(1);
    });
}
