-- 210 — catalog-guarded DDL helpers: a reconcile that has nothing to do takes NO lock.
--
-- Why this exists (docs/plans/postgres-lock-hygiene-v1.md, LOCK-001/002). There is no
-- migration ledger here: every loader re-applies its schema files on every run, through
-- `exec()`, as ONE transaction per file. So every "reconcile" statement runs against the
-- live, served table on every publish — and `ALTER TABLE … ADD COLUMN IF NOT EXISTS`
-- takes its AccessExclusiveLock BEFORE it checks whether the column exists. Proven on the
-- local database, inside a rolled-back transaction:
--
--   ALTER TABLE party_dim ADD COLUMN IF NOT EXISTS short text;  -- NOTICE: already exists
--   → party_dim | AccessExclusiveLock
--
-- and `exec()` then holds that lock until the file's last statement. Every reader of the
-- table queues behind it and fails at the serving pool's 2 s `lock_timeout` (55P03).
--
-- These helpers read the catalog FIRST (`to_regclass`, `pg_attribute`, `pg_constraint` —
-- none of which locks the target) and `EXECUTE` the DDL only when it would change
-- something. On a warm database every call is a catalog read and nothing else.
--
-- Rules, all load-bearing:
--   • plpgsql, never `LANGUAGE sql` / `BEGIN ATOMIC`. Those record `pg_depend` edges at
--     CREATE, which is how a DROP elsewhere turns into a 2BP01 or a silent CASCADE (see
--     CLAUDE.md, "applied, never loaded"). A plpgsql body records none.
--   • `to_regclass()`, never a `::regclass` cast — the cast raises on an absent table.
--   • For the ADD/ALTER helpers an absent table is an ERROR, not a skip. Every caller
--     creates the table a few lines above with `CREATE TABLE IF NOT EXISTS`; a missing one
--     means the file is broken, and silently skipping would leave a column off a fresh
--     clone. The two `drop_*_if_present` helpers are the exception: "drop X if present"
--     is already satisfied when the table itself is absent.
--   • Every ensure_* re-reads the catalog after its DDL and RAISES if the result still
--     does not match its arguments. Without that, an argument that disagrees with the
--     engine's own spelling (a column-name typo, a p_expect that is not what
--     pg_get_constraintdef renders, `float8` for `double precision`) would re-run the DDL —
--     and its lock, or for a type change a full rewrite — on every load, with no error.
--
-- Bootstrap: 30-odd loaders never apply 000_search_fns.sql, so these cannot live there.
-- `exec()` / `execEach()` in scripts/db/lib/pg.ts apply THIS file once per process, before
-- the caller's SQL, and only when the md5 of the file differs from the one stamped on
-- `ensure_column`'s COMMENT — so any edit here reaches every database on its next load,
-- with no version number to forget to bump, and the warm path is one catalog read.

-- Resolve a table name or raise. Shared by every helper below.
CREATE OR REPLACE FUNCTION ddl_guard_rel(p_table text) RETURNS oid
LANGUAGE plpgsql STABLE AS $fn$
DECLARE
  rel oid := to_regclass(p_table);
BEGIN
  IF rel IS NULL THEN
    RAISE EXCEPTION 'ddl guard: relation "%" does not exist', p_table
      USING ERRCODE = '42P01';
  END IF;
  RETURN rel;
END
$fn$;

CREATE OR REPLACE FUNCTION ddl_guard_has_column(p_rel oid, p_column text) RETURNS boolean
LANGUAGE plpgsql STABLE AS $fn$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM pg_attribute
     WHERE attrelid = p_rel AND attname = p_column AND attnum > 0 AND NOT attisdropped);
END
$fn$;

-- Run p_ddl only when p_column is absent from p_table. Returns true when it ran.
-- p_ddl is the full statement (`ALTER TABLE t ADD COLUMN c …`) so a column's type,
-- default and generated expression stay written out in the migration, greppable.
CREATE OR REPLACE FUNCTION ensure_column(p_table text, p_column text, p_ddl text)
RETURNS boolean
LANGUAGE plpgsql AS $fn$
BEGIN
  IF ddl_guard_has_column(ddl_guard_rel(p_table), p_column) THEN
    RETURN false;
  END IF;
  EXECUTE p_ddl;
  IF NOT ddl_guard_has_column(ddl_guard_rel(p_table), p_column) THEN
    RAISE EXCEPTION 'ensure_column: % still has no column "%" after: %', p_table, p_column, p_ddl;
  END IF;
  RETURN true;
END
$fn$;

-- Drop p_column only when it is present. Returns true when it dropped.
CREATE OR REPLACE FUNCTION drop_column_if_present(p_table text, p_column text)
RETURNS boolean
LANGUAGE plpgsql AS $fn$
DECLARE
  rel oid := to_regclass(p_table);
BEGIN
  IF rel IS NULL OR NOT ddl_guard_has_column(rel, p_column) THEN
    RETURN false;
  END IF;
  EXECUTE format('ALTER TABLE %s DROP COLUMN %I', rel::regclass, p_column);
  RETURN true;
END
$fn$;

-- Add constraint p_name when absent. When present, compare `pg_get_constraintdef()` with
-- p_expect and drop + re-add ONLY when they differ — so a changed CHECK still reaches a warm
-- database, and an unchanged one costs nothing. p_expect NULL = presence is enough.
--
-- p_expect is the engine's own rendering, NOT the source text: Postgres normalises
-- `col IN ('a','b')` to `(col = ANY (ARRAY['a'::text, 'b'::text]))`. Read it once with
-- `SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = '…'` and paste it.
-- A wrong p_expect is not silent: the post-check below raises on the first apply.
CREATE OR REPLACE FUNCTION ensure_constraint(
  p_table text, p_name text, p_ddl text, p_expect text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql AS $fn$
DECLARE
  rel oid := ddl_guard_rel(p_table);
  cur text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO cur
    FROM pg_constraint WHERE conrelid = rel AND conname = p_name;
  IF FOUND THEN
    IF p_expect IS NULL OR cur = p_expect THEN
      RETURN false;
    END IF;
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', rel::regclass, p_name);
  END IF;
  EXECUTE p_ddl;
  SELECT pg_get_constraintdef(oid) INTO cur
    FROM pg_constraint WHERE conrelid = rel AND conname = p_name;
  IF NOT FOUND OR (p_expect IS NOT NULL AND cur IS DISTINCT FROM p_expect) THEN
    RAISE EXCEPTION 'ensure_constraint: %.% is "%" after its DDL, expected "%"',
      p_table, p_name, cur, p_expect;
  END IF;
  RETURN true;
END
$fn$;

-- Drop constraint p_name only when present. Returns true when it dropped.
CREATE OR REPLACE FUNCTION drop_constraint_if_present(p_table text, p_name text)
RETURNS boolean
LANGUAGE plpgsql AS $fn$
DECLARE
  rel oid := to_regclass(p_table);
BEGIN
  IF rel IS NULL OR NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conrelid = rel AND conname = p_name) THEN
    RETURN false;
  END IF;
  EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', rel::regclass, p_name);
  RETURN true;
END
$fn$;

-- Make p_column NOT NULL (p_not_null = true) or nullable (false), only when it is not
-- already. Returns true when it ran.
CREATE OR REPLACE FUNCTION ensure_column_nullability(
  p_table text, p_column text, p_not_null boolean)
RETURNS boolean
LANGUAGE plpgsql AS $fn$
DECLARE
  rel oid := ddl_guard_rel(p_table);
  cur boolean;
BEGIN
  SELECT attnotnull INTO cur FROM pg_attribute
   WHERE attrelid = rel AND attname = p_column AND attnum > 0 AND NOT attisdropped;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ddl guard: column "%"."%" does not exist', p_table, p_column
      USING ERRCODE = '42703';
  END IF;
  IF cur = p_not_null THEN
    RETURN false;
  END IF;
  EXECUTE format('ALTER TABLE %s ALTER COLUMN %I %s NOT NULL',
                 rel::regclass, p_column, CASE WHEN p_not_null THEN 'SET' ELSE 'DROP' END);
  RETURN true;
END
$fn$;

-- Drop p_column's DEFAULT only when it has one. Returns true when it ran.
CREATE OR REPLACE FUNCTION drop_column_default_if_present(p_table text, p_column text)
RETURNS boolean
LANGUAGE plpgsql AS $fn$
DECLARE
  rel oid := ddl_guard_rel(p_table);
BEGIN
  IF NOT EXISTS (
       SELECT 1 FROM pg_attrdef d
         JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
        WHERE d.adrelid = rel AND a.attname = p_column AND a.attgenerated = '') THEN
    RETURN false;
  END IF;
  EXECUTE format('ALTER TABLE %s ALTER COLUMN %I DROP DEFAULT', rel::regclass, p_column);
  RETURN true;
END
$fn$;

-- Change p_column's type only when `format_type()` differs from p_type (the engine's
-- spelling: 'double precision', 'text', 'numeric(12,2)'). p_using is an optional USING
-- expression. A type change REWRITES the table under AccessExclusiveLock — that cost is
-- now paid once, on the database that needs it, instead of the no-op lock on every load.
CREATE OR REPLACE FUNCTION ensure_column_type(
  p_table text, p_column text, p_type text, p_using text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql AS $fn$
DECLARE
  rel oid := ddl_guard_rel(p_table);
  cur text;
BEGIN
  SELECT format_type(atttypid, atttypmod) INTO cur FROM pg_attribute
   WHERE attrelid = rel AND attname = p_column AND attnum > 0 AND NOT attisdropped;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ddl guard: column "%"."%" does not exist', p_table, p_column
      USING ERRCODE = '42703';
  END IF;
  IF cur = p_type THEN
    RETURN false;
  END IF;
  EXECUTE format('ALTER TABLE %s ALTER COLUMN %I TYPE %s%s', rel::regclass, p_column,
                 p_type, COALESCE(' USING ' || p_using, ''));
  SELECT format_type(atttypid, atttypmod) INTO cur FROM pg_attribute
   WHERE attrelid = rel AND attname = p_column AND attnum > 0 AND NOT attisdropped;
  IF cur IS DISTINCT FROM p_type THEN
    RAISE EXCEPTION 'ensure_column_type: %.% is "%" after its DDL; p_type "%" is not the engine''s spelling',
      p_table, p_column, cur, p_type;
  END IF;
  RETURN true;
END
$fn$;

-- Build index p_index from p_ddl unless it already exists with definition p_expect —
-- `pg_get_indexdef()`'s rendering, which always schema-qualifies the table
-- (`CREATE INDEX i ON public.t USING btree (c)`). Replaces the `DROP INDEX IF EXISTS i;
-- CREATE INDEX IF NOT EXISTS i …` idiom, which re-built the index — under an
-- AccessExclusiveLock on the TABLE — on every apply just so that an edited definition would
-- reach a warm database. A missing index is built; a matching one costs a catalog read.
-- p_expect is required: without it there is no way to tell "edited" from "unchanged", which
-- is the whole decision.
--
-- A DIFFERENT index is rebuilt under a temporary name first (ShareLock — readers pass
-- through), and only then dropped and renamed into place. Dropping first would hold the
-- DROP's AccessExclusiveLock for the whole build, since the function is one statement and
-- so one transaction; this way the AccessExclusiveLock is taken at the end and released
-- at commit. p_ddl must name p_index exactly once, as the index being created.
CREATE OR REPLACE FUNCTION ensure_index(p_index text, p_ddl text, p_expect text)
RETURNS boolean
LANGUAGE plpgsql AS $fn$
DECLARE
  idx oid := to_regclass(p_index);
  cur text;
  tmp text := left(p_index, 58) || '__next';
  tmp_ddl text;
BEGIN
  IF idx IS NULL THEN
    EXECUTE p_ddl;
  ELSE
    cur := pg_get_indexdef(idx);
    IF cur = p_expect THEN
      RETURN false;
    END IF;
    tmp_ddl := regexp_replace(p_ddl, '\m' || p_index || '\M', tmp);
    IF tmp_ddl = p_ddl THEN
      RAISE EXCEPTION 'ensure_index: DDL for % does not name it: %', p_index, p_ddl;
    END IF;
    EXECUTE format('DROP INDEX IF EXISTS %I', tmp);
    EXECUTE tmp_ddl;
    EXECUTE format('DROP INDEX %s', idx::regclass);
    EXECUTE format('ALTER INDEX %I RENAME TO %I', tmp, p_index);
  END IF;
  idx := to_regclass(p_index);
  cur := CASE WHEN idx IS NULL THEN NULL ELSE pg_get_indexdef(idx) END;
  IF cur IS DISTINCT FROM p_expect THEN
    RAISE EXCEPTION 'ensure_index: % is "%" after its DDL, expected "%"', p_index, cur, p_expect;
  END IF;
  RETURN true;
END
$fn$;

-- Create trigger p_trigger on p_table from p_ddl unless it already exists with definition
-- p_expect — `pg_get_triggerdef()`'s rendering, which schema-qualifies the table and lists
-- the events as INSERT OR DELETE OR UPDATE OR TRUNCATE. Replaces `DROP TRIGGER IF EXISTS …;
-- CREATE TRIGGER …`, whose DROP takes an AccessExclusiveLock on the TABLE on every apply.
-- A matching trigger costs a catalog read; a different one is dropped and re-created.
CREATE OR REPLACE FUNCTION ensure_trigger(p_table text, p_trigger text, p_ddl text, p_expect text)
RETURNS boolean
LANGUAGE plpgsql AS $fn$
DECLARE
  rel oid := public.ddl_guard_rel(p_table);
  cur text;
BEGIN
  SELECT pg_get_triggerdef(oid) INTO cur FROM pg_trigger
   WHERE tgrelid = rel AND tgname = p_trigger AND NOT tgisinternal;
  IF cur = p_expect THEN
    RETURN false;
  END IF;
  IF cur IS NOT NULL THEN
    EXECUTE format('DROP TRIGGER %I ON %s', p_trigger, rel::regclass);
  END IF;
  EXECUTE p_ddl;
  SELECT pg_get_triggerdef(oid) INTO cur FROM pg_trigger
   WHERE tgrelid = rel AND tgname = p_trigger AND NOT tgisinternal;
  IF cur IS DISTINCT FROM p_expect THEN
    RAISE EXCEPTION 'ensure_trigger: %.% is "%" after its DDL, expected "%"', p_table, p_trigger, cur, p_expect;
  END IF;
  RETURN true;
END
$fn$;

-- Nothing serving needs these; keep them off the read-only role's surface.
REVOKE EXECUTE ON FUNCTION
  ddl_guard_rel(text), ddl_guard_has_column(oid, text),
  ensure_column(text, text, text), drop_column_if_present(text, text),
  ensure_constraint(text, text, text, text), drop_constraint_if_present(text, text),
  ensure_column_nullability(text, text, boolean), drop_column_default_if_present(text, text),
  ensure_column_type(text, text, text, text), ensure_index(text, text, text),
  ensure_trigger(text, text, text, text)
FROM PUBLIC;
