-- 211 — the input fingerprint a derived-cache loader was last built from.
-- Applied by scripts/db/lib/input_mark.ts (once per process, before the first read).
--
-- A loader whose only job is to rebuild a cache from tables other loaders own runs every
-- night its pipeline step fires, whether or not those tables moved. It records the
-- fingerprint of its inputs here after a successful build and skips the next run when the
-- fingerprint is unchanged. docs/plans/nightly-speed-v1.md B6/B10.
--
-- A row is a CACHE, never a source of truth: deleting it (or the whole table) only forces
-- the next run to rebuild. Nothing serves from it, so it carries no GRANT.

CREATE TABLE IF NOT EXISTS pipeline_input_mark (
  name        text PRIMARY KEY,        -- the loader, e.g. 'agri-hub-stats'
  fingerprint text NOT NULL,
  built_at    timestamptz NOT NULL DEFAULT now()
);
