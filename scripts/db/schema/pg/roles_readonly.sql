-- Least-privilege role for the PUBLIC endpoints (/api/sql + /api/db). It can
-- READ everything in `public` and EXECUTE the search/query functions — and
-- nothing else: no writes, no DDL, no other schemas, no superuser functions.
-- Defense-in-depth *underneath* the function layer's read-only transaction +
-- statement_timeout + row cap: even a bug there can't mutate data.
--
-- Run this ONCE against the deployed Cloud SQL DB (as `postgres`, through the
-- Auth Proxy), then set the role's password and the ELECTIONSBG_DB_READONLY_PASSWORD
-- secret, then redeploy the db + sql functions. See the runbook in
-- docs/plans/postgres-migration-v1.md.
--
-- The ALTER DEFAULT PRIVILEGES lines are ESSENTIAL: the TR loaders DROP + recreate
-- tables (tr_companies / tr_officers / tr_person_roles / contractor_search), which
-- strips per-table grants on every reload. Default privileges re-grant SELECT /
-- EXECUTE automatically on anything the loader role (postgres) creates in public,
-- so the role keeps working after every db:load:tr:pg.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_readonly') THEN
    -- LOGIN role; password is set separately (never committed to git).
    CREATE ROLE app_readonly LOGIN;
  END IF;
END
$$;

GRANT CONNECT ON DATABASE electionsbg TO app_readonly;
GRANT USAGE ON SCHEMA public TO app_readonly;

-- Existing objects.
GRANT SELECT ON ALL TABLES IN SCHEMA public TO app_readonly;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_readonly;

-- …except the two ДС tables (203): both carry
-- names, and the serving role reads them only through 204's aggregate functions. The blanket GRANT
-- above would otherwise hand them back on every run of this file — locally at the
-- start of every db:refresh, on Cloud SQL whenever it is run by hand.
DO $$
BEGIN
  IF to_regclass('public.ds_announcement') IS NOT NULL THEN
    REVOKE ALL ON ds_decision, ds_announcement FROM app_readonly;
  END IF;
END
$$;

-- Future objects created by the loader role (postgres) — survives drop+recreate.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT ON TABLES TO app_readonly;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO app_readonly;

-- Bound every session of the serving role (docs/plans/postgres-lock-hygiene-v1.md, LOCK-004).
-- The `db` function's pool sets its own 10 s statement_timeout, which still wins for
-- /api/db; these cover every OTHER client that logs in as app_readonly. They bound one
-- statement and one idle gap inside a transaction — not a whole transaction: a session
-- issuing short statements back to back inside one transaction is never stopped
-- (`transaction_timeout` would, but needs PG17 and the serving instance runs PG16).
-- They apply to NEW sessions only. On Cloud SQL this file is run by hand, never by a loader.
ALTER ROLE app_readonly SET statement_timeout = '15s';
ALTER ROLE app_readonly SET idle_in_transaction_session_timeout = '30s';
