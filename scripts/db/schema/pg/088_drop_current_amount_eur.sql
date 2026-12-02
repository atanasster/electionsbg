-- Drop the vestigial `current_amount_eur` column.
--
-- This column is dead weight: it was never in COLUMN_NAMES (so the loader never
-- populates it), never in 001 or any ADD COLUMN migration, and it is projected/read
-- by NOTHING — no SQL function, no DbDataTable registry, no functions/, no src/ or
-- ai/ code. The post-annex "current value" lives in `amount_eur` (flipped in place by
-- scripts/procurement/anexi_current_value.ts; `signing_amount_eur` preserves the
-- at-signing value — see 078). The only survivors were two clarifying comments.
--
-- It existed only on a long-lived LOCAL database (manually populated under an earlier
-- model, ~2% of rows); Cloud SQL never had it. `DROP COLUMN IF EXISTS` makes local
-- match cloud and is a harmless no-op everywhere the column is already absent —
-- idempotent, so it stays in the loader's apply list.
-- contracts_list is `SELECT c.*`, so it pins every column — drop the serving view,
-- drop the column, then rebuild the view over the new column set (the same helper
-- 042/050/087 use).
--
-- The whole sequence is guarded on the column still existing. Unguarded, `DROP COLUMN IF
-- EXISTS` took an AccessExclusiveLock on `contracts` and the DROP VIEW one on the browser's
-- view on EVERY load, to do nothing: the column is gone on every database this has reached
-- (Cloud SQL never had it). So on a warm database this file is now a no-op. The rebuild is
-- not lost by skipping it — 050 and 087, applied on the same load, already call
-- rebuild_contracts_list(), which recreates the view only when its shape changed.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_attribute
              WHERE attrelid = to_regclass('public.contracts')
                AND attname = 'current_amount_eur' AND NOT attisdropped) THEN
    DROP VIEW IF EXISTS contracts_list;
    PERFORM drop_column_if_present('contracts', 'current_amount_eur');
    PERFORM rebuild_contracts_list();
  END IF;
END
$$;
