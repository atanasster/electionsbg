-- 212_translit_homoglyph_refold_2.sql — ONE-TIME data migration (NOT wired into any
-- idempotent file list; run manually once per database AFTER 000_search_fns.sql ships
-- the second homoglyph batch: љ њ џ ѳ ӣ ѣ ѫ ѓ ќ ђ ћ and their uppercase twins).
--
-- Why it is so much smaller than 176: measured 2026-12-12 across EVERY text column named
-- *fold* in the schema, these letters occur in exactly two places —
-- tender_search_text.fold (11 rows, loader-written, repaired separately below) and
-- zdoi_request.search_fold (3 rows, a STORED generated column). Nothing else holds one,
-- so nothing else's stored fold can change and the 4M-row rewrite 176 needed is not.
-- A STORED generated column recomputes when the column its expression reads is
-- rewritten; search_fold reads subject and decision_text, so touching subject is enough
-- (176's "one touch per table is not enough" warning is about SEPARATE generated
-- columns on one table, which this is not).
--
-- EXPRESSION INDEXES need their own pass: Postgres does not reindex when an IMMUTABLE
-- body changes (fund_search_fold.data.test.ts carries the rule). Of the four indexes over
-- translit_bg_latin(), only one indexes text holding these letters —
-- idx_interreg_partners_name_fold_trgm, ~30 Macedonian and Serbian partner names from
-- the BG-MK / BG-RS programmes („граѓани", „Понишавља"). Until it is rebuilt a query
-- folds „Понишавља" to `ponishavlja` while the index still holds the old `ponishavља`,
-- so those partners drop out of the name search. REINDEX takes a lock that blocks
-- readers using the index; the table is ~12k rows, so the window is sub-second.
-- mp_roster, official_roster and fund_projects hold none of these letters (measured),
-- and no matview over translit_bg_latin stores one.
--
-- Order, per database, in one window:
--   apply_functions.ts 000_search_fns.sql 212_translit_homoglyph_refold_2.sql
--   pnpm exec tsx scripts/db/load_tender_dossier_pg.ts --refold --residue-only

DO $$
BEGIN
  IF translit_bg_latin('љѳѣѫӣћ') <> 'ljfeaic' THEN
    RAISE EXCEPTION
      'translit_bg_latin() lacks the second homoglyph batch — apply 000_search_fns.sql first';
  END IF;
END $$;

UPDATE zdoi_request
   SET subject = subject
 -- U+0400–040F and U+0450–04FF: the Cyrillic block minus the Bulgarian а–я / А–Я.
 WHERE search_fold ~ '[Ѐ-Џѐ-ӿ]';

REINDEX INDEX idx_interreg_partners_name_fold_trgm;
