-- Commerce-Registry (TR) search tables — companies + officers, folded for name
-- search. Populated from raw_data/tr/state.sqlite by load_tr_pg.ts. Officers are
-- deduped to one row per (uic, name) with the roles aggregated + an active flag.
-- Indexes are built by the loader AFTER the bulk insert (a one-shot GIN build is
-- far cheaper than incremental). Requires 000_search_fns.sql (translit_bg_latin).
-- See docs/plans/postgres-migration-v1.md (Feature 1).
--
-- ═══════════════════════════════════════════════════════════════════════════
-- A NEW COLUMN HERE IS A DEPLOY-ORDER DEPENDENCY FOR ANY ROUTE THAT SELECTS IT,
-- and it fails under a SQLSTATE the serving code does not otherwise handle.
--
-- `functions/db_routes.js` guards its schema-dependent arms on 42883/42P01 — a
-- missing FUNCTION or RELATION. A missing COLUMN is **42703**, which appears in
-- no degrade helper in that file. And these tables are ancient, so an arm reading
-- them has never needed a guard: adding a column silently gives it one.
--
-- The /api/db/company arm that selects `subject_of_activity` is #1 of a ~30-way
-- Promise.all, so before its 42703 fallback existed a database without the column
-- 500'd the WHOLE company payload — every /company/:eik AND every /awarder/:eik,
-- since CompanyDbScreen serves both. This loader is the only applier of this file,
-- and it is ~34.9 min on cloud, so a `deploy:db` landing first would have been a
-- site-wide outage with a half-hour floor on the recovery.
--
-- So: apply this file to the target BEFORE the `deploy:db` that ships a route
-- reading the new column. It does NOT need the 34.9-minute loader — `ADD COLUMN
-- … text` with no default is catalog-only in PG11+ and near-instant:
--
--   DATABASE_URL=postgres://postgres@127.0.0.1:5434/electionsbg \
--     pnpm exec tsx scripts/db/apply_functions.ts 003_tr_search.sql
--
-- ═══════════════════════════════════════════════════════════════════════════
-- THIS FILE MUST NEVER DROP ITS TABLES. Read this before adding a column.
--
-- Until 2026-08-10 each table opened with `DROP TABLE IF EXISTS … CASCADE`, and
-- load_tr_pg.ts applies this file on EVERY run. Three matviews owned by OTHER
-- migrations read these tables, so every `db:load:tr:pg` deleted them and the
-- loader still exited 0:
--
--   person_browse_table       (120_person_browse.sql)        — the ENTIRE /persons browser
--   declaration_stake_company (096_stake_procurement.sql)
--   company_officer_counts    (071_magistrate_connections.sql)
--
-- Reproduced locally: relation count 177 → 174, and the next loader in the chain
-- failed with `relation "person_browse_table" does not exist` (42P01).
--
-- It is the same structural rule 077/145 carry (a loader-applied migration may
-- not destroy an object another migration owns), but with the OPPOSITE and more
-- dangerous failure mode. A DROP without CASCADE REFUSES — 2BP01, loud, and the
-- loader aborts. CASCADE SUCCEEDS: nothing in the loader output and no row count
-- reports the loss. `db:refresh` happens to sequence db:load:persons-browse:pg
-- after db:load:tr:pg, so a full local refresh silently self-heals and hides it,
-- while a STANDALONE `db:load:tr:pg:cloud` — the documented routine TR publish —
-- drops person_browse_table on Cloud SQL with nothing there to recreate it.
--
-- CASCADE is never the way out of a dependency error here, for the same reason
-- 077's header gives: the loaders that would recreate the dependents are not on
-- the path that does the dropping.
--
-- ───────────────────────────────────────────────────────────────────────────
-- CONSEQUENCE FOR SCHEMA EDITS: every column appears TWICE, on purpose.
--
-- `CREATE TABLE IF NOT EXISTS` is a no-op on a warm database, so on its own it
-- would silently never apply a new column — trading a loud data loss for a quiet
-- schema drift, which is not a trade worth making. Each column is therefore also
-- listed in the RECONCILE block below the table definitions as a catalog-guarded
-- `ensure_column(…)` call, which is what actually reaches a warm database.
-- tr_search_shape.test.ts fails when the two lists disagree, so the duplication
-- is machine-enforced rather than remembered.
--
-- The reconcile lines carry the type and any GENERATED expression, but NOT
-- `PRIMARY KEY` / `NOT NULL`: a genuinely-new column on a 1M-row populated table
-- cannot take a NOT NULL without a default, and the ALTER would abort the whole
-- file (exec() sends a migration as one implicit transaction). Constraints are
-- for fresh databases; changing one on a warm table needs a hand-written ALTER
-- here, and so does any change to a column's TYPE or GENERATED expression —
-- IF NOT EXISTS cannot retype a warm column. 142_open_calls.sql has a worked
-- example of that reconcile shape.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS tr_companies (
  uic            text PRIMARY KEY,
  name           text NOT NULL,
  legal_form     text,
  seat           text,
  -- Предмет на дейност — free text, un-normalised by the register. NOT a substitute for
  -- `company_nkid` (140): that is the declarant's own КИД-2008 division and is what the
  -- nkidMismatch risk flag keys on. This is the prose a firm wrote when it registered.
  subject_of_activity text,
  status         text,
  funds_amount   numeric,     -- registered capital (капитал)
  funds_currency text,
  last_updated   timestamptz, -- TR registry change date (for recent_updates)
  name_fold      text GENERATED ALWAYS AS (translit_bg_latin(name)) STORED,
  -- Derived classification (needs tr_entity_class/tr_ngo_type from 000). NGO
  -- surface = entity_class IN ('ngo_assoc','ngo_found','chitalishte'); the
  -- feature filters/segments on these. ngo_type is a best-effort sub-type.
  entity_class   text GENERATED ALWAYS AS (tr_entity_class(legal_form)) STORED,
  ngo_type       text GENERATED ALWAYS AS (tr_ngo_type(name, legal_form)) STORED
);

-- ЮЛНЦ metadata (цели/средства/полза), one row per NGO. Loaded from the new
-- state.sqlite columns by load_tr_pg.ts. Kept out of tr_companies (long text)
-- to keep the search table lean.
CREATE TABLE IF NOT EXISTS ngo_details (
  uic             text PRIMARY KEY,
  public_benefit  boolean,   -- определено за общественополезна дейност
  private_benefit boolean,   -- определено за частна дейност
  objectives      text,      -- цели
  means           text       -- средства за постигане на целите
);

CREATE TABLE IF NOT EXISTS tr_officers (
  uic        text NOT NULL,
  name       text NOT NULL,
  roles      text,
  active     integer,
  changed_at timestamptz,  -- latest added_at/erased_at across this (uic,name)
  name_fold  text GENERATED ALWAYS AS (translit_bg_latin(name)) STORED
);

-- Raw per-role records (one row per company × role) so the person page can show
-- history: from-date (added_at), to-date (erased_at), current-vs-former, and the
-- ownership share. See docs/plans/postgres-migration-v1.md.
--
-- ⚠️ ONE ROW PER FILING, NOT PER PERSON, and a row is never erased just because
-- a later filing supersedes it — see the OWNERSHIP SHARE block at the foot of
-- this file before writing any query that reads these rows as "who owns this
-- company today".
CREATE TABLE IF NOT EXISTS tr_person_roles (
  uic            text NOT NULL,
  name           text NOT NULL,
  role           text,
  country        text,         -- jurisdiction of the person (foreign-control signal)
  share          numeric,      -- the FEED's own % — WRONG; see tr_owner_share below
  share_amount   numeric,      -- raw declared capital share (дял)
  share_currency text,
  added_at       timestamptz,  -- role opened
  erased_at      timestamptz,  -- role closed (NULL = current)
  position_label text,         -- registry position within the body (председател на УС / секретар / член) — populated mostly on ngo_representative rows
  name_fold      text GENERATED ALWAYS AS (translit_bg_latin(name)) STORED
);

-- ───────────────────────────────────────────────────────────────────────────
-- SHAPE RECONCILE — what actually reaches a warm database.
--
-- One line per column above, in the same order. See the header: the CREATEs are
-- no-ops once the tables exist, so without these a new column would land on a
-- fresh clone and on nothing else. Catalog-guarded (210_ddl_guards.sql): a bare
-- `ADD COLUMN IF NOT EXISTS` takes an AccessExclusiveLock on the table even when the
-- column is already there, so 34 of them locked tr_companies / tr_officers /
-- tr_person_roles on every TR load. ensure_column reads the catalog first and runs the
-- ALTER only when the column is genuinely absent. Keep the two lists in step —
-- tr_search_shape.test.ts is the gate, and it also checks that a column declared
-- GENERATED above is declared GENERATED here.
-- ───────────────────────────────────────────────────────────────────────────

SELECT ensure_column('tr_companies', 'uic',            'ALTER TABLE tr_companies ADD COLUMN uic text');
SELECT ensure_column('tr_companies', 'name',           'ALTER TABLE tr_companies ADD COLUMN name text');
SELECT ensure_column('tr_companies', 'legal_form',     'ALTER TABLE tr_companies ADD COLUMN legal_form text');
SELECT ensure_column('tr_companies', 'seat',           'ALTER TABLE tr_companies ADD COLUMN seat text');
SELECT ensure_column('tr_companies', 'subject_of_activity', 'ALTER TABLE tr_companies ADD COLUMN subject_of_activity text');
SELECT ensure_column('tr_companies', 'status',         'ALTER TABLE tr_companies ADD COLUMN status text');
SELECT ensure_column('tr_companies', 'funds_amount',   'ALTER TABLE tr_companies ADD COLUMN funds_amount numeric');
SELECT ensure_column('tr_companies', 'funds_currency', 'ALTER TABLE tr_companies ADD COLUMN funds_currency text');
SELECT ensure_column('tr_companies', 'last_updated',   'ALTER TABLE tr_companies ADD COLUMN last_updated timestamptz');
SELECT ensure_column('tr_companies', 'name_fold',      'ALTER TABLE tr_companies ADD COLUMN name_fold text GENERATED ALWAYS AS (translit_bg_latin(name)) STORED');
SELECT ensure_column('tr_companies', 'entity_class',   'ALTER TABLE tr_companies ADD COLUMN entity_class text GENERATED ALWAYS AS (tr_entity_class(legal_form)) STORED');
SELECT ensure_column('tr_companies', 'ngo_type',       'ALTER TABLE tr_companies ADD COLUMN ngo_type text GENERATED ALWAYS AS (tr_ngo_type(name, legal_form)) STORED');

SELECT ensure_column('ngo_details', 'uic',             'ALTER TABLE ngo_details ADD COLUMN uic text');
SELECT ensure_column('ngo_details', 'public_benefit',  'ALTER TABLE ngo_details ADD COLUMN public_benefit boolean');
SELECT ensure_column('ngo_details', 'private_benefit', 'ALTER TABLE ngo_details ADD COLUMN private_benefit boolean');
SELECT ensure_column('ngo_details', 'objectives',      'ALTER TABLE ngo_details ADD COLUMN objectives text');
SELECT ensure_column('ngo_details', 'means',           'ALTER TABLE ngo_details ADD COLUMN means text');

SELECT ensure_column('tr_officers', 'uic',        'ALTER TABLE tr_officers ADD COLUMN uic text');
SELECT ensure_column('tr_officers', 'name',       'ALTER TABLE tr_officers ADD COLUMN name text');
SELECT ensure_column('tr_officers', 'roles',      'ALTER TABLE tr_officers ADD COLUMN roles text');
SELECT ensure_column('tr_officers', 'active',     'ALTER TABLE tr_officers ADD COLUMN active integer');
SELECT ensure_column('tr_officers', 'changed_at', 'ALTER TABLE tr_officers ADD COLUMN changed_at timestamptz');
SELECT ensure_column('tr_officers', 'name_fold',  'ALTER TABLE tr_officers ADD COLUMN name_fold text GENERATED ALWAYS AS (translit_bg_latin(name)) STORED');

SELECT ensure_column('tr_person_roles', 'uic',            'ALTER TABLE tr_person_roles ADD COLUMN uic text');
SELECT ensure_column('tr_person_roles', 'name',           'ALTER TABLE tr_person_roles ADD COLUMN name text');
SELECT ensure_column('tr_person_roles', 'role',           'ALTER TABLE tr_person_roles ADD COLUMN role text');
SELECT ensure_column('tr_person_roles', 'country',        'ALTER TABLE tr_person_roles ADD COLUMN country text');
SELECT ensure_column('tr_person_roles', 'share',          'ALTER TABLE tr_person_roles ADD COLUMN share numeric');
SELECT ensure_column('tr_person_roles', 'share_amount',   'ALTER TABLE tr_person_roles ADD COLUMN share_amount numeric');
SELECT ensure_column('tr_person_roles', 'share_currency', 'ALTER TABLE tr_person_roles ADD COLUMN share_currency text');
SELECT ensure_column('tr_person_roles', 'added_at',       'ALTER TABLE tr_person_roles ADD COLUMN added_at timestamptz');
SELECT ensure_column('tr_person_roles', 'erased_at',      'ALTER TABLE tr_person_roles ADD COLUMN erased_at timestamptz');
SELECT ensure_column('tr_person_roles', 'position_label', 'ALTER TABLE tr_person_roles ADD COLUMN position_label text');
SELECT ensure_column('tr_person_roles', 'name_fold',      'ALTER TABLE tr_person_roles ADD COLUMN name_fold text GENERATED ALWAYS AS (translit_bg_latin(name)) STORED');

-- ───────────────────────────────────────────────────────────────────────────
-- OWNERSHIP SHARE — the ONE definition of what percentage of a company a
-- person owns. `tr_owner_share` is that definition; the stored
-- `tr_person_roles.share` is the feed's own derivation and is wrong for the
-- reason below.
--
-- SERVED BY (T2, 2026-08-20): company_officers() and person_roles() (008),
-- the company_person_roles matview (022) and mp_tr_roles() (150). Those four
-- are the complete set — nothing else may read tr_person_roles.share, and a
-- new consumer belongs on this list.
--
-- ⚠️ A consumer with no constant `uic` must correlate, not LEFT JOIN — see the
-- performance note on the view itself. person_roles() cost 200,666 buffers /
-- 1,465 ms for six rows before that was understood.
--
-- ⚠️ `erased_at IS NULL` DOES NOT MEAN "current". The TR daily feed re-lists
-- the WHOLE partner set on every capital change and never erases the prior
-- vintage — 008's company_officers() has always said so, which is why it
-- collapses the rows with a DISTINCT ON. So a denominator built from "every
-- non-erased owner row" sums a company's cap table once per filing it has
-- ever made, and each owner's share comes out divided by the number of
-- vintages. Measured 2026-08-20 on the served corpus: 10,400 companies
-- understated (their displayed shares summed to a mean of 50.4% rather than
-- 100%) and 777 overstated at a mean of 200.8%.
--
-- Since 2026-01-01 it also mixes CURRENCIES. A euro re-denomination is filed
-- as a new partner vintage, so the лв and EUR cap tables are added as bare
-- numbers: БИЛЯНА ООД (104119056) published 26% + 8% against a real
-- 75.5% + 24.5%, because 6 428.58 EUR was divided by 12 564 + 4 068 (лв,
-- 2022) + 6 428.58 + 2 081.46 (EUR, 2026) = 25 142.04. 6,953 of the
-- understated companies are that pattern, and only ~35% of the 19,989
-- companies that have converted so far are affected — this GROWS with every
-- conversion rather than being a one-off.
--
-- THE RULE: a company's current cap table is its LATEST active owner vintage
-- (max added_at among non-erased partner/sole_owner rows), and each owner's
-- share is their amount over that vintage's total, normalised to EUR.
-- Validated against the registered capital (tr_companies.funds_amount) on the
-- 11,502 multi-vintage companies that carry one — the latest vintage
-- reconciles for 10,951 (95.2%) against 413 (3.6%) for the all-active sum this
-- replaces, and 8,685 (75.5%) for "latest row per person". (Both sides of that
-- comparison accept EITHER currency basis: funds_currency is unpopulated
-- corpus-wide, so the capital may be recorded either side of the
-- re-denomination, and pinning one measures the corpus's vintage mix rather
-- than the rule — that guess is what made an earlier draft report 67.4%.)
-- Rows outside the
-- vintage keep their place on the page and get a NULL share: a stake we
-- cannot express as a fraction of the current capital renders "—" rather than
-- a number.
--
-- Two refusals, both deliberately the safe direction. ⚠️ ORDER MATTERS —
-- the sole_owner rule is evaluated FIRST and OUTRANKS the other, and 280,489
-- companies (80% of every company that gets a percentage) flow through that
-- precedence. So "every published percentage rests on a declared amount" is
-- false, four times in five; the missing-amount rule governs the MULTI-owner
-- path only.
--   • `sole_owner` is 100% by law when it is the company's ONLY current owner
--     row — with or without a declared amount. The count guard is what makes
--     that safe: 65 companies carry a sole_owner BESIDE a real partner in the
--     current vintage (a superseded ЕООД filing), and answering 100% there is
--     what produced the 200.8% totals. That count is 65 rather than thousands
--     BECAUSE of the placeholder exclusion above — counting the deleted-fact
--     marker as a partner made the guard fire on 4,299 companies whose lone
--     sole owner really was the only owner.
--   • Otherwise, ANY owner in a multi-owner current set with no share_amount
--     → NO percentage for that company. Dropping just that row would inflate
--     everyone else against a short denominator, which is this defect wearing
--     new clothes. The same refusal covers an undated row in a dated company,
--     and one person's stake RESTATED in both лв and EUR inside one vintage —
--     see the notes on the `cur` CTE for each.
--
-- Result, measured over the whole corpus 2026-08-20: 351,981 of 356,209
-- companies get a percentage, and every one sums to 100% WITHIN THE RESIDUE
-- of round(…, 4) — 348,637 land on exactly 100 and the other 3,344 inside
-- ±0.0055pp. Three equal owners are 33.3333 × 3 = 99.9999, so assert the
-- tolerance, NEVER equality.
--
-- The 4,228 that get no percentage break down cleanly, and every one is
-- attributable: 4,143 a missing share_amount (3,725 with several current
-- owners, 418 with a single partner) and 85 the restated-stake refusal below.
-- None is refused for the sole_owner ambiguity alone.
-- Gate: scripts/db/tests/tr_owner_share.data.test.ts.
-- ───────────────────────────────────────────────────────────────────────────

-- лв → EUR at the locked peg. The declared cell carries no currency at all on
-- pre-2026 filings ('' or NULL), so a blank means лв.
--
-- ⚠️ NEVER STRICT — and not for the reason it looks like. STRICT would return
-- NULL for a NULL AMOUNT, which is exactly what we want anyway; the argument
-- that matters is the CURRENCY. 132,886 active owner rows carry a real
-- share_amount with a NULL share_currency, so STRICT would NULL every one of
-- them and trip the missing-amount refusal across most of the corpus.
CREATE OR REPLACE FUNCTION tr_share_eur(amount numeric, currency text)
RETURNS numeric LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE
    WHEN amount IS NULL THEN NULL
    WHEN upper(btrim(coalesce(currency, ''))) IN ('EUR', 'EURO', 'ЕВРО', '€')
      THEN amount
    -- NULL / '' / BGN are the only other spellings the feed has ever emitted
    -- (verified across all 1,340,793 tr_person_roles rows). A NEW currency
    -- must REFUSE rather than be silently pegged: a USD amount divided by
    -- 1.95583 is a wrong percentage indistinguishable from a right one, which
    -- is the whole thing this view exists to stop. NULL here takes the
    -- company out through the missing-amount rule.
    WHEN upper(btrim(coalesce(currency, '')))
         NOT IN ('', 'BGN', 'BGL', 'ЛВ', 'ЛВ.', 'ЛЕВА', 'ЛЕВ') THEN NULL
    ELSE amount / 1.95583
  END;
$$;

-- One row per (uic, name_fold, role) in the company's current cap table, with
-- the derived percentage. Keyed to match the DISTINCT ON that 008/022 use to
-- pick which record to display, so the join can never fan a row out — but the
-- KEY IS ALL THREE COLUMNS. 55 (uic, name_fold) pairs carry both a partner
-- and a sole_owner row in the same current vintage, so a two-column join
-- fans out. The view exposes name_fold rather than name, so consumers must
-- join INSIDE their dedup CTE, where name_fold is still in scope.
--
-- ⚠️ Written so a `WHERE uic = …` reaches idx_tr_person_roles_uic. Every
-- window here partitions by uic and the CTE is referenced ONCE, which is what
-- lets the planner push the qual below both. The first draft found the vintage
-- with a self-join onto a second reference of the same CTE; that materialises
-- it, and the per-eik lookup on the corpus's largest company (204332614, 1,117
-- role rows) cost 26,208 buffers / 252 ms. As written it is 28 buffers /
-- 2.4 ms. Re-EXPLAIN that company before adding a second reference.
--
-- ⚠️ THAT PUSHDOWN NEEDS A CONSTANT `uic`, AND NOT EVERY CONSUMER HAS ONE.
-- company_officers(eik) does. person_roles(q) does NOT — it filters on
-- name_fold, so a plain LEFT JOIN leaves the planner nothing to push and it
-- builds the WHOLE view to answer for one person: measured, 200,666 buffers /
-- 1,465 ms to return six rows, against 285 / 1.9 ms. That route is walked by a
-- crawler under a 10 s statement_timeout on a db-g1-small, so such a consumer
-- must read this view through a CORRELATED scalar subquery keyed on its own
-- rows' uic (008's person_roles is the worked example). EXPLAIN any new
-- consumer; a slow one looks identical to a fast one in the result.
--
-- ⚠️ The COLUMN LIST is one-way. load_tr_pg.ts applies this file on every run
-- and CREATE OR REPLACE VIEW can only APPEND a column — never rename, drop or
-- retype one — so an edit to `share_pct` fails on every warm database in the
-- apply phase, the same 2BP01-class abort this file's header is built around.
-- The escape is a hand-written DROP+CREATE, and since T2 that DROP needs
-- CASCADE — company_person_roles (022) is a MATVIEW and so records a real
-- pg_depend edge on this view — which is the silent deletion the header
-- forbids. Append, or write the migration deliberately.
CREATE OR REPLACE VIEW tr_owner_share AS
WITH owner_rows AS (
  SELECT r.uic, r.name_fold, r.role, r.added_at,
         tr_share_eur(r.share_amount, r.share_currency) AS eur,
         upper(btrim(coalesce(r.share_currency, '')))
           IN ('EUR', 'EURO', 'ЕВРО', '€') AS is_eur,
         max(r.added_at) OVER (PARTITION BY r.uic) AS latest_at
  FROM tr_person_roles r
  WHERE r.role IN ('partner', 'sole_owner') AND r.erased_at IS NULL
    -- „Заличено обстоятелство." is the register's DELETED-FACT PLACEHOLDER, not a
    -- person: 4,356 owner rows carry it and not one has a share_amount. Counting it
    -- as an owner makes a two-owner company out of a one-owner one, which refuses
    -- 4,299 companies whose lone sole owner really is the only owner. ⚠️ owner_share.ts
    -- (the TS twin) applies the same exclusion — changing one side alone makes the two
    -- disagree about WHO the owners are, which is worse than the defect it fixes.
    AND r.name !~* '^\s*заличено обстоятелство'
),
-- One person can hold several share records in a single filing; they own the
-- sum. Aggregating here is also what keeps the view unique on its key.
--
-- `latest_at IS NULL` = the company files no dates at all, so every row is in.
-- The mirror case is the trap: max() ignores NULLs, so in a company holding
-- SOME dated and some undated active owner rows the undated ones fail
-- `added_at = latest_at` (NULL → false) and would leave the numerator AND the
-- denominator entirely — inflating the survivors against a short denominator,
-- the very thing the missing-amount rule refuses, and invisible to a
-- sums-to-100 gate because the survivors still sum to 100. They are kept and
-- counted as missing instead, which refuses the company. 0 rows are in that
-- state today; this is a guard, not a fix.
cur AS (
  SELECT uic, name_fold, role,
         sum(eur) AS eur,
         bool_or(eur IS NULL)
           OR bool_or(added_at IS NULL AND latest_at IS NOT NULL)
           -- ⚠️ THE SAME STAKE RESTATED IS NOT TWO STAKES. 161 groups hold both
           -- a лв and a EUR record for one person in ONE vintage — a holding
           -- carried across the re-denomination, not two holdings — and summing
           -- them publishes a doubled stake: exactly the лв+EUR addition this
           -- view exists to remove, one level down. Nothing in the record
           -- distinguishes "restated" from "two stakes", so the company is
           -- refused. 161 groups over 85 companies were publishing a percentage
           -- on that basis before 2026-08-20.
           OR count(DISTINCT is_eur) FILTER (WHERE eur IS NOT NULL) > 1
             AS missing
  FROM owner_rows
  WHERE latest_at IS NULL OR added_at = latest_at OR added_at IS NULL
  GROUP BY uic, name_fold, role
)
SELECT uic, name_fold, role,
       CASE
         WHEN role = 'sole_owner'
              AND count(*) OVER (PARTITION BY uic) = 1 THEN 100::numeric
         WHEN bool_or(missing) OVER (PARTITION BY uic)
              OR sum(eur) OVER (PARTITION BY uic) IS NULL
              OR sum(eur) OVER (PARTITION BY uic) <= 0 THEN NULL
         ELSE round(100 * eur / sum(eur) OVER (PARTITION BY uic), 4)
       END AS share_pct,
       -- The amount share_pct is actually built from — this person's WHOLE
       -- current-vintage holding in EUR. tr_person_roles.share_amount is one
       -- RECORD's declared figure in whatever currency it was filed in, so on
       -- the 280 groups holding several records in one vintage the two
       -- disagree, and a UI rendering the raw amount beside the percentage
       -- prints a parenthetical that contradicts the number it appears to
       -- explain. Consumers render this instead wherever a percentage is shown.
       round(eur, 2) AS share_eur
FROM cur;
