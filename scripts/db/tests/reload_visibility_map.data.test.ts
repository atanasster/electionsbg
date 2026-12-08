// Tier 3 (Postgres-native) — the visibility map every single-transaction
// TRUNCATE+reload silently discards.
//
//   pnpm run test:data
//
// A loader that rebuilds a table with `TRUNCATE` + `INSERT`/`COPY` inside ONE
// transaction leaves `relallvisible = 0` PERMANENTLY, not transiently: TRUNCATE
// mints a new relfilenode with an empty map, every page is then written by a
// transaction that has not committed (so nothing can be marked all-visible), and
// the insert-threshold autovacuum that fires afterwards runs mid-`db:refresh`
// where a concurrent step holds back the xmin horizon — it marks nothing, resets
// `n_ins_since_vacuum` to 0, and with `n_dead_tup` also 0 never revisits the
// table. Postgres then cannot plan an index-only scan on it, ever.
//
// This is a gate on the CAUSE, and it is generic on purpose. The cost of the
// empty map is invisible in every direction a reviewer normally looks: row counts
// reconcile, the corpus is correct, the migration is untouched, and the plan is
// still *named* an Index Only Scan — it just reports `Heap Fetches: <every row>`.
// Both instances found so far were discovered by accident, and the first was
// initially misread as a function-body regression in a file nobody had edited.
//
// The threshold itself lives in `visibilityMapShort` (scripts/db/lib/pg.ts), shared
// with the loader's own post-vacuum read-back so the two cannot disagree about what
// healthy looks like, and unit-tested in lib/pg.test.ts — without that, every green
// run here would prove only that the check never fires.
//
// Requires the Postgres store. Auto-skips when it is unreachable or the table has
// not been loaded, exactly like the other *.data.test.ts gates.

import { test, afterAll } from "vitest";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  allRows,
  dbReachable,
  end,
  vacuumRepairSql,
  visibilityMapShort,
} from "../lib/pg";
import { reportSkip } from "../../lib/report_skip";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

// One entry per table a loader rebuilds with the single-transaction TRUNCATE
// shape, naming the loader that must call `vacuumAfterReload` for it. This list is
// checked against the loaders' actual calls below, so it cannot quietly fall behind
// them — it did once already, missing `nzok_activity_monthly`.
//
// `contracts` used to be deliberately ABSENT, as the counter-example: it is stage-MERGEd
// rather than truncated by `db:load:pg` (RowExclusiveLock, readers never block) and its
// map survives THAT reload intact.
//
// ⚠️ It is listed now, because a second writer breaks the premise. The one-time migration
// 176_translit_homoglyph_refold.sql rewrites EVERY row of seven tables (`UPDATE t SET
// col = col`, to recompute the stored fold after a `translit_bg_latin()` change), which
// is the map-losing shape — and its VACUUM cannot live in the migration, because
// `apply_functions.ts` sends a file through `exec()` as one implicit transaction and
// Postgres refuses VACUUM there. So the vacuum is a documented follow-up command, i.e.
// exactly the kind of step that gets skipped. These entries are what turns skipping it
// into a red gate rather than into index-only scans quietly disappearing from the
// procurement and TR hot paths. `contracts` is 2,449 MB and the largest thing 176
// touches, so it is the one that matters most.
/** `rebuiltByTests` marks a table that a SIBLING data test rebuilds inside this same suite
 *  run, which makes its observed map say nothing about the loader.
 *
 *  There is exactly one today: person_browse.data.test.ts's determinism test issues
 *  `REFRESH MATERIALIZED VIEW CONCURRENTLY person_browse_table` to prove the representative
 *  picks reproduce. A concurrent refresh builds a new heap and swaps it in, so it leaves the
 *  map empty — measured, 6,839/6,839 pages -> 3,411/6,858 — and that test now vacuums
 *  afterwards to put it back. Under vitest's parallel workers that restore CANNOT be relied
 *  on: VACUUM marks nothing while another worker holds a snapshot open, which is the same
 *  held-back-xmin mechanism `vacuumAfterReload` itself declines to throw on (it warns and
 *  names the blocking pid). Asserting hard on a value a concurrent reader can legitimately
 *  suppress makes this file pass or fail by worker scheduling.
 *
 *  The entry STAYS in the list — the `called ⊆ declared` direction above is what verifies
 *  the loader calls vacuumAfterReload at all, and that check is a source-level fact with no
 *  such race. Only the runtime map assertion is skipped, and only for this one table. */
const RELOADED: ReadonlyArray<{
  table: string;
  loader: string;
  rebuiltByTests?: true;
}> = [
  // /companies (188, formerly 178's narrower official_companies) — built by
  // CREATE MATERIALIZED VIEW ... AS inside load_declarations_pg's phase 2, which is the
  // classic empty-map shape. The default page sorts by money over the has_signal-true slice
  // of ~1.02M rows, so that is an index-only scan or it is nothing.
  //
  // ⚠️ FOUR loaders write it, and until 2026-09-06 only the CREATE vacuumed. The other three
  // `REFRESH MATERIALIZED VIEW CONCURRENTLY` it — which diffs into the existing heap rather
  // than rewriting it, so it leaves dead tuples and a stale map exactly as a stage merge does.
  // Measured after an ordinary tr:daily-refresh chain: 8,921 of 24,791 pages, and
  // `company_browse.data.test.ts` red at 644,916 buffers. Naming one loader here is what sent
  // a maintainer looking at the resolver for a chain that never ran it — the same drift the
  // `contractor_search` entry below records.
  {
    table: "company_browse_table",
    loader:
      "pnpm run db:load:declarations:pg --resolve (also db:load:pg, db:load:graph:pg, " +
      "db:load:tr-company-place:pg — all four refresh it)",
  },
  // The НЗОК hospital-payment corpus and its coverage twin — both TRUNCATE +
  // INSERT inside ONE transaction, in the same loader. Added 2026-08-25, when the
  // loader gained its first `vacuumAfterReload`: until then it vacuumed nothing at
  // all, so it contributed no names to the scan below and this gate could not see
  // it. The payments table read 456/456 pages locally on the strength of an
  // autovacuum that happened to land, with `last_vacuum` null.
  {
    table: "nzok_hospital_payments",
    loader: "pnpm run db:load:nzok-hospital:pg",
  },
  {
    table: "nzok_payment_coverage",
    loader: "pnpm run db:load:nzok-hospital:pg",
  },
  // The pitay ЗДОИ corpus (207) — compactAfterReload: `last_seen_at` moves on every
  // row, so each run rewrites the whole heap.
  { table: "zdoi_request", loader: "pnpm run db:load:zdoi:pg" },
  { table: "zdoi_event", loader: "pnpm run db:load:zdoi:pg" },
  { table: "zdoi_forward", loader: "pnpm run db:load:zdoi:pg" },
  // State Budget Law Приложение № 2 (208) — each loaded year DELETEd and re-COPYd.
  {
    table: "budget_named_appropriation",
    loader: "pnpm run db:load:budget-named:pg",
  },
  {
    table: "budget_named_appropriation_amount",
    loader: "pnpm run db:load:budget-named:pg",
  },
  // Council of Ministers spending decrees (209) — DELETEd and re-COPYd from the crawl.
  {
    table: "budget_spending_decree",
    loader: "pnpm run db:load:budget-decrees:pg",
  },
  {
    table: "budget_spending_decree_clause",
    loader: "pnpm run db:load:budget-decrees:pg",
  },
  // ⚠️ THE SCAN BELOW CANNOT SEE THESE TWO. Their vacuum lives in
  // `scripts/prices/load_day.ts`, and neither LOADER_FILES (a glob over
  // `scripts/db/load_*.ts`) nor DELEGATE_FILES (their escaping imports) reaches
  // it — the prices ingest has no `scripts/db/load_prices*.ts` wrapper to be
  // followed from. So the "every table a loader vacuums is listed here"
  // direction is blind here, and these entries exist purely to switch ON the
  // per-table map assertion further down. Adding them is safe because that
  // assertion is one-directional (called ⊆ declared, never the converse).
  //
  // `price_last_seen` (048) is rewritten for every observed row every day, and
  // its one-off seed inserts ~4.4M rows in a single statement — measured
  // straight after that seed: 0 of 8,829 pages all-visible.
  { table: "price_last_seen", loader: "pnpm run prices" },
  { table: "price_current", loader: "pnpm run prices" },
  // `price_product_days` (048): a full rebuild deletes and re-inserts every head
  // product's days, and build_product_days.ts vacuums it after one.
  { table: "price_product_days", loader: "pnpm run prices" },
  // `price_products` is UPDATEd row-for-row by rebuild_catalog every day (chain_count and
  // current_min_eur are zeroed and re-set), so it accumulates a full generation of dead tuples
  // daily — and 048's `title_fold` (a STORED generated column) REWROTE the heap the first time
  // it was applied, leaving relallvisible 0 of 4,352 pages on both databases. That is the one
  // index-only scan on this table that matters: price_products_browse is what makes the
  // /consumption/products arrival 27 buffers instead of 19,261.
  { table: "price_products", loader: "pnpm run prices" },
  {
    table: "declaration_employer_link",
    loader: "db:load:employer-links:pg",
  },
  { table: "grant_contract_link", loader: "db:load:grant-links:pg" },
  { table: "tender_subcontracting", loader: "db:load:subcontractors:pg" },
  { table: "ted_notice", loader: "db:load:ted:pg" },
  { table: "ted_coverage", loader: "db:load:ted:pg" },
  { table: "adfi_inspection", loader: "db:load:adfi:pg" },
  // Both TRUNCATE + COPY in the loader's own transaction (174). The pair is
  // listed as a pair because validity belongs to the (expert, area) row rather
  // than to the expert, so `aop_expert_area` is what every competence-area read
  // scans — an unlisted vacuum there is one nothing verifies took.
  { table: "aop_expert", loader: "db:load:aop-experts:pg" },
  { table: "aop_expert_area", loader: "db:load:aop-experts:pg" },
  // 206 — every vaccines table is stage-merged or upserted in one transaction.
  { table: "his_vaccine_dim", loader: "db:load:vaccines:pg" },
  { table: "his_immunization_month", loader: "db:load:vaccines:pg" },
  { table: "his_immunization_daily", loader: "db:load:vaccines:pg" },
  { table: "ial_shortage_week", loader: "db:load:vaccines:pg" },
  { table: "flu_incidence_week", loader: "db:load:vaccines:pg" },
  { table: "flu_virology_week", loader: "db:load:vaccines:pg" },
  { table: "vaccine_trade_month", loader: "db:load:vaccines:pg" },
  { table: "flu_coverage_eu", loader: "db:load:vaccines:pg" },
  { table: "vaccine_season_plan", loader: "db:load:vaccines:pg" },
  { table: "vaccine_season_event", loader: "db:load:vaccines:pg" },
  { table: "vaccine_tender_dose", loader: "db:load:vaccines:pg" },
  { table: "vaccine_source_asof", loader: "db:load:vaccines:pg" },
  // еФорми request volumes (201): TRUNCATE + COPY in one transaction.
  {
    table: "admin_service_requests",
    loader: "db:load:admin-service-requests:pg",
  },
  {
    table: "admin_service_requests_month",
    loader: "db:load:admin-service-requests:pg",
  },
  { table: "isun_clean_contract", loader: "db:load:clean-delivery:pg" },
  { table: "isun_clean_beneficiary", loader: "db:load:clean-delivery:pg" },
  { table: "adfi_coverage", loader: "db:load:adfi:pg" },
  { table: "obshtina_population", loader: "db:load:municipal-fiscal:pg" },
  { table: "fund_projects", loader: "db:load:funds:pg" },
  { table: "fund_beneficiaries", loader: "db:load:funds:pg" },
  { table: "tenders", loader: "db:load:tenders:pg" },
  // The roll-call corpus (134) and its four precomputes (135). Both loaders ran a BARE
  // `ANALYZE` until 2026-08-21 — the disguise this file exists to catch: it stamps
  // `last_analyze` and never touches the visibility map, so the tables read as freshly
  // maintained while Postgres can no longer plan an index-only scan on them. Neither
  // loader appeared here, and neither could: the scan below reads call sites for
  // `vacuumAfterReload`/`compactAfterReload` BY NAME, so a loader that vacuums nothing
  // contributes no names and is invisible from both directions at once.
  //
  // Measured on this machine the day it was fixed: `vote_item` at 90.8% of pages visible
  // with `last_vacuum` AND `last_autovacuum` both NULL, `mp_similarity` at 97.7% — i.e.
  // autovacuum had happened to reach one and not the other, which is timing, not a
  // guarantee. `pg_stat_user_tables` showed no statistics at all for the four facts.
  //
  // These are on serving paths where the map decides the plan: /api/db/session reads
  // vote_item by date, and mp_similarity is the quadratic matview (744.5 s to rebuild on
  // Cloud SQL) whose per-MP peer reads must ride its indexes cleanly.
  // The /persons matview (120). Built by `CREATE MATERIALIZED VIEW … AS` inside the
  // loader, the canonical empty-map shape, and it ran a bare ANALYZE until 2026-08-21 —
  // measured at 2,743/6,839 pages (40.1%), below visibilityMapShort's own threshold, on
  // the page that sorts 56k people by money and by company count.
  {
    table: "person_browse_table",
    loader: "db:load:persons-browse:pg",
    rebuiltByTests: true,
  },
  { table: "vote_item", loader: "db:load:rollcall:pg" },
  { table: "vote_cast", loader: "db:load:rollcall:pg" },
  { table: "mp_seat", loader: "db:load:rollcall:pg" },
  { table: "party_dim", loader: "db:load:rollcall:pg" },
  { table: "mp_attendance", loader: "db:load:rollcall-derived:pg" },
  { table: "party_cohesion", loader: "db:load:rollcall-derived:pg" },
  {
    table: "party_cohesion_summary",
    loader: "db:load:rollcall-derived:pg",
  },
  { table: "mp_dissent", loader: "db:load:rollcall-derived:pg" },
  { table: "mp_loyalty", loader: "db:load:rollcall-derived:pg" },
  { table: "party_pair_break", loader: "db:load:rollcall-derived:pg" },
  { table: "mp_similarity", loader: "db:load:rollcall-derived:pg" },
  { table: "mp_vote_norm", loader: "db:load:rollcall-derived:pg" },
  // FIVE of the seven tables 176 rewrites wholesale — see the note above. Named by the step
  // that must vacuum them rather than by a loader, because no loader does.
  //
  // ⚠️ The other two — `contractor_search` / `awarder_search`, below — are ALSO 176 tables,
  // but they are TRUNCATE + INSERT on every ordinary contracts load as well, so `db:load:pg`
  // is both the more frequent cause and the fix. Re-pointed 2026-09-02, when that loader
  // gained the calls; before then a maintainer hitting a red assertion here was sent looking
  // for a one-off migration that was not the cause.
  { table: "contracts", loader: "176 refold + its follow-up VACUUM" },
  { table: "contractor_search", loader: "db:load:pg" },
  { table: "awarder_search", loader: "db:load:pg" },
  { table: "person_search", loader: "176 refold + its follow-up VACUUM" },
  { table: "tr_companies", loader: "176 refold + its follow-up VACUUM" },
  { table: "tr_officers", loader: "176 refold + its follow-up VACUUM" },
  { table: "tr_person_roles", loader: "176 refold + its follow-up VACUUM" },
  // Vacuumed by the dossier loader's `--refold` mode, which rewrites every row of the
  // search index after a `translit_bg_latin()` change (176). Not the ordinary load path —
  // that one merges — but a full rewrite when it runs, and the table is read on every
  // tenders search, so an empty map there costs the same as anywhere else.
  {
    table: "tender_search_text",
    loader: "load_tender_dossier_pg.ts --refold",
  },
  { table: "tender_normalcy_cache", loader: "db:load:tenders:pg" },
  { table: "procurement_normalcy_cache", loader: "db:load:pg" },
  { table: "procurement_annexes", loader: "db:load:annexes:pg" },
  // The ЦПРС builders register (170) — both TRUNCATE + COPY inside one
  // transaction, the canonical map-losing shape, and both read on the eligibility
  // check every works contract runs through.
  { table: "cprs_firm", loader: "db:load:cprs:pg" },
  { table: "cprs_licence", loader: "db:load:cprs:pg" },
  { table: "nzok_activities", loader: "db:load:nzok-activities:pg" },
  {
    table: "nzok_activity_facility_periods",
    loader: "db:load:nzok-activities:pg",
  },
  {
    table: "nzok_activity_proc_periods",
    loader: "db:load:nzok-activities:pg",
  },
  { table: "nzok_activity_monthly", loader: "db:load:nzok-activities:pg" },
  // The state-budget corpus. Only `budget_personnel` is DELETE + COPY — the
  // shape that actually loses the map; the rest are stage-merged and keep it.
  // They carry the call anyway, for the reason the municipal-fiscal loader
  // states: a future switch to TRUNCATE must not silently give back
  // index-only scans.
  { table: "budget_fiscal_year", loader: "db:load:budget:pg" },
  { table: "budget_fiscal_year_figure", loader: "db:load:budget:pg" },
  { table: "budget_kfp_observation", loader: "db:load:budget:pg" },
  { table: "budget_kfp_snapshot_section", loader: "db:load:budget:pg" },
  { table: "budget_kfp_snapshot_line", loader: "db:load:budget:pg" },
  { table: "budget_personnel", loader: "db:load:budget:pg" },
  // TRUNCATE + INSERT inside the rebuild's own transaction (157), which is the
  // shape that loses the map for good — unlike the stage-merged rows above, this
  // one genuinely needs the call rather than carrying it defensively.
  {
    table: "budget_admin_procurement",
    loader:
      "db:load:budget:pg (also db:load:pg + db:load:tr:pg — all three rebuild it)",
  },
  // The municipal corpus — all four stage-merged, carrying the call for the
  // same reason as the state ones above.
  { table: "budget_muni_transfer", loader: "db:load:budget-muni:pg" },
  { table: "budget_muni_ipop_project", loader: "db:load:budget-muni:pg" },
  { table: "budget_muni_capital_project", loader: "db:load:budget-muni:pg" },
  { table: "budget_muni_execution", loader: "db:load:budget-muni:pg" },
  // Stage-merged, and the map still went short — see the block comment at the
  // vacuum call in load_interreg_pg.ts. Measured 2026-08-15: interreg_partners at
  // 130/474 pages with both vacuum timestamps NULL, which failed funds_fit's live
  // buffer ceiling (6,251 against 6,000) on a reload where the corpus SHRANK.
  { table: "interreg_operations", loader: "db:load:interreg:pg" },
  { table: "interreg_partners", loader: "db:load:interreg:pg" },
  { table: "interreg_programmes", loader: "db:load:interreg:pg" },
  // Both TRUNCATE + COPY in one transaction — the canonical shape. They were
  // already vacuumed correctly and already carried the explanation at their call
  // site; they are here because deriving LOADER_FILES is what first let this file
  // SEE those call sites, and an unlisted vacuum is one nothing verifies took.
  { table: "budget_peer_band", loader: "db:load:budget-hub:pg" },
  { table: "tr_name_fold_people", loader: "db:load:tr-name-fold-people:pg" },
  // Upsert-only merge over the feed archive + CR captures (205). Rows are rewritten
  // only when a source adds a value, but the first backfill and every enrichment pass
  // leave dead tuples the 20% threshold never reaches on a multi-million-row table.
  { table: "tr_announced_act", loader: "db:load:tr-announced-acts:pg" },
  {
    table: "tr_announced_act_feed_file",
    loader: "db:load:tr-announced-acts:pg",
  },
  // Stage-merged, like the Interreg three. The loader ran a bare ANALYZE here for
  // its stats, which stamps last_analyze and leaves the map untouched — so
  // graph_company_node sat at 20/1174 pages (1.7%) while looking freshly maintained,
  // and its two siblings were healthy only because autovacuum had reached them.
  { table: "graph_edge", loader: "db:load:graph:pg" },
  // Stage-merged since 2026-10-16 (was TRUNCATE + INSERT in one transaction).
  {
    table: "transport_project_link",
    loader: "db:load:transport-project-map:pg",
  },
  { table: "graph_company_node", loader: "db:load:graph:pg" },
  { table: "graph_person_node", loader: "db:load:graph:pg" },
  { table: "graph_payloads", loader: "db:load:graph:pg" },
  // Upsert-only — a council resolution is a permanent public record, so this
  // loader never truncates. Listed for the same reason as the Interreg and
  // graph entries above: the merge still leaves dead tuples that neither
  // autovacuum threshold reaches, and a future switch to TRUNCATE must not
  // silently give back the index-only scans the serving functions plan on.
  { table: "council_muni", loader: "db:load:council:pg" },
  { table: "council_muni_code", loader: "db:load:council:pg" },
  { table: "council_resolution", loader: "db:load:council:pg" },
  { table: "council_vote", loader: "db:load:council:pg" },
  // The comdos.bg ДС corpus — upsert-only, every row rewritten (last_seen_at), so
  // compacted after each load for the council reason above.
  { table: "ds_decision", loader: "db:load:ds:pg" },
  { table: "ds_announcement", loader: "db:load:ds:pg" },
  // The ИВСС magistrate family — TRUNCATE … CASCADE + three COPYs in one transaction,
  // the canonical map-losing shape. The loader had no vacuum call at all until
  // 2026-08-24, and because this gate is one-directional (it reads call sites and
  // checks they are listed here) it could never have caught that: no call, no name,
  // nothing to check. Measured before the fix, `magistrate_company` sat at 0%
  // all-visible while its two siblings were healthy purely because autovacuum had
  // happened to reach them. `magistrate_filing` is the one that costs something —
  // 37k rows read on every /person page that renders a magistrate.
  { table: "magistrate", loader: "db:load:magistrates:pg" },
  { table: "magistrate_company", loader: "db:load:magistrates:pg" },
  { table: "magistrate_filing", loader: "db:load:magistrates:pg" },
  // The per-filing property rows, TRUNCATE + COPY in one transaction like their siblings.
  // Loaded by a DIFFERENT script (load_magistrate_filing_assets_pg.ts), whose input is a
  // gitignored operator crawl — so on most machines this table is empty and the per-table
  // assertion skips, while the call-site scan still holds.
  {
    table: "magistrate_filing_asset",
    loader: "load_magistrate_filing_assets_pg.ts",
  },
  // The ИВСС money tables (202), same loader, same TRUNCATE + COPY transaction.
  {
    table: "magistrate_filing_money",
    loader: "load_magistrate_filing_assets_pg.ts",
  },
  {
    table: "magistrate_filing_money_read",
    loader: "load_magistrate_filing_assets_pg.ts",
  },
  // The ДФЗ family — THREE different reload shapes, listed together because one
  // loader owns them all. `agri_subsidies` is DELETE + INSERT in one transaction
  // (the canonical map-losing shape); `agri_payloads` is stage-merged, so it
  // carries the call for the same defensive reason as the Interreg and budget
  // entries; `agri_beneficiary` and `agri_beneficiary_year` are MATVIEWS, whose
  // non-concurrent REFRESH rewrites the heap wholesale and leaves the map empty
  // the same way. The family vacuumed NOTHING until 2026-08-17,
  // which no direction of this file could see: the call site is
  // `scripts/agri/ingest.ts`, and `load_agri_pg.ts` is a wrapper that delegates
  // to it, so the derived LOADER_FILES glob below never read it. That is the
  // "loader that vacuums nothing stays invisible" hole named in the comment on
  // LOADER_FILES, hit through a second door: not an absent call, but a call in
  // a file the glob does not reach. DELEGATE_FILES closes that door.
  { table: "agri_subsidies", loader: "db:load:agri:pg" },
  { table: "agri_payloads", loader: "db:load:agri:pg" },
  { table: "agri_beneficiary", loader: "db:load:agri:pg" },
  { table: "agri_beneficiary_year", loader: "db:load:agri:pg" },
  { table: "agri_scheme_year", loader: "db:load:agri:pg" },
  // The hub stat cache (162). Vacuumed CONDITIONALLY — the loader skips applying 162
  // when `contracts` or `fund_projects` is absent, so the relation may legitimately
  // not exist — but once it does, its non-concurrent REFRESH loses the map like any
  // other matview here.
  { table: "agri_hub_stats_cache", loader: "db:load:agri:pg" },
  // 163, refreshed beside it by db:load:agri-hub-stats:pg — same person_role gate.
  { table: "agri_political_link", loader: "db:load:agri-hub-stats:pg" },
  { table: "agri_cross_programme", loader: "db:load:agri-hub-stats:pg" },
];

// Every loader, DERIVED rather than hand-listed, so the static check below reads
// all of their call sites. It used to be an allowlist of eight filenames, which
// made a loader invisible to the check until somebody added it — a hole in the
// check itself, not in the loader. It bit twice: `load_municipal_fiscal_pg.ts`
// had a RELOADED entry and no entry here, so nothing was reading its call site;
// and `load_interreg_pg.ts` vacuumed nothing at all while being absent from both
// lists, so there was no direction from which this file could see it.
//
// Deriving it closes only ONE of the two directions, and the remaining gap is
// worth stating plainly: this still checks "every table a loader vacuums is
// listed", so a loader that vacuums NOTHING contributes no names and stays
// invisible. Asserting the converse needs an independent source of "this table
// is bulk-reloaded" — a whole-database sweep for short maps reports 22 tables
// today, most of them a few pages where no index-only scan is worth planning,
// so it is not yet a gate that could be green.
const LOADER_FILES = readdirSync(path.join(REPO, "db"))
  .filter((f) => /^load_.*\.ts$/.test(f) && !f.endsWith(".test.ts"))
  .sort()
  .map((f) => path.join("db", f));

// The second door into the same blind spot: a `load_*.ts` that DELEGATES its body
// to a module outside `scripts/db/` contributes no call sites to the scan, so its
// tables look like a loader that vacuums nothing — indistinguishable from a real
// omission. `load_agri_pg.ts` is 45 lines that check for the `raw_data/agri/`
// cache and call `runAgriIngest({ offline: true })`; everything worth reading is
// in `scripts/agri/ingest.ts`.
//
// DERIVED, not hand-listed, for exactly the reason LOADER_FILES is: a literal list
// here would be the same allowlist shape one level down, invisible to the next
// delegating loader until somebody remembered to extend it — and "somebody
// remembered" is the mechanism that failed twice already. Following each loader's
// ESCAPING relative imports finds them with no human in the loop (it is what would
// have found scripts/agri/ingest.ts).
//
// ⚠️ THE SCAN BELOW READS STRING LITERALS ONLY. A call like
// `vacuumAfterReload(table)` with a variable — scripts/db/lib/shipTable.ts does
// exactly that — contributes nothing even from a file this list reaches. That is
// why `company_founded` appears in CLAUDE.md's repair command and has no RELOADED
// entry, and it is a real remaining hole rather than an oversight.
const DELEGATE_FILES = [
  ...new Set(
    LOADER_FILES.flatMap((f) => {
      const src = readFileSync(path.join(REPO, f), "utf8");
      return [...src.matchAll(/from "(\.\.\/[^"]+)"/g)]
        .map((m) => path.normalize(path.join("db", m[1])))
        .filter((p) => !p.startsWith("db/") && !p.startsWith(".."))
        .map((p) => (p.endsWith(".ts") ? p : `${p}.ts`));
    }),
  ),
].filter((p) => existsSync(path.join(REPO, p)));

const SCANNED_FILES = [...LOADER_FILES, ...DELEGATE_FILES];

const haveDb = await dbReachable();
const skip = haveDb ? false : "Postgres unreachable";
reportSkip(import.meta.url, skip);

afterAll(async () => {
  if (haveDb) await end();
});

// Runs WITHOUT a database — a divergence between the loaders and this list is a
// source-level fact, and the list is what CLAUDE.md's runbook and table count point at.
test("every table a loader vacuums is listed here", () => {
  const declared = new Set(RELOADED.map((r) => r.table));
  const called = new Set<string>();
  for (const f of SCANNED_FILES) {
    const src = readFileSync(path.join(REPO, f), "utf8");
    // `vacuumAfterReload("a", "b")`, including the multi-line prettier form.
    // BOTH helpers, and the alternation is load-bearing rather than tidy:
    // compactAfterReload (lib/pg.ts) is a VACUUM FULL + the plain VACUUM it
    // delegates, so its tables need this coverage for exactly the same reason —
    // more so, since a FULL is what EMPTIES a visibility map in the first place.
    // Matching only the older name silently narrowed this scan the day
    // db:load:council:pg switched, and the per-table assertions kept passing off
    // the hand-written RELOADED list, so nothing went red.
    for (const m of src.matchAll(
      /(?:vacuumAfterReload|compactAfterReload)\(([^)]*)\)/g,
    ))
      for (const q of m[1].matchAll(/"([a-z_][a-z0-9_]*)"/g)) called.add(q[1]);
  }
  assert.ok(
    called.size > 0,
    "found no vacuumAfterReload/compactAfterReload call sites to check",
  );
  const missing = [...called].filter((t) => !declared.has(t)).sort();
  assert.deepEqual(
    missing,
    [],
    `these tables are vacuumed by a loader but not listed in RELOADED, so nothing ` +
      `verifies the vacuum actually took: ${missing.join(", ")}. Add them here (and to ` +
      `the repair command in CLAUDE.md).`,
  );
});

for (const { table, loader, rebuiltByTests } of RELOADED) {
  test.skipIf(skip || rebuiltByTests)(
    `${table} keeps its visibility map`,
    async () => {
      // Namespace- and relkind-qualified: `relname` alone is unique only per schema.
      const [vm] = await allRows<{ relpages: number; relallvisible: number }>(
        `SELECT c.relpages, c.relallvisible
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = ANY(current_schemas(false))
          AND c.relkind IN ('r', 'm') AND c.relname = $1`,
        [table],
      );
      // Not loaded on this checkout — a gitignored-input loader that skipped, or a
      // partial refresh. Absent is that loader's problem, not this file's.
      if (!vm || vm.relpages === 0) return;
      assert.ok(
        !visibilityMapShort(vm.relpages, vm.relallvisible),
        `${table} has visibility-map coverage on ${vm.relallvisible} of ${vm.relpages} pages, ` +
          `so no index-only scan can be planned against it. ${loader} rebuilds it with ` +
          `TRUNCATE + insert inside one transaction and must call vacuumAfterReload ` +
          `(scripts/db/lib/pg.ts) after its COMMIT. To repair an already-loaded database: ` +
          `\`${vacuumRepairSql(table)}\``,
      );
    },
  );
}

/** The parliament window the /procurement/tenders browser defaults to, read from the
 *  table that DEFINES it (`procurement_scopes`, maintained by db:load:procurement-scopes:pg)
 *  rather than pinned. A hardcoded date keeps passing after the next election — a narrower
 *  window is still index-only — it just stops testing the scope its comment claims, which is
 *  the same silent drift CLAUDE.md already warns about for the January year rollover.
 *  The current parliament is the open-ended `ns:` row. Null when the scopes loader has not
 *  run, in which case the caller falls back rather than inventing a date. */
const defaultScopeStart = async (): Promise<string | null> => {
  const [row] = await allRows<{ date_from: string }>(
    `SELECT date_from FROM procurement_scopes
      WHERE scope_key LIKE 'ns:%' AND date_to IS NULL AND date_from IS NOT NULL
      ORDER BY date_from DESC LIMIT 1`,
  ).catch(() => []);
  return row?.date_from ?? null;
};

// The one member of that list whose empty map was COSTING something, asserted as
// the property rather than as a page count.
//
// Migration 113 exists to make the /procurement/tenders browser's count+sum and
// its two facet GROUP BYs Index-Only Scans over idx_tenders_order — it grew that
// index an INCLUDE payload for exactly these columns, and functions/db_table.js
// routes the aggregate at the base `tenders` table rather than the tenders_list
// view (whose LEFT JOINs block index-only scans) as the other half of the same
// fix. 113's measured target was 4,357 buffers → 75.
//
// With relallvisible = 0 that plan survives in NAME only. Measured 2026-08-11 on
// the default (this-parliament) scope: 5,047 buffers and `Heap Fetches: 6088`,
// restored to 87 and `Heap Fetches: 0`. Neither 113 nor the corpus had changed.
// A buffer ceiling alone would not say why, so assert Heap Fetches directly.
test.skipIf(skip)(
  "the tenders browser aggregate is index-only in fact, not just in name",
  async () => {
    const [t] = await allRows<{ n: number }>(
      "SELECT count(*)::int AS n FROM tenders",
    );
    if (!t || t.n === 0) return; // tenders not loaded on this checkout
    const from = await defaultScopeStart();
    if (!from) return; // procurement_scopes not loaded — no default window to test

    const plan = await allRows<{ "QUERY PLAN": string }>(
      `EXPLAIN (ANALYZE, BUFFERS)
       SELECT count(*) AS n, sum(estimated_value_eur) AS s
       FROM tenders WHERE publication_date >= $1`,
      [from],
    );
    const text = plan.map((r) => r["QUERY PLAN"]).join("\n");

    const fetches = /Heap Fetches: (\d+)/.exec(text);
    if (!fetches) {
      // Read the map BEFORE blaming 113. An empty map is itself a leading cause of
      // this plan disappearing entirely — the planner costs an index-only scan from
      // the relallvisible/relpages fraction, so at 0 the estimate collapses toward a
      // plain index scan and can lose to a Seq Scan outright. That is exactly what
      // happened to fund_projects in fdbdca7869. Sending the reader to an untouched
      // migration and an untouched route file first would reproduce the very
      // misdiagnosis this file exists to prevent.
      const [vm] = await allRows<{ relpages: number; relallvisible: number }>(
        `SELECT relpages, relallvisible FROM pg_class WHERE relname = 'tenders'`,
      );
      const why =
        vm && visibilityMapShort(vm.relpages, vm.relallvisible)
          ? `tenders' visibility map covers only ${vm.relallvisible}/${vm.relpages} pages, ` +
            `which on its own can cost the planner the index-only scan — fix that first: ` +
            `\`${vacuumRepairSql("tenders")}\``
          : `tenders' visibility map is intact, so this is migration 113's ` +
            `idx_tenders_order INCLUDE payload or db_table.js's aggBase routing`;
      assert.fail(
        `the tenders count+sum is no longer an Index Only Scan at all — ${why}:\n${text}`,
      );
    }

    // Not `=== 0`, though the distinction it drew is real ("0 or the row count, with
    // nothing in between"). tenders measures 42,071/42,072 — one trailing page short,
    // exactly the effect visibilityMapShort tolerates — and this window selects the
    // NEWEST rows, which after a COPY reload sit at the end of the heap, i.e. on that
    // page. So the honest bound is "nowhere near the row count": 50 is two orders of
    // magnitude under the 6,088 regression value and cannot be reached by an empty map.
    assert.ok(
      Number(fetches[1]) < 50,
      `the tenders count+sum reports Heap Fetches: ${fetches[1]} — the plan is named an ` +
        `Index Only Scan but reads its tuples from the heap, which is what an empty ` +
        `visibility map does to it. db:load:tenders:pg must VACUUM after its reload; to ` +
        `repair now run \`${vacuumRepairSql("tenders")}\`\n${text}`,
    );
  },
);
