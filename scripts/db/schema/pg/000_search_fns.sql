-- Name-search foundation: a Cyrillic→Latin fold so company/officer/contract
-- name search works over ONE normalized form regardless of script (BG or EN),
-- case, or diacritics — then pg_trgm does partial + fuzzy on top.
-- See docs/plans/postgres-migration-v1.md (Feature 1).

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
-- Query-level perf visibility (needs shared_preload_libraries, set in
-- docker-compose.yml locally / database flags on Cloud SQL). Harmless no-op
-- error-free create when preloaded; skipped silently on servers without it.
DO $$ BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Bulgarian Streamlined System (2009) romanization + diacritic fold + lowercase.
-- "Иван Петров", "ИВАН ПЕТРОВ" and "Ivan Petrov" all collapse to "ivan petrov".
-- Both Cyrillic cases are mapped explicitly so the result is independent of the
-- database collation (lower() on Cyrillic isn't guaranteed under the C locale).
--
-- unaccent() is only STABLE, but we pin the dictionary and assert the whole
-- function IMMUTABLE so it can drive STORED generated columns + GIN indexes.
-- Two pg_dump/restore subtleties are handled here:
--   1. We inline unaccent rather than via a wrapper function — pg_dump doesn't
--      record dependencies inside SQL function bodies, so an intermediate user
--      function would be restored AFTER the tables that (transitively) need it.
--   2. unaccent lives in `public`; pg_restore runs with search_path='' and only
--      pg_catalog is implicit, so unaccent + its dictionary are schema-qualified
--      (translate/lower/replace are pg_catalog and resolve without qualifying).
-- Final btrim(regexp_replace(…, '[[:space:]–—-]+', ' ')) collapses every run of
-- whitespace and hyphen/dash variants (ASCII '-', en '–', em '—') to a SINGLE space, so a
-- double surname folds the same however the source spaced it: "Асиова-Диамант",
-- "Асиова - Диамант" and "Асиова Диамант" all land on `asiova diamant`. Without this the
-- exact-key person↔TR bridge (name_fold = name_fold) silently drops the spaced variants —
-- the Commerce Registry writes the same person's name inconsistently across filings.
-- IMMUTABLE is preserved (regexp_replace/btrim are immutable). Changing this body makes
-- every STORED *_fold generated column stale until recomputed — see
-- 099_translit_fold_recompute.sql and docs/plans/search-fold-homoglyphs-v1.md.
--
-- ⚠️ `unaccent` RUNS FIRST, and the order is the fix rather than a style choice. It used
-- to run AFTER the Cyrillic→Latin translate, which meant anything it folded INTO a
-- Bulgarian letter re-entered the output as Cyrillic: `unaccent('ё')` is `е` (U+0435), so
-- `translit_bg_latin('ё')` returned a CYRILLIC е and the function was not idempotent —
-- folding its own output again produced the Latin `e` it should have produced first time.
-- Verified safe in this position: unaccent leaves й Й ъ щ ю and every homoglyph below
-- untouched, and ё/Ё is the ONLY character it changes here, so nothing loses its
-- transliteration by being unaccented before the translate rather than after it.
--
-- ⚠️ The translate set covers the Bulgarian alphabet AND the Cyrillic HOMOGLYPHS that are
-- not in it. Without them a homoglyph passes through into the stored fold, where it can
-- never be matched: the query side runs this same function, so both sides agree on a
-- character no reader will ever type. All ten below were MEASURED in the corpus
-- (2026-08-20) rather than guessed —
--   і U+0456  2,155,780 occurrences — ЦАИС writes „Раздел І:" with the Cyrillic І
--   ѝ U+045D      8,227 — Bulgarian's own grave-accented и
--   э U+044D        910 · ы U+044B 596 — Russian-language specifications
--   ј U+0458         65 · ӧ U+04E7 13 — e.g. „hӧrmann gmbh", Hörmann with a Cyrillic ӧ
--   ѵ U+0475          3 · ѕ U+0455 3 · є U+0454 2 · ӓ U+04D3 2
-- — and each is paired with its uppercase twin, because translate runs BEFORE lower().
-- ї/Ї and ѐ/Ѐ are mapped too: they are the unused members of families whose siblings are
-- in the corpus, and a 1:1 pair costs nothing to carry.
--
-- A second batch, measured 2026-12-12 after the gate went red on 11 tender-search rows
-- and 3 ЗДОИ requests (each a buyer's or requester's own typo, copied verbatim):
--   љ U+0459 21 · њ U+045A 4 · џ U+045F 6 — Serbian letters typed for ъ/и/ц
--     („регистљр", „необходџмост"); multi-letter, so they go through replace(), not
--     translate(), and take their standard romanizations lj / nj / dzh
--   ѳ U+0473 8 — the old fita, typed for the diameter sign („ѳ6mm" = Ø6mm) → f
--   ѣ U+0463 4 · ѫ U+046B 3 — pre-1945 Bulgarian yat and big yus → e / a (ѫ was
--     pronounced ъ, which folds to a)
--   ӣ U+04E3 1 — и with macron → i (unaccent leaves it alone, verified)
--   ѓ ќ ђ ћ — Macedonian/Serbian letters in Interreg BG-MK / BG-RS partner names
--     („граѓани", „Понишавља"): no stored fold holds one, but the trigram index over
--     translit_bg_latin(partner_name) does → gj / kj / dj / c
-- The romanization does not make the misspelled word findable by its correct spelling —
-- nothing can — but it keeps the fold pure Latin, which is what the residue gate checks.
CREATE OR REPLACE FUNCTION translit_bg_latin(txt text)
  RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS
$$
  SELECT btrim(regexp_replace(
    lower(translate(
    replace(replace(replace(replace(replace(replace(
    replace(replace(replace(replace(replace(replace(
    replace(replace(replace(replace(replace(replace(replace(
    replace(replace(replace(replace(replace(replace(replace(
      public.unaccent('public.unaccent'::regdictionary, coalesce(txt, '')),
      'ж','zh'),'Ж','zh'),'ц','ts'),'Ц','ts'),'ч','ch'),'Ч','ch'),
      'ш','sh'),'Ш','sh'),'щ','sht'),'Щ','sht'),'ю','yu'),'Ю','yu'),
      'я','ya'),'Я','ya'),
      'љ','lj'),'Љ','lj'),'њ','nj'),'Њ','nj'),'џ','dzh'),'Џ','dzh'),
      'ѓ','gj'),'Ѓ','gj'),'ќ','kj'),'Ќ','kj'),'ђ','dj'),'Ђ','dj'),
    'абвгдезийклмнопрстуфхъьАБВГДЕЗИЙКЛМНОПРСТУФХЪЬіІїЇѝЍѐЀэЭєЄыЫјЈѕЅӧӦӓӒѵѴѳѲӣӢѣѢѫѪћЋ',
    'abvgdeziyklmnoprstufhayabvgdeziyklmnoprstufhayiiiiiieeeeeeyyjjssooaaiiffiieeaacc')),
    '[[:space:]–—-]+', ' ', 'g'));
$$;

-- Retire the old immutable_unaccent wrapper (its body dependency broke pg_dump
-- restore ordering); translit_bg_latin no longer references it.
DROP FUNCTION IF EXISTS immutable_unaccent(text);

-- Entity-class classifier over the TR legal_form zoo (40+ code + Cyrillic
-- variants). IMMUTABLE so it can drive a STORED generated column on
-- tr_companies. ЮЛНЦ classes (сдружение/фондация/читалище) are the NGO surface;
-- coop, state_enterprise and foreign_branch are their own (non-NGO) classes so
-- the product can segment them. Everything else = company.
CREATE OR REPLACE FUNCTION tr_entity_class(legal_form text)
  RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS
$$
  SELECT CASE
    WHEN legal_form IN ('ASSOC', 'Сдружение')                       THEN 'ngo_assoc'
    WHEN legal_form IN ('FOUND', 'Фондация')                        THEN 'ngo_found'
    WHEN legal_form IN ('CC', 'Народно читалище')
         OR legal_form ILIKE '%читалищ%'                            THEN 'chitalishte'
    WHEN legal_form IN ('K', 'Кооперация')                          THEN 'coop'
    WHEN legal_form IN ('TPP', 'TPPD')                              THEN 'state_enterprise'
    WHEN legal_form IN ('BFLE', 'KCHT', 'Клон на ЧЮЛНЦ')
         OR legal_form ILIKE '%чуждестранен търговец%'
         OR legal_form ILIKE '%клон%чуждестранн%'                   THEN 'foreign_branch'
    ELSE 'company'
  END;
$$;

-- Heuristic NGO sub-type (LittleSis-style categorisation) so influence analysis
-- can distinguish a sports club from a think-tank. Name+form based, best-effort;
-- IMMUTABLE for a STORED generated column. Only meaningful for NGO classes.
CREATE OR REPLACE FUNCTION tr_ngo_type(name text, legal_form text)
  RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS
$$
  SELECT CASE
    WHEN tr_entity_class(legal_form) NOT IN ('ngo_assoc','ngo_found','chitalishte')
      THEN NULL
    WHEN name ILIKE '%спорт%' OR name ILIKE '%футбол%' OR name ILIKE '%волейбол%'
      OR name ILIKE '%баскетбол%' OR name ILIKE '%тенис%' OR name ILIKE '%борба%'
      OR name ILIKE '%шахмат%' OR name ILIKE '%клуб по%' OR name ILIKE '%сдружение по%'
      THEN 'sport'
    WHEN name ILIKE '%ловно%' OR name ILIKE '%риболов%' OR name ILIKE '%ловец%'
      THEN 'hunting'
    WHEN name ILIKE '%училищ%' OR name ILIKE '%настоятелств%'
      OR name ILIKE '%родителс%' OR name ILIKE '%детск%градин%'
      THEN 'school'
    WHEN tr_entity_class(legal_form) = 'chitalishte'
      THEN 'chitalishte'
    WHEN name ILIKE '%камара%' OR name ILIKE '%федерация%' OR name ILIKE '%асоциация%'
      OR name ILIKE '%съюз%' OR name ILIKE '%браншов%' OR name ILIKE '%гилдия%'
      THEN 'chamber'
    WHEN name ILIKE '%пчелар%' OR name ILIKE '%земеделск%' OR name ILIKE '%животновъд%'
      OR name ILIKE '%лозар%'
      THEN 'professional'
    ELSE 'other'
  END;
$$;

-- Rebuild the contracts_list serving view (SELECT c.* + КЗК appeal flags) from a
-- single definition. A `SELECT c.*` view freezes its column list at creation, so
-- it must be recreated whenever a column is added to `contracts` (e.g. 049 unp,
-- 050 lot_name). Migrations 042 (appeals) and 050 both need to rebuild it, and
-- "whichever runs last wins" is only safe if they rebuild it identically — so the
-- body lives here, called by both, instead of being duplicated. Applied first by
-- both loaders (FN_FILE), so it exists before either caller. plpgsql bodies are
-- validation-deferred, so referencing the appeals matviews here is fine even on a
-- contracts-/appeals-less DB; the guards adapt at call time.
-- Composed from optional fragments rather than one EXECUTE per combination:
-- there are now two independent optional dependencies (the КЗК appeal matviews
-- from 042, the risk cache from 112), and enumerating branches for each pair
-- was already the shape that invites "whichever runs last wins" drift.
CREATE OR REPLACE FUNCTION rebuild_contracts_list() RETURNS void AS $fn$
DECLARE
  cols text := '';
  joins text := '';
  sql text;
  sig text;
BEGIN
  IF to_regclass('public.contracts') IS NULL THEN
    RETURN;
  END IF;

  IF to_regclass('public.appealed_ocids') IS NOT NULL
     AND to_regclass('public.upheld_ocids') IS NOT NULL THEN
    cols := cols || ', (ao.ocid IS NOT NULL) AS has_appeal'
                 || ', (uo.ocid IS NOT NULL) AS appeal_upheld';
    joins := joins || ' LEFT JOIN appealed_ocids ao ON ao.ocid = c.ocid'
                   || ' LEFT JOIN upheld_ocids uo ON uo.ocid = c.ocid';
  ELSE
    cols := cols || ', false AS has_appeal, false AS appeal_upheld';
  END IF;

  -- Per-contract risk index (112). Exposed here because the table engine reads
  -- contracts_list, never `contracts` — a column that is not on this view cannot
  -- be sorted or filtered however well it is declared in the registry.
  -- NULL (not 0) when the cache has not been built: an unscored contract is
  -- unknown, not clean, and 0 would rank it as the safest row in the corpus.
  IF to_regclass('public.contract_risk_cache') IS NOT NULL THEN
    cols := cols || ', rk.cri AS risk_cri, rk.grade AS risk_grade'
                 || ', rk.fired AS risk_fired, rk.available AS risk_available'
                 || ', rk.available_mask AS risk_available_mask'
                 || ', rk.fired_mask AS risk_fired_mask';
    joins := joins || ' LEFT JOIN contract_risk_cache rk ON rk.key = c.key';
  ELSE
    cols := cols || ', NULL::int AS risk_cri, NULL::text AS risk_grade'
                 || ', NULL::int AS risk_fired, NULL::int AS risk_available'
                 || ', NULL::int AS risk_available_mask'
                 || ', NULL::int AS risk_fired_mask';
  END IF;

  -- Skip the DROP + CREATE when nothing changed (docs/plans/postgres-lock-hygiene-v1.md).
  -- Five migrations call this on EVERY contracts load, and DROP VIEW takes an
  -- AccessExclusiveLock on contracts_list — the view the contracts browser reads — so each
  -- call queued every browser request behind it (55P03 at the pool's 2 s lock_timeout) to
  -- recreate a byte-identical view. The signature covers BOTH inputs of the view's shape:
  -- the composed SQL (which optional joins exist) and the current `contracts` column list
  -- (because `c.*` is frozen at CREATE, a new column must still force a rebuild). It is
  -- stored as the view's COMMENT, which takes only ShareUpdateExclusiveLock. A view with
  -- no comment (built before this existed, or by hand) rebuilds once and is stamped.
  sql := 'CREATE VIEW contracts_list AS SELECT c.*' || cols || ' FROM contracts c' || joins;
  SELECT md5(sql || '|' || string_agg(attname || ':' || format_type(atttypid, atttypmod),
                                      ',' ORDER BY attnum))
    INTO sig
    FROM pg_attribute
   WHERE attrelid = 'public.contracts'::regclass AND attnum > 0 AND NOT attisdropped;

  IF to_regclass('public.contracts_list') IS NULL
     OR obj_description(to_regclass('public.contracts_list'), 'pg_class')
        IS DISTINCT FROM 'sig:' || sig THEN
    DROP VIEW IF EXISTS contracts_list;
    EXECUTE sql;
    EXECUTE format('COMMENT ON VIEW contracts_list IS %L', 'sig:' || sig);
  END IF;
  -- Role-guarded. It takes the plpgsql IF rather than the DO $$ … $$ wrapper used at the
  -- top level of a migration only because it is already inside a function body.
  --
  -- WHERE IT ACTUALLY FIRES, since "runs at call time" invites the wrong conclusion: every
  -- caller is a `SELECT rebuild_contracts_list();` at the foot of a MIGRATION (042, 050,
  -- 087, 088, 112), so it executes during load_pg.ts's apply phase — before readShards()
  -- and before a single row is COPY'd. Bare, on a cluster where nothing has created
  -- app_readonly, the failure is therefore the same loud-and-early abort as any apply-time
  -- GRANT: the migration's implicit transaction rolls back and the loader stops. plpgsql
  -- has no autonomous transactions, so "the view is recreated but ungranted" cannot happen
  -- — the DROP and CREATE roll back with it. (112's near-identical guard IS the late shape:
  -- rebuild_contract_risk_cache() is called standalone at load_pg.ts:538, after the corpus
  -- is copied. Do not copy that comment back here.)
  --
  -- The DROP+CREATE above is why the GRANT belongs in the function at all rather than once
  -- at apply time: a recreated view gets a fresh ACL. It runs on the skip path too (it takes
  -- no lock on the view), so a REVOKE between two loads is still repaired by the next one. roles_readonly.sql's ALTER DEFAULT
  -- PRIVILEGES normally refills it — which is also why a REVOKE-then-rebuild check CANNOT
  -- tell whether this line works, and why the gate in contracts_list_grant.data.test.ts
  -- suppresses the default first. That backstop only fires when the creating role is the
  -- one the defaults were declared for, which is exactly what 046's header says not to
  -- assume.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_readonly') THEN
    EXECUTE 'GRANT SELECT ON contracts_list TO app_readonly';
  END IF;
END;
$fn$ LANGUAGE plpgsql;
