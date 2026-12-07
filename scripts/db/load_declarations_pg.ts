// Load the parsed asset declarations into Postgres (migration 089).
//
// Reads the SAME per-person JSON trees the app already ships — it does NOT
// re-parse or re-fetch — and COPY-loads them into declaration + its four child
// tables, so declared wealth becomes queryable against contracts / funds / agri /
// company / tr_person_roles / magistrate / elections on person_id. This is a
// SERVING loader: PG is the query engine, the JSON tree stays the ingest artifact
// (reference_funds_pg_only / feedback_no_json_from_pg) — nothing writes JSON back.
//
// LOAD ORDER (audit G13). declaration.person_id references person, but the resolver
// reads official_roster which the declaration ingest feeds, so person need not exist
// when declarations first load. So this runs in two phases:
//   phase 1 (default)   — TRUNCATE + COPY every filing with person_id LEFT NULL,
//                         keyed on (tier, subject_ref);
//   phase 2 (--resolve) — UPDATE declaration.person_id by joining person_role on
//                         subject_ref = ref (NOT tier = source — see below).
// db:refresh runs: load_declarations_pg (phase 1) → db:resolve:persons →
// load_declarations_pg --resolve → (090) REFRESH person_wealth_year. A first cold
// bootstrap has no person table for phase 2 to join, which is exactly why phase 1
// does not need one.
//
// The phase-2 join keys on subject_ref = person_role.ref, because `tier` is a coarse
// four-value label that is NOT a person_role.source: an exec declaration is
// tier='exec' but source 'official_exec' — and some exec categories fan out to
// president / mep / diplomat / regulator (src/lib/officialSources.ts). ref is unique
// across the corpus, so scoping by the tier→source SET and matching ref is exact.
//
// Run:
//   pnpm run db:load:declarations:pg            # phase 1 (load)
//   pnpm run db:load:declarations:pg --resolve   # phase 2 (fill person_id)
//   …:cloud variants point DATABASE_URL at the Cloud SQL proxy.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  exec,
  allRows,
  withClient,
  withTx,
  end,
  DATABASE_URL,
  redactUrl,
  vacuumAfterReload,
} from "./lib/pg";
import {
  collateralDrops,
  relationSnapshot,
  reportCollateralDrops,
} from "./lib/collateral_drop";
import { copyRows } from "./lib/copy";
import { isSuppressedFiling } from "../lib/person_suppression";
import { recordIngestBatch } from "./lib/ingest_changelog";
import {
  registerFolderYear,
  REGISTER_BASE as REGISTER_BASE_URL,
} from "../lib/cacbg_register";
import type { MpDeclaration } from "../../src/data/dataTypes";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const SCHEMA = path.join(ROOT, "scripts/db/schema/pg/089_declarations.sql");
// The wealth matview + serving fns (T2.3). Applied in phase 2 so its CREATE runs
// after person_id is filled, then REFRESHed — G13 step 4.
const WEALTH_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/090_person_wealth.sql",
);
// The accountability gate (T3.0) — the senior cohort the accumulation-gap metric
// may be computed for. A person_role join, so it also belongs after the resolve.
const GATE_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/091_accountability_gate.sql",
);
// The accumulation-gap serving fn (T3.2). Reads person_wealth_year + the 091 gate, so it
// is applied after both.
const GAP_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/092_accumulation_gap.sql",
);
// The disposals / third-party-expenses feed (T3.4). Reads declaration_event + person.
const EVENTS_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/093_declaration_events.sql",
);
// Filed-vs-required (T3.5) — the obligation roster, independent of person resolution, so
// it loads in phase 1 alongside the filings.
const OBLIGATIONS_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/094_declaration_obligations.sql",
);
const OBLIGATIONS_FILE = path.join(ROOT, "data/officials/obligations.json");
// Declared stakes → public contracts (T3.8). Resolves a declared company NAME to an EIK
// through the Търговски регистър and requires the registry to independently place the
// person at that EIK, so it joins declaration_stake, person AND tr_* — every one of which
// is only complete after the resolve. Phase 2, after 090.
const STAKE_PROC_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/096_stake_procurement.sql",
);
// The company-keyed twin of 096's person function — the declared-stake block on
// /company/:eik, which is what replaced the retired /mp/company/:slug page. Applied in
// phase 2 directly after 096 because its sql body reads that file's matview; see the note
// at the call site. Kept in its own file so a body fix never costs 096's
// DROP MATERIALIZED VIEW ... CASCADE rebuild.
// Plan: docs/plans/company-page-consolidation-v1.md (Tier 1).
const COMPANY_STAKES_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/177_company_declared_stakes.sql",
);
// The general company registry browse behind /companies — the full tr_companies corpus, with
// "attached to an office-holder" (178's old official_companies population) as one filter
// column (is_official_linked). Phase 2, because its declared arm reads 096's matview and its
// registry arm reads the resolved person_role. Its other inputs (tr_companies,
// tr_company_place, company_public_money, contractor_rank) are LEFT JOINs owned by loaders
// earlier in db:refresh — but a CREATE MATERIALIZED VIEW resolves its whole query at
// creation, so an ABSENT one is a hard failure rather than a NULL column, and this is
// preflighted rather than assumed.
// This refresh keeps the company browser's official-link filter current.
const COMPANY_BROWSE_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/188_company_browse.sql",
);
/** Every relation 188's query names. A matview cannot be created against a missing one. */
const COMPANY_BROWSE_DEPS = [
  "person_role",
  "person",
  "tr_person_roles",
  "tr_companies",
  "tr_company_place",
  "company_public_money",
  "contractor_rank",
  "declaration_stake_company",
  "tr_name_fold_people",
];
/** pg_trgm backs 188's trigram search indexes; not owned by this loader. */
const COMPANY_BROWSE_FN_DEPS: string[] = [];
// Peer benchmarks (T3.9). Reads person_wealth_year (090) and person_role, so it must be
// applied after 090 and after the resolve — its matview is built by its own CREATE ... AS.
const COHORT_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/097_cohort_benchmark.sql",
);
// The new-filing feed behind the watchlist (T3.10). Joins ingest_first_seen to declaration
// on source_url, so it needs the filings loaded and resolved to people.
const NEW_FILINGS_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/098_new_filings.sql",
);
// The officials asset leaderboard served to /officials/assets + the /governance tile
// (persons-pg-retirement-v1 T0.1). Reads person_wealth_year, so like 097 it must be
// applied AFTER the REFRESH below — and it is recreated unconditionally because 090's
// DROP ... CASCADE would otherwise take it with the matview it depends on.
const OFFICIALS_RANKINGS_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/100_officials_rankings.sql",
);
// The dropped-duplicate identity evidence (migration 101) the person resolver reads to
// give every officials slug of one declarant the same register GUID. Applied in phase 1,
// because that is where the duplicates are detected and where the table is written.
const SUBJECT_ALIAS_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/101_declaration_subject_alias.sql",
);
// The per-obshtina municipal roster served to a municipality page (T0.2). Reads
// person_role + declaration, so it belongs in phase 2 after person_id is filled; it does
// NOT read person_wealth_year, so it has no ordering constraint against 090's CASCADE.
const MUNICIPAL_OFFICIALS_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/102_municipal_officials.sql",
);
// The candidateLink decoration table (T1.5) that 102 LEFT JOINs. Applied BEFORE 102 so
// its CREATE MATERIALIZED VIEW never references a missing table — empty until
// load_official_candidate_links_pg.ts fills it and REFRESHes 102 (mirrors 104's
// empty-first, loader-populated pattern). Idempotent: CREATE TABLE IF NOT EXISTS.
const OFFICIAL_CANDIDATE_LINK_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/108_official_candidate_link.sql",
);
// The MP roster tables (T0.3) and the serving surfaces built on them. The DATA is
// COPYed by load_mp_roster_pg.ts — these are applied here only so that 090's
// DROP … CASCADE, which takes mp_assets_rankings_table down with person_wealth_year,
// is always followed by a recreate on the same path. 104 is idempotent
// (CREATE TABLE IF NOT EXISTS) and never touches rows.
const MP_ROSTER_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/104_mp_roster.sql",
);
const MP_SERVING_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/105_mp_serving.sql",
);
// The /persons browser matview (persons-browser-v1 T0). Reads person_wealth_year, so it is
// the FOURTH victim of 090's `DROP … CASCADE` — same reason 097/100/105 are applied here.
// Without this line a standalone `--resolve` (a local officials refresh, or the documented
// Cloud SQL publish step) drops the table and nothing recreates it: /persons 500s on a
// missing relation, and person_browse.data.test.ts reads the absence as "Postgres down" and
// SKIPS the eleven tests that would have caught it. The standalone
// db:load:persons-browse:pg loader remains the entry point for a contracts-only refresh.
//
// 148 RIDES WITH IT, and the order is not optional: 120's matview body now selects from
// `person_company_bridge_a` (the Bridge-A definition it used to carry inline), and a matview
// body is resolved at CREATE time. Applying 120 alone against a database without the view
// raises 42P01 — AFTER 090's DROP … CASCADE has already taken person_browse_table — so the
// failure mode is the one this block exists to prevent, just moved one migration along.
// db:refresh hides it by running db:resolve:persons (which applies 148) first; a standalone
// `--resolve`, including the documented Cloud SQL publish step, does not.
const PERSON_BROWSE_SCHEMA = [
  path.join(ROOT, "scripts/db/schema/pg/148_person_company_basis.sql"),
  path.join(ROOT, "scripts/db/schema/pg/120_person_browse.sql"),
];
// The declared-crypto register served to /declarations/crypto (declared-crypto-v1 T2).
// Reads person_wealth_year — it joins through that matview precisely so it cannot become a
// fifth opinion about which filing counts — so it is the FIFTH victim of 090's
// `DROP … CASCADE` and belongs in the after-the-REFRESH group with 097/100/105/120.
// Without this line a standalone `--resolve` (a local officials refresh, or the documented
// Cloud SQL publish step) drops the matview and nothing recreates it: /declarations/crypto
// serves an empty register at a 200, since the registry engine reads it directly.
const PERSON_CRYPTO_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/159_person_crypto.sql",
);
// „Пари в чужбина" — the corpus-level held-abroad register served to /declarations/abroad.
// SIXTH victim of 090's `DROP … CASCADE`, and for exactly the same reason as 159: it joins
// person_wealth_year so it cannot become a fifth opinion about which filing counts, which
// is also what makes it a dependent. The comment above 159 says a hit in the collateral-drop
// guard "means the chain has grown a sixth nobody added a CREATE for" — this is that sixth,
// with its CREATE added rather than left for the guard to report.
const PERSON_ABROAD_SCHEMA = path.join(
  ROOT,
  "scripts/db/schema/pg/169_person_abroad.sql",
);
// recent_updates changelog (feedback_pg_changelog_required) — every PG-migrated
// dataset wires in. Applied here so a fresh bootstrap has the tables.
const INGEST_TRACKING = path.join(
  ROOT,
  "scripts/db/schema/pg/005_ingest_tracking.sql",
);

type Tier = "mp" | "exec" | "muni" | "magistrate";

// Where each tier's per-person shards live, and how to read the subject_ref (the
// value the resolver stores as person_role.ref) out of a shard's filename / rows.
const TIERS: {
  tier: Tier;
  dir: string;
  // The candidate person_role.source values this tier resolves to. Phase 2 joins
  // person_role.ref = subject_ref AND source = ANY(these). exec fans out.
  sources: string[];
  // subject_ref for a filing in this tier.
  subjectRef: (
    d: MpDeclaration & Record<string, unknown>,
    file: string,
  ) => string;
}[] = [
  {
    tier: "mp",
    dir: "data/parliament/declarations",
    sources: ["mp"],
    subjectRef: (d) => String(d.mpId),
  },
  {
    tier: "exec",
    dir: "data/officials/declarations",
    sources: [
      "official_exec",
      "public_sector",
      "president",
      "mep",
      "diplomat",
      "regulator",
    ],
    subjectRef: (d) => String(d.slug ?? ""),
  },
  {
    tier: "muni",
    dir: "data/officials/municipal/declarations",
    sources: ["official_muni"],
    subjectRef: (d) => String(d.slug ?? ""),
  },
  // The magistrate tier's declarations are not in a per-person JSON tree of this
  // shape (they live in the ИВСС register / magistrate_holdings). They are loaded
  // by the magistrate pipeline, not here; the tier value exists in the schema so a
  // future magistrate leg can COPY into the same tables. Skipped when its dir is
  // absent, which it is today.
  {
    tier: "magistrate",
    dir: "data/judiciary/declarations",
    sources: ["magistrate"],
    subjectRef: (d) => String(d.declarantName ?? ""),
  },
];

// Money / numeric fields arrive as number | null from the JSON. copyRows renders
// null → \N and numbers verbatim, so pass them straight through.
type Row = unknown[];

// filedAt is parsed upstream from a hand-keyed "dd.MM.yyyy" without range checking,
// so a day/month transposition slips through as e.g. "2025-16-04" (month 16), which
// Postgres rejects and which would abort the whole COPY. A bad filing date is not
// worth losing the filing over — null it. Returns a valid YYYY-MM-DD or null.
const safeDate = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return null;
  const [, y, mo, da] = m;
  // Round-trip through a UTC date to reject impossible calendar days (June 31,
  // a month-16 transposition): a valid date's parts survive the round-trip.
  const dt = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(da)));
  if (
    dt.getUTCFullYear() !== Number(y) ||
    dt.getUTCMonth() !== Number(mo) - 1 ||
    dt.getUTCDate() !== Number(da)
  ) {
    return null;
  }
  return raw;
};

const readShards = (
  dir: string,
): { file: string; decls: MpDeclaration[] }[] => {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  const out: { file: string; decls: MpDeclaration[] }[] = [];
  // .sort() because readdirSync order is filesystem-dependent, and the caller's
  // dedup keeps the FIRST copy of a source_url — which decides that filing's
  // subject_ref/tier and therefore its person_id join. Unsorted, the winner
  // differs between a Mac and the load container for no reason.
  for (const f of fs.readdirSync(abs).sort()) {
    if (!f.endsWith(".json")) continue;
    let decls: MpDeclaration[];
    try {
      decls = JSON.parse(fs.readFileSync(path.join(abs, f), "utf-8"));
    } catch {
      // A truncated shard would otherwise vanish a subject's whole history with
      // no trace — say so rather than let the corpus silently shrink.
      console.warn(`[declarations] skipped unparseable shard ${dir}/${f}`);
      continue;
    }
    // Removed on request (GDPR art. 17/21): never load a suppressed filing, even if a
    // stale shard still carries it. See functions/person_suppression.js.
    if (Array.isArray(decls))
      decls = decls.filter((d) => !isSuppressedFiling(d.sourceUrl));
    if (Array.isArray(decls) && decls.length) out.push({ file: f, decls });
  }
  return out;
};

const DECL_COLS = [
  "declaration_id",
  "person_id",
  "tier",
  "subject_ref",
  "declarant_name",
  "institution",
  "position_title",
  "category",
  "declaration_type",
  "declaration_year",
  "fiscal_year",
  "register_year",
  "filed_at",
  "entry_number",
  "control_hash",
  "source_url",
];
const ASSET_COLS = [
  "declaration_id",
  "seq",
  // Which form table the row came from — the only thing separating a holding from
  // something the declarant merely uses. NULL on a shard written before the parser
  // recorded it; is_declared_holding() (089) reads that as a holding. See
  // docs/plans/declaration-foreign-assets-v1.md.
  "table_num",
  "category",
  "description",
  "detail",
  "location",
  "municipality",
  "ekatte",
  "area_sqm",
  "built_area_sqm",
  "acquired_year",
  "share",
  "currency",
  "amount",
  "value_eur",
  // HOW value_eur was arrived at — and specifically whether the euro figure is the
  // declarant's or ours (an ECB rate applied where they left the equivalent blank).
  // NULL on a shard written before the parser recorded it. See 089's column comment.
  "value_basis",
  "holder_name",
  "is_spouse",
  "legal_basis",
  "funds_origin",
  // WHERE the money sits, from the „В страната" / „В чужбина" pair — present ONLY on
  // table 5 and table 8, so NULL here means "this row's table has no such question" and
  // never "domestic". 'unknown' is a real value and is not the same as NULL. See 089's
  // column comment and scripts/declarations/held_abroad.ts.
  "held_scope",
  "held_country",
  "held_raw_in_country",
  "held_raw_abroad",
];
const INCOME_COLS = [
  "declaration_id",
  "seq",
  "parent",
  "category",
  "eur_declarant",
  "eur_spouse",
];
const STAKE_COLS = [
  "declaration_id",
  "seq",
  "table_num",
  // WHAT the row is (share / role / sole_trader) and the register's label for it.
  // table_num says WHEN — held or not held — so without these a declared
  // DIRECTORSHIP is indistinguishable from a shareholding in the serving
  // database, and 096 publishes it under an ownership heading.
  "stake_kind",
  "item_type",
  "company_name",
  "uic",
  "holder_name",
  "transferee_name",
  "share_size",
  "value_eur",
  "registered_office",
  // ⚠️ "company_slug" IS DELIBERATELY ABSENT (2026-08-20), so the column goes NULL on the
  // next reload. It held a slug of the declared name, stamped into the shards by a phase
  // that read companies-index.json; that file, the phase and MpOwnershipStake.companySlug
  // are all deleted (docs/plans/company-page-consolidation-v1.md Tier 5.2). 089 keeps the
  // column only because dropping it would force a person_wealth_year CASCADE; its header
  // says what to do at the next 090 apply. Do not re-add it here.
];
const EVENT_COLS = [
  "declaration_id",
  "seq",
  "kind",
  "description",
  "detail",
  "location",
  "municipality",
  "area_sqm",
  "built_area_sqm",
  "currency",
  "value_eur",
  "legal_basis",
];

const OBLIGATION_COLS = [
  "folder",
  "register_year",
  "declarant_name",
  "institution",
  "position_title",
  "category_raw",
  "sent_flag",
  "xml_file",
];

/** The obligation roster (T3.5) — who OWED a declaration, filed or not. Written by
 *  scripts/officials/obligations.ts from the register's list.xml; absent on a checkout
 *  that has not run it, in which case the table is simply left empty. */
const loadObligations = async (): Promise<number> => {
  await exec(fs.readFileSync(OBLIGATIONS_SCHEMA, "utf-8"));
  if (!fs.existsSync(OBLIGATIONS_FILE)) {
    console.warn(
      "[declarations] no data/officials/obligations.json — filed-vs-required is empty; run scripts/officials/obligations.ts",
    );
    return 0;
  }
  const rows = JSON.parse(fs.readFileSync(OBLIGATIONS_FILE, "utf-8")) as {
    folder: string;
    declarantName: string;
    institution: string | null;
    positionTitle: string | null;
    categoryRaw: string | null;
    sentFlag: boolean;
    xmlFile: string | null;
  }[];
  await withTx(async (c) => {
    await c.query("TRUNCATE declaration_obligation RESTART IDENTITY");
    await copyRows(
      c,
      "declaration_obligation",
      OBLIGATION_COLS,
      rows.map((r) => [
        r.folder,
        // "2021_nc" → 2021, via the shared guarded parser rather than a bare regex whose
        // miss would silently bucket a whole folder under year 0.
        registerFolderYear(`${REGISTER_BASE_URL}/${r.folder}/x.xml`, {
          allowSuffixed: true,
        }),
        r.declarantName,
        r.institution,
        r.positionTitle,
        r.categoryRaw,
        r.sentFlag,
        r.xmlFile,
      ]),
    );
  });
  return rows.length;
};

const load = async () => {
  await exec(fs.readFileSync(SCHEMA, "utf-8"));
  await exec(fs.readFileSync(SUBJECT_ALIAS_SCHEMA, "utf-8"));
  await exec(fs.readFileSync(INGEST_TRACKING, "utf-8"));

  const declRows: Row[] = [];
  const assetRows: Row[] = [];
  const incomeRows: Row[] = [];
  const stakeRows: Row[] = [];
  const eventRows: Row[] = [];

  const aliasRows: Row[] = [];
  // (subject_ref, source_url) is the PK of declaration_subject_alias, and copyRows does not
  // dedup. The register does list one filing three times, so the SAME (ref, url) pair can
  // reach here twice — which would raise a unique violation INSIDE the load transaction and
  // abort all 47,983 filings. 0 collisions in today's corpus; this keeps it that way.
  const seenAlias = new Set<string>();

  let declId = 0;
  const seenUrls = new Set<string>();
  let dupUrls = 0;

  for (const spec of TIERS) {
    for (const { file, decls } of readShards(spec.dir)) {
      for (const d of decls as (MpDeclaration & Record<string, unknown>)[]) {
        // source_url is UNIQUE. One filing is written under two slugs for an
        // official who holds two posts, so the same URL reaches this loader
        // twice — keep the first, drop the rest, exactly as the coverage report
        // counts distinct URLs. "First" is deterministic: TIERS order
        // (mp → exec → muni → magistrate), then sorted filename within a tier.
        if (seenUrls.has(d.sourceUrl)) {
          dupUrls++;
          // Keep the dropped pair as IDENTITY evidence (migration 101). It is not a
          // declaration and must never be counted or served — but it is the only record
          // that this subject_ref and the one that won name the same human, and
          // resolve_persons.registerIdByRef() needs it to give both officials slugs the
          // same Сметна палата GUID. Without this the two slugs become two person rows,
          // and the one holding the role shows no wealth.
          const aref = spec.subjectRef(d, file);
          const akey = `${aref}\u0000${d.sourceUrl}`;
          if (!seenAlias.has(akey)) {
            seenAlias.add(akey);
            aliasRows.push([
              aref,
              d.sourceUrl,
              spec.tier,
              d.declarantName ?? null,
              d.institution ?? null,
              d.positionTitle ?? null,
              d.declarationYear ?? null,
            ]);
          }
          continue;
        }
        seenUrls.add(d.sourceUrl);

        const id = ++declId;
        // register_year is NOT NULL, and a single unparseable sourceUrl returning
        // null would abort the whole COPY. Fall back to declarationYear (always
        // present) rather than lose the batch — same "don't drop the filing over a
        // bad field" call safeDate makes for filed_at.
        const registerYear =
          registerFolderYear(d.sourceUrl, { allowSuffixed: true }) ??
          d.declarationYear;
        declRows.push([
          id,
          null, // person_id — phase 2 fills it
          spec.tier,
          spec.subjectRef(d, file),
          d.declarantName,
          d.institution ?? null,
          (d as { positionTitle?: string }).positionTitle ?? null,
          (d as { category?: string }).category ?? null,
          d.declarationType ?? null,
          d.declarationYear,
          d.fiscalYear ?? null,
          registerYear,
          safeDate(d.filedAt),
          d.entryNumber ?? null,
          d.controlHash ?? null,
          d.sourceUrl,
        ]);

        (d.assets ?? []).forEach((a, seq) => {
          assetRows.push([
            id,
            seq,
            a.tableNum ?? null,
            a.category,
            a.description ?? null,
            a.detail ?? null,
            a.location ?? null,
            a.municipality ?? null,
            (a as { ekatte?: string }).ekatte ?? null,
            a.areaSqm ?? null,
            a.builtAreaSqm ?? null,
            a.acquiredYear ?? null,
            a.share ?? null,
            a.currency ?? null,
            a.amount ?? null,
            a.valueEur ?? null,
            a.valueBasis ?? null,
            a.holderName ?? null,
            a.isSpouse ?? false,
            a.legalBasis ?? null,
            a.fundsOrigin ?? null,
            a.heldScope ?? null,
            a.heldCountry ?? null,
            a.heldRawInCountry ?? null,
            a.heldRawAbroad ?? null,
          ]);
        });

        (d.income ?? []).forEach((r, seq) => {
          incomeRows.push([
            id,
            seq,
            r.parent ?? null,
            r.category ?? null,
            r.amountEurDeclarant ?? null,
            r.amountEurSpouse ?? null,
          ]);
        });

        (d.ownershipStakes ?? []).forEach((s, seq) => {
          stakeRows.push([
            id,
            seq,
            s.table,
            // Missing only on a shard written before the интереси forms were
            // parsed; every one of those is an asset-form shareholding.
            (s as { stakeKind?: string }).stakeKind ?? "share",
            s.itemType ?? null,
            s.companyName ?? null,
            (s as { uic?: string }).uic ?? null,
            s.holderName ?? null,
            (s as { transfereeName?: string }).transfereeName ?? null,
            s.shareSize ?? null,
            s.valueEur ?? null,
            s.registeredOffice ?? null,
          ]);
        });

        (d.events ?? []).forEach((e, seq) => {
          eventRows.push([
            id,
            seq,
            e.kind,
            e.description ?? null,
            e.detail ?? null,
            e.location ?? null,
            e.municipality ?? null,
            e.areaSqm ?? null,
            e.builtAreaSqm ?? null,
            e.currency ?? null,
            e.valueEur ?? null,
            e.legalBasis ?? null,
          ]);
        });
      }
    }
  }

  // One transaction: the TRUNCATE, the five COPYs and the changelog batch commit
  // together or not at all — a mid-load failure must not leave the corpus half
  // replaced or the changelog claiming a batch that never landed.
  await withTx(async (c) => {
    // ⚠️ CARRY filed_institution / filed_position ACROSS THE TRUNCATE.
    //
    // Those two columns hold the declarant's OWN job and employer, read from each
    // filing's <Personal><Work> / <Position>. They are NOT in the shards — the shard
    // writers never persisted them — so they live only in Postgres, and the local corpus
    // was filled by a ~5-hour, 54,071-fetch crawl of a rate-limited public register
    // (scripts/declarations/backfill_filed_position.ts). Without this snapshot the
    // TRUNCATE below silently returns all 61,740 of them to NULL, and nothing here would
    // report it: the load succeeds, every row count reconciles, and the damage surfaces
    // only as declared_label() quietly falling back to the register's LISTING label —
    // which is a GROUP bucket („Служебен министър-председател и министър" covers two
    // people and describes neither), i.e. a false claim about a named individual.
    //
    // Recovering it costs another 5-hour crawl, or a ship_filed_position.ts run from a
    // database that still has them. CLAUDE.md tells operators to run this loader against
    // Cloud SQL after a roster re-slug, so before this the documented procedure destroyed
    // the values on the SERVING database. Keyed on source_url for the same reason
    // ship_filed_position.ts is: declaration_id is a bigserial and therefore a property
    // of how a database was loaded, not of the filing.
    const carried = await c.query<{
      source_url: string;
      filed_institution: string | null;
      filed_position: string | null;
    }>(
      `SELECT source_url, filed_institution, filed_position
         FROM declaration
        WHERE filed_institution IS NOT NULL OR filed_position IS NOT NULL`,
    );

    // Child tables cascade off declaration, so truncating it clears them; name
    // them all so the RESTART IDENTITY resets every serial.
    await c.query(
      `TRUNCATE declaration, declaration_asset, declaration_income,
                declaration_stake, declaration_event RESTART IDENTITY CASCADE`,
    );
    await copyRows(c, "declaration", DECL_COLS, declRows);
    if (carried.rowCount) {
      await c.query(
        "CREATE TEMP TABLE _carried_job (source_url text PRIMARY KEY, filed_institution text, filed_position text) ON COMMIT DROP",
      );
      await copyRows(
        c,
        "_carried_job",
        ["source_url", "filed_institution", "filed_position"],
        carried.rows.map((r) => [
          r.source_url,
          r.filed_institution,
          r.filed_position,
        ]),
      );
      const back = await c.query(
        `UPDATE declaration d
            SET filed_institution = j.filed_institution,
                filed_position    = j.filed_position
           FROM _carried_job j
          WHERE j.source_url = d.source_url`,
      );
      // Named, not silent: a filing the register has withdrawn drops out of the shards
      // and its carried row then matches nothing, which is correct and worth seeing.
      console.log(
        `declarations: carried filed_institution/filed_position across the reload for ` +
          `${back.rowCount}/${carried.rowCount} filing(s)` +
          (back.rowCount === carried.rowCount
            ? ""
            : ` — ${carried.rowCount - (back.rowCount ?? 0)} no longer in the corpus`),
      );
    }
    await copyRows(c, "declaration_asset", ASSET_COLS, assetRows);
    await copyRows(c, "declaration_income", INCOME_COLS, incomeRows);
    await copyRows(c, "declaration_stake", STAKE_COLS, stakeRows);
    await copyRows(c, "declaration_event", EVENT_COLS, eventRows);
    // Same transaction as the corpus it describes, so the alias map can never
    // disagree with which filing actually won.
    await c.query("TRUNCATE declaration_subject_alias");
    await copyRows(
      c,
      "declaration_subject_alias",
      [
        "subject_ref",
        "source_url",
        "tier",
        "declarant_name",
        "institution",
        "position_title",
        "declaration_year",
      ],
      aliasRows,
    );
    // declaration_id was supplied explicitly; move the serial past it so a later
    // manual insert does not collide.
    await c.query(
      `SELECT setval(pg_get_serial_sequence('declaration','declaration_id'),
                     (SELECT COALESCE(max(declaration_id),1) FROM declaration))`,
    );

    // recent_updates changelog. source_url is the stable per-filing key (survives
    // the TRUNCATE+reload), so a re-run only records genuinely-new filings.
    await recordIngestBatch(c, {
      source: "cacbg_declarations",
      table: "declaration",
      keyExpr: "t.source_url",
      nameExpr: "t.declarant_name",
      detailExpr: "t.tier || ' ' || t.declaration_year",
      amountExpr: "NULL::double precision",
      rowsTotal: declRows.length,
    });
  });

  const obligations = await loadObligations();

  console.log(
    `declarations: ${declRows.length} filings ` +
      `(${dupUrls} duplicate URLs skipped, kept as ${aliasRows.length} subject aliases), ` +
      `${assetRows.length} assets, ` +
      `${incomeRows.length} income, ${stakeRows.length} stakes, ` +
      `${eventRows.length} events, ${obligations} register listings — person_id NULL, ` +
      `run --resolve after db:resolve:persons`,
  );
};

const resolve = async () => {
  // Fill person_id from person_role. One statement per tier so each can scope to
  // its own candidate source set; ref = subject_ref is the join.
  let filled = 0;
  await withClient(async (c) => {
    for (const spec of TIERS) {
      const res = await c.query(
        // The `mp` arm needs `split_part`: since mp-party-affiliation-v1 T3 an
        // MP's person_role.ref is '<mpId>:<ns>' (one row per parliament) while
        // this tier's subject_ref is still the bare mpId. Without it the direct
        // join misses every MP with roll-call coverage — and it misses them
        // ALMOST invisibly, because the candidate fallback below re-catches
        // anyone who also stood for election. Measured: exactly 1 of 47,983
        // filings stayed NULL (mp 5334, who has no candidate role), which reads
        // as ordinary residue rather than a broken join.
        //
        // Left as an OR rather than applied to every tier: the other tiers'
        // refs legitimately contain colons (a candidacy is '<election>:<slug>'),
        // so splitting them unconditionally would join on the election date.
        `UPDATE declaration d
            SET person_id = pr.person_id
           FROM person_role pr
          WHERE d.tier = $1
            AND d.person_id IS NULL
            AND (pr.ref = d.subject_ref
                 OR (pr.source = 'mp'
                     AND split_part(pr.ref, ':', 1) = d.subject_ref))
            AND pr.source = ANY($2::text[])`,
        [spec.tier, spec.sources],
      );
      filled += res.rowCount ?? 0;
    }

    // MP fallback: a person who filed as an MP but is not in the current
    // parliament gold-set has no source='mp' role — only a candidate role, whose
    // ref is "<election>:mp-<id>". Match those by the mp-<id> slug suffix so a
    // former MP's declarations still attach. Anchored on ":mp-<id>" so id 4854
    // cannot swallow 14854.
    const res = await c.query(
      `UPDATE declaration d
          SET person_id = pr.person_id
         FROM person_role pr
        WHERE d.tier = 'mp'
          AND d.person_id IS NULL
          AND pr.source = 'candidate'
          AND pr.ref LIKE '%:mp-' || d.subject_ref`,
    );
    filled += res.rowCount ?? 0;

    // LAST PASS — the mirror image of the bug migration 101 fixes. There, the ref that
    // LOST the source_url dedup had no filings and so no gold key. Here the ref that WON
    // it resolves to nobody, while a ref that lost does resolve: the filing is real, the
    // person is known, and they are joined only through the alias table. Галя Стоянова
    // Василева's 2025 filing landed under ref 4718, which no mention carries, while she
    // resolves through 5334 — so her wealth series stopped at 2023.
    //
    // Runs last and only fills rows still NULL, so it can never override a direct match.
    // Fold-gated on the declarant name for the same reason registerIdByRef is: a shared
    // source_url must not attach one person's filing to another's profile.
    const aliased = await c.query(
      // The mp arm needs `split_part` here too, for the same T3 reason as the
      // direct join above — and this is the pass that actually resolves the case
      // the comment describes, so without it Галя's series stops at 2023 again.
      // Several person_role rows can match one alias now (one per parliament),
      // but they all carry the SAME person_id, so which one wins is immaterial.
      `UPDATE declaration d
          SET person_id = pr.person_id
         FROM declaration_subject_alias a
         JOIN person_role pr
           ON (pr.ref = a.subject_ref
               OR (pr.source = 'mp'
                   AND split_part(pr.ref, ':', 1) = a.subject_ref))
        WHERE d.person_id IS NULL
          AND a.source_url = d.source_url
          AND (a.declarant_name IS NULL
               OR translit_bg_latin(a.declarant_name)
                  = translit_bg_latin(d.declarant_name))`,
    );
    filled += aliased.rowCount ?? 0;
  });
  const [{ n: total }] = await allRows<{ n: string }>(
    "SELECT count(*) n FROM declaration",
  );
  const [{ n: unresolved }] = await allRows<{ n: string }>(
    "SELECT count(*) n FROM declaration WHERE person_id IS NULL",
  );

  // ⚠️ EVERYTHING FROM HERE TO THE END OF THE APPLY CHAIN IS GUARDED.
  //
  // 090 below opens with `DROP MATERIALIZED VIEW person_wealth_year CASCADE`, which takes
  // FIVE relations owned by other migrations (097/100/105/120/159). They are recreated
  // further down IN THIS SAME RUN — and that, per this file's own header, is "the ONLY
  // thing keeping a --resolve from leaving those serving surfaces missing".
  //
  // Which makes an INTERRUPTED run the failure mode, and it is not hypothetical: on
  // 2026-08-19 a Cloud SQL resolve got through 090 and 097 and died before 100, leaving
  // /persons, /officials/assets, /mp-assets and /declarations/crypto answering 500 with
  // nothing logged. exec() sends each file as its own transaction, so the CASCADE had
  // already committed and there was nothing to roll back. The survivor set is what dated
  // it — person_cohort_wealth present, everything from 100 onward gone.
  //
  // So the check runs in a `finally`, not after the chain: a post-condition that only fires
  // on SUCCESS is blind to precisely the case that happened. On the failure path it reports
  // and then rethrows, because the original error is the more useful thing to see first.
  const relsBefore = await relationSnapshot();
  try {
    // G13 step 4: person_id is now filled, so the wealth matview + serving fns can
    // be created and refreshed. Applying 090 here (not in phase 1) keeps the CREATE
    // after the data it aggregates, and REFRESH populates it from the resolved rows.
    await exec(fs.readFileSync(WEALTH_SCHEMA, "utf-8"));
    await exec(fs.readFileSync(GATE_SCHEMA, "utf-8"));
    await exec(fs.readFileSync(GAP_SCHEMA, "utf-8"));
    await exec(fs.readFileSync(EVENTS_SCHEMA, "utf-8"));
    await exec(fs.readFileSync(STAKE_PROC_SCHEMA, "utf-8"));
    // 177 IMMEDIATELY AFTER 096, AND NEVER BEFORE IT. Its LANGUAGE sql body SELECTs
    // declaration_stake_company, and a sql body is validated at CREATE — so on a database
    // where 096 has not run this raises 42P01 and, exec() sending a file as one transaction,
    // rolls the whole thing back. The 081→082 trap. It is a lone function over 096's matview,
    // so it carries no data of its own and this is its only applier.
    await exec(fs.readFileSync(COMPANY_STAKES_SCHEMA, "utf-8"));
    // 188 — skip-and-warn rather than abort. Its inputs span five other loaders, and on a
    // fresh clone one of them can legitimately not have run yet; failing here would take the
    // whole declarations load with it and leave the corpus on its previous vintage. An absent
    // matview degrades the page to empty, which is visible; a failed load is not.
    {
      const missing = (
        await allRows<{ rel: string }>(
          `SELECT rel FROM unnest($1::text[]) AS rel
            WHERE to_regclass('public.' || rel) IS NULL
           UNION ALL
           SELECT fn FROM unnest($2::text[]) AS fn
            WHERE to_regprocedure('public.' || fn) IS NULL
           UNION ALL
           SELECT 'pg_trgm' WHERE NOT EXISTS (
             SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm')`,
          [COMPANY_BROWSE_DEPS, COMPANY_BROWSE_FN_DEPS],
        )
      ).map((r) => r.rel);
      if (missing.length) {
        console.warn(
          `[declarations] skipping 188_company_browse — missing ${missing.join(", ")}. ` +
            `Run pnpm run db:refresh (or the loader that owns the named relation).`,
        );
      } else {
        await exec(fs.readFileSync(COMPANY_BROWSE_SCHEMA, "utf-8"));
        // CREATE MATERIALIZED VIEW ... AS is a bulk write in one transaction, so every page
        // is written by a transaction that has not committed and the visibility map comes
        // out EMPTY — permanently, since the insert-threshold autovacuum that follows runs
        // mid-chain under a held-back xmin horizon, marks nothing, and never revisits.
        // /companies sorts over this, so an index-only scan is the whole point. Outside any
        // withTx: VACUUM cannot run in a transaction block.
        await vacuumAfterReload("company_browse_table");
      }
    }
    await exec("REFRESH MATERIALIZED VIEW person_wealth_year");
    // 097 reads person_wealth_year, so it is built from the REFRESHED matview, not the stale
    // pre-reload one — apply it after the refresh above, never before. Its CREATE ... AS
    // populates person_cohort_wealth, so no separate REFRESH is needed on THIS path; a run
    // that rebuilds person_role without reloading declarations does need one (see 097).
    await exec(fs.readFileSync(COHORT_SCHEMA, "utf-8"));
    await exec(fs.readFileSync(NEW_FILINGS_SCHEMA, "utf-8"));
    // Same ordering rule as 097: officials_rankings_table aggregates the REFRESHED
    // person_wealth_year, so applying it before the refresh would populate the
    // leaderboard from the pre-reload matview.
    await exec(fs.readFileSync(OFFICIALS_RANKINGS_SCHEMA, "utf-8"));
    // 108 first: 102's matview LEFT JOINs official_candidate_link, so the table must exist
    // before 102's CREATE. Empty on a fresh DB until load_official_candidate_links_pg.ts
    // populates it and REFRESHes 102.
    await exec(fs.readFileSync(OFFICIAL_CANDIDATE_LINK_SCHEMA, "utf-8"));
    await exec(fs.readFileSync(MUNICIPAL_OFFICIALS_SCHEMA, "utf-8"));
    // Same rule again for the MP leaderboard (T0.3). It is applied HERE as well as in
    // load_mp_roster_pg.ts because 090's `DROP MATERIALIZED VIEW … CASCADE` above takes
    // mp_assets_rankings_table with it on every --resolve: without this line a resolve
    // that does not also reload the roster would leave the resource missing entirely.
    // 104 runs first so a database that has never seen the roster loader still gets the
    // (empty) tables 105 selects from, rather than an aborted DDL.
    await exec(fs.readFileSync(MP_ROSTER_SCHEMA, "utf-8"));
    await exec(fs.readFileSync(MP_SERVING_SCHEMA, "utf-8"));
    // And the /persons browser — after 108 above, whose official_candidate_link it reads
    // for the non-MP photos.
    for (const f of PERSON_BROWSE_SCHEMA)
      await exec(fs.readFileSync(f, "utf-8"));
    // The declared-crypto register. Its CREATE … AS populates it, so no separate REFRESH is
    // needed on this path.
    await exec(fs.readFileSync(PERSON_CRYPTO_SCHEMA, "utf-8"));
    // Last of the six: the held-abroad register. Same shape, same reason, same no-REFRESH.
    await exec(fs.readFileSync(PERSON_ABROAD_SCHEMA, "utf-8"));
  } finally {
    // Fires on BOTH paths. On success it should find nothing — every one of 090's six
    // victims is recreated above, and a hit here means the chain has grown a seventh nobody
    // added a CREATE for. On failure it names exactly what the interrupted run destroyed
    // and the command that rebuilds it, which is the difference between a loud stop and
    // four silent 500s.
    const lost = await collateralDrops(relsBefore);
    reportCollateralDrops(lost, redactUrl(DATABASE_URL));
  }
  // Refresh planner stats on the freshly COPY'd declaration tables — a fresh load leaves
  // them stale until autoanalyze runs, and the feed / stake / cohort queries pick bad plans
  // in that window (declaration_new_filings ran at ~12s on a just-loaded prod DB). ANALYZE
  // the matviews too so their first serve is planned on real row counts.
  for (const t of [
    "declaration",
    "declaration_asset",
    "declaration_income",
    "declaration_stake",
    "declaration_event",
    "person_wealth_year",
    "person_cohort_wealth",
    "officials_rankings_table",
    "municipal_officials_table",
    "mp_assets_rankings_table",
    "mp_cars_table",
    "declaration_stake_company",
    "person_crypto_table",
    "person_abroad_table",
  ])
    await exec(`ANALYZE ${t}`);
  const [{ n: cohortRows }] = await allRows<{ n: string }>(
    "SELECT count(*) n FROM person_cohort_wealth",
  );
  console.log(
    `declarations --resolve: person_cohort_wealth built to ${cohortRows} cohort person-year rows`,
  );
  const [{ n: wealthRows }] = await allRows<{ n: string }>(
    "SELECT count(*) n FROM person_wealth_year",
  );
  // 096's matview is populated by its own CREATE ... AS on the line above, so it needs no
  // REFRESH on THIS path — but report the count, because a collapse to zero means the TR
  // tables went missing rather than that no official owns a company.
  //
  // Its other inputs (tr_companies / tr_person_roles / tr_officers) are owned by
  // load_tr_pg.ts, which REFRESHes it CONCURRENTLY after a TR ingest. Those are the two
  // events that invalidate it; nothing else writes its sources.
  const [{ n: stakeLinks }] = await allRows<{ n: string }>(
    "SELECT count(*) n FROM declaration_stake_company",
  );

  console.log(
    `declarations --resolve: filled ${filled} person_id(s); ` +
      `${unresolved}/${total} still NULL (subjects the resolver did not place); ` +
      `person_wealth_year refreshed to ${wealthRows} person-year rows; ` +
      `${stakeLinks} confirmed stake→company link(s)`,
  );
};

const main = async () => {
  const doResolve = process.argv.includes("--resolve");
  if (doResolve) await resolve();
  else await load();
  await end();
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
