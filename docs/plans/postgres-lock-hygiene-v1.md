# Postgres lock hygiene — implementation plan (v1)

Source: [postgres-audit-2026-12-02-report.md](postgres-audit-2026-12-02-report.md). This plan fixes LOCK-001…004, PERF-001 and the six suggestions. Tiers are ordered by reader impact. Each tier ships on its own.

## The one idea

No migration ledger exists here. Every loader re-applies its schema files on every run, through `exec()`, as one transaction per file. So every "reconcile" statement runs against the live served table on every publish, and many of them take `AccessExclusiveLock` even when they change nothing. `ALTER TABLE … ADD COLUMN IF NOT EXISTS` locks first and checks second, which was proven on the local database. The fix has three parts:

1. **The warm path takes no lock.** Guard each reconcile with a catalog check.
2. **What still needs `AccessExclusiveLock` waits a bounded time.** On the serving database the runner sets a `lock_timeout` and retries.
3. **A gate keeps it that way.**

---

## T0 — Measure on Cloud SQL (read-only, needs your go-ahead)

Nothing in T1–T4 depends on this. T6 and T8 do.

- Run `audit.py` against the proxy as a `pg_read_all_stats` role (never `postgres`). Capture:
  - pg_stat_statements top-N, including the `/procurement/project?q` CPU driver from the 2026-11 cost note;
  - `idx_scan` for `idx_agri_oblast_total` and `price_chain_grid_eik`;
  - whether the four scratch tables exist;
  - `deadlocks` and `conflicts` in `pg_stat_database`;
  - `SHOW log_lock_waits`, `idle_in_transaction_session_timeout`, `temp_file_limit`;
  - `pg_db_role_setting` for `app_readonly`.
- **Baseline for LOCK-001.** Grep the `db` function's Cloud Run logs for 55P03 and degrade lines (`*:read-failed`) across the last `db:load:pg:cloud` window, from the timestamps in `state/perf/upload-watch-changes.jsonl`. This is the before-number T1 must drive to zero.

## T1 — Guarded DDL helpers + the `contracts` files (fixes the Critical)

**T1a. Helpers.** Add a new `210_ddl_guards.sql` with plpgsql functions that `EXECUTE` the DDL only when the catalog says it is needed:

```sql
-- true when the column is absent; runs p_ddl only then
ensure_column(p_table text, p_column text, p_ddl text) RETURNS boolean
drop_column_if_present(p_table text, p_column text) RETURNS boolean
-- adds when absent; drops + re-adds only when pg_get_constraintdef differs from p_expect
ensure_constraint(p_table text, p_name text, p_ddl text, p_expect text) RETURNS boolean
```

Resolve tables with `to_regclass()` and catalog lookups (`pg_attribute`, `pg_constraint`). Those take no lock on the target. Do not use a `::regclass` cast that errors on an absent table. Make the functions plpgsql, never `LANGUAGE sql`/`BEGIN ATOMIC`, for the `pg_depend` reason CLAUDE.md gives.

**Bootstrap.** 30 loaders never apply `000_search_fns.sql`, so the helpers cannot live there. Have `exec()`/`execEach()` apply `210` once per process. They already run a `SELECT similarity('', '')` preamble, so this is a memoized `CREATE OR REPLACE FUNCTION`. That statement takes no table lock. Also add 210 to `apply_functions.ts`'s implicit preamble.

**T1b. Convert the per-load `contracts` files** applied by `load_pg.ts:225-251`: 035, 049, 050_contract_lot_name, 078, 079, 087, 088. Each `ALTER TABLE contracts ADD COLUMN IF NOT EXISTS x …` becomes `SELECT ensure_column('contracts', 'x', 'ALTER TABLE contracts ADD COLUMN x …');`. The `CREATE INDEX IF NOT EXISTS` lines stay. They take `ShareLock`, which blocks only the loader's own writes.

- **079.** Move the `UPDATE contracts SET cais_id = …` into the guarded branch, so it runs only when the column was just added. It is redundant on reload: `load_pg.ts:532` re-runs the identical statement after the COPY, outside any `AccessExclusiveLock`. This removes the ~1.9 s full scan under `AccessExclusiveLock` from every publish.
- **088.** Wrap `DROP VIEW contracts_list` + `DROP COLUMN` + `rebuild_contracts_list()` in `IF the column current_amount_eur still exists`. On a warm database the column is gone, so the whole file becomes a no-op. Confirm first that `rebuild_contracts_list()` is not the only place that refreshes the view's definition after other column additions. If it is, keep the rebuild, but without the `DROP VIEW`: use `CREATE OR REPLACE VIEW`, which takes `AccessExclusiveLock` only on the view, and only briefly.
- **035 `title_fold`** is a STORED generated column. Its guarded branch is the only path that rewrites the table. On a database that lacks the column, that rewrite is still a full-table `AccessExclusiveLock`, so document it in the file header as an off-peak first-deploy step.

**Verify T1.** For each converted file, run on the local database:

```sql
BEGIN; <file>;
SELECT relname, mode FROM pg_locks JOIN pg_class ON oid = relation
 WHERE pid = pg_backend_pid() AND mode = 'AccessExclusiveLock';
ROLLBACK;
```

Expect no rows for `contracts`. Then run `pnpm run db:load:pg` locally plus `pg_roundtrip.data.test.ts` and `contracts`-family data tests.

**Ship.** No function or hosting change. The next `db:load:pg:cloud` carries it. Compare 55P03 counts against T0.

## T2 — Convert the remaining reconcile blocks

Same mechanical rewrite, one commit per loader family so a regression has a small blast radius. Order follows reader traffic:

| file(s) | served table(s) | applier |
| --- | --- | --- |
| `003_tr_search.sql` (34, the reconcile block at its foot) | `tr_companies`, `tr_officers`, `tr_person_roles` | `db:load:tr:pg` |
| `089_declarations.sql` (15) | `declaration*` | `db:load:declarations:pg` |
| `160_council_corpus.sql` (25) | `council_*` | `db:load:council:pg` |
| `043_funds_serving.sql`, `042`/`131` | `fund_projects`, `kzk_appeals` | funds, tenders, kzk:rejoin |
| `104`, `117`, `128`, `133`, `136`, `142`, `149`, `152`–`157`, `166`, `185`, `203`, `207`, `209`, and the rest of the 45-file inventory | | |

**Two constraints on 003.** `tr_search_shape.test.ts` asserts that the `CREATE TABLE` column list and the reconcile block agree. Update its parser to read `ensure_column(…)` calls. Keep the two-lists-agree property: that test is why the reconcile block exists.

**Constraint churn (LOCK-002)**, same tier:

- `050_nzok_payment_streams.sql`: the PK and `stream_ck` → `ensure_constraint`, with `p_expect` = the current `pg_get_constraintdef` text, so the warm path neither drops nor rebuilds.
- `065_nzok_ownership.sql`: its CHECK, the same way.
- `115_person_role_place.sql`: both CHECKs. Low value, since the resolver rewrites `person_role` anyway, but it keeps the pattern uniform for the gate.

## T3 — Runner belt: bounded lock waits on the serving database (LOCK-003)

In `scripts/db/lib/pg.ts`:

- When `isServingDatabase()`, `exec()` runs `SET lock_timeout = '3s'` on its client before the file. `execEach()` does the same per statement.
- On SQLSTATE 55P03, retry the whole call up to 5 times with backoff (2, 4, 8, 16, 30 s), logging `lock wait on <relation>, retry n/5`. `exec()`'s file is one transaction and has rolled back, so a retry is a clean re-run. After the last attempt, throw. A publish that cannot get its lock in about a minute should stop loudly, not wait indefinitely in the queue.
- Locally, leave it unchanged: no timeout, no retry. A local `test:data` run holds long snapshots, and retries there would only mask a hung test.
- `withTx` loaders and `stage_merge.ts` already handle their own lock shapes. Do not touch them.

**Gate.** Add a unit test with a fake client that throws 55P03 twice and then succeeds. Assert three calls, the `SET` issued on the same client that ran the SQL, and no `SET` when not serving. The second assertion catches the exact bug `scopedMatviews.ts` warns about, where the timeout is set on a different pooled connection.

## T4 — The gate that keeps it fixed

1. **Static (Vitest, no Postgres; runs in CI).** Add `scripts/db/schema/ddl_guard.test.ts`. Derive the loader-applied file set the way `reload_visibility_map.data.test.ts` derives its call sites: glob `scripts/db/load_*.ts` + `resolve_persons.ts` + `prices/*.ts` for `schema/pg/NNN_*.sql` references. For each file, fail on a top-level `ALTER TABLE <t>` or `DROP INDEX` (outside a `DO`/function body) where `<t>` is not created by a non-`IF NOT EXISTS` `CREATE` earlier in the same file, unless the file is in `AE_BY_DESIGN` with a reason. Seed `AE_BY_DESIGN` with the DROP+CREATE matview files (090, 120, 122, 188, …) and the tombstone DROPs. Use `scripts/lib/strip_comments.ts` and `split_sql.ts`, not a regex over raw text: prose mentioning `ALTER TABLE` has burned both existing static gates.
2. **Dynamic (data test).** Add `scripts/db/tests/warm_reapply_locks.data.test.ts`. For each loader-applied file not in `AE_BY_DESIGN`: `BEGIN; SET lock_timeout = '1s'; <file>; SELECT … pg_locks …; ROLLBACK`. Assert no `AccessExclusiveLock` on any relation that existed before the `BEGIN`. Skip with a distinct reason when Postgres is down. Exclude matview-building files so the test stays seconds. This is the test that proves item 1's static rule holds against the engine's real locking.

## T5 — Cloud observability (LOCK-004)

- `roles_readonly.sql` gains `ALTER ROLE app_readonly SET statement_timeout = '15s'` and `SET idle_in_transaction_session_timeout = '30s'`. Apply them by hand on Cloud SQL: no loader runs roles_readonly there, by design. The pool's 10 s still wins for `/api/db`. This bounds every other client.
- Set `log_lock_waits = on` as a Cloud SQL flag. **`gcloud sql instances patch --database-flags` replaces the whole flag list**, so first read the existing flags (`gcloud sql instances describe … --format='value(settings.databaseFlags)'`) and resend them with the new flag. `log_lock_waits` is dynamic, so no restart is needed. Confirm that from the `gcloud` output before running, because some flags do restart the instance.
- Add the same flag to compose (T7).

## T6 — Schema hygiene (Suggestions; T0 data first where noted)

All by hand per database, outside `exec()`, because `CONCURRENTLY` cannot run inside a transaction:

- **SCHEMA-001.** `DROP INDEX CONCURRENTLY IF EXISTS idx_nzok_pathway_tariffs_proc, idx_nzok_drug_q_inn;` Delete their `CREATE INDEX` lines from 059/066 in the same commit, or the next load recreates them.
- **SCHEMA-002** (after T0 confirms them on cloud). `DROP TABLE IF EXISTS _pid_before, _pwy_before, tmp_all_slugs, tmp_rank_slugs;` Remove the four labels from `scripts/data_map/model.ts` and keep `check_cloud_migrations.ts`'s comment accurate.
- **SCHEMA-004.** Build `idx_agri_eik_nn ON agri_subsidies (eik) WHERE eik IS NOT NULL` and the same for `tr_announced_act.announced_at`, `CONCURRENTLY`. EXPLAIN the readers. Then drop the old indexes concurrently and update the schema files: the new definition, and a tombstone `DROP INDEX IF EXISTS` (no-op once gone, and the T4 gate allows it as a tombstone). **Check `load_agri_pg.ts` first.** If it drops and rebuilds secondary indexes around its stage merge, the schema file is where the change belongs, and the hand step is only for the current database.
- **SCHEMA-005.** Drop `idx_agri_oblast_total` only if T0 shows `idx_scan = 0` on cloud and grep finds no reader ordering `agri_subsidies` by oblast total.
- **SCHEMA-003.** No index. Create `.postgres-audit.json`, with your OK, holding `audit.ignore` entries for the nine FK cache keys, each with the reason "parent is insert-only/tiny; verified load_rollcall_pg.ts:548". Also record the runner facts (`transactional: true`, `runner_sets_lock_timeout`: true once T3 ships, `paths`) so future lint runs judge correctly.

## T7 — Local parity with Cloud SQL (PERF-001)

`docker-compose.yml` `command:` gains `-c work_mem=16MB -c temp_file_limit=2569247kB -c shared_buffers=1GB -c maintenance_work_mem=256MB -c log_lock_waits=on`.

- `shared_buffers` needs a container restart (`docker compose up -d`; the `pgdata` volume persists, so no reload is needed). The others apply the same way.
- Then run one full `db:refresh`. Any step that now dies with 53400 would die on cloud today. File each one as its own fix; do not raise the limit. Expected candidates from the local spill numbers: `mp_similarity` refresh (17 GB/call at 4 MB `work_mem`; re-measure at 16 MB) and the `procurement_normalcy_cache` build (6.6 GB/call).
- Update the CLAUDE.md compose note: the `PARALLEL 0` and `/dev/shm` paragraph sits right there.

## T8 — Docs

- CLAUDE.md, in the "SQL functions and indexes — applied, never loaded" area, gets a short section: "A no-op `IF NOT EXISTS` still locks." State the rule (`ensure_*` for any reconcile on a served table), the runner belt, and the two gates. Point to this plan rather than restating it.
- Update the `reference_stage_merge_reload` memory to note the reapply-lock class beside the TRUNCATE class.

## Order and dependencies

```
T0 (needs OK) ─────────────┐
T1a → T1b → T2 → T4 ─┐     ├→ T6 → T8
T3 ──────────────────┤     │
T5 ──────────────────┘     │
T7 (independent) ──────────┘
```

T1b is the only tier with a measurable reader win on its own; ship it first. T3 is independent of T1 and can run in parallel. T4 must land after T2, or it fails on the unconverted files. Alternatively, land T4 first with the unconverted files listed in a shrinking `PENDING` allowlist that T2 empties.

## Definition of done

- The rolled-back lock probe shows no `AccessExclusiveLock` on any pre-existing served relation for every loader-applied file outside `AE_BY_DESIGN`.
- Zero 55P03/degrade lines in the `db` function logs across one `db:load:pg:cloud` and one `db:load:tr:pg:cloud` window (against the T0 baseline).
- `ddl_guard.test.ts`, `warm_reapply_locks.data.test.ts` and the T3 runner test are green. `pnpm run test:unit`, `test:data` and `lint` pass.
- `audit.py` re-run on local and cloud shows SCHEMA-001/002 and LOCK-103 cleared, and SCHEMA-003 suppressed with reasons.
