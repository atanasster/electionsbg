# PostgreSQL Audit Report

**Date**: 2026-12-02 · **Scope**: full (migrations + live catalog + code paths), **local only**
**Database**: local docker `electionsbg` (PG 16.16, port 5433) · **Stats since**: last container start, ~93 h, counters reset by the restart
**Health**: ⚠️ Needs attention — Critical 1 · Warnings 4 · Suggestions 6

The implementation plan for these findings is [postgres-lock-hygiene-v1.md](postgres-lock-hygiene-v1.md).

## Setup

- **Stack.** Plain numbered SQL in `scripts/db/schema/pg/` (211 files). No ORM. Loaders and the functions both use node-postgres. Prod is Cloud SQL `db-custom-2-13312` (PG16, 4.3 GB `shared_buffers`, 16 MB `work_mem`, 2.5 GB `temp_file_limit`). Local docker runs the stock config.
- **Migration runner.** There is no migration ledger. **Every loader re-applies its schema files on every run** through `exec()` in `scripts/db/lib/pg.ts`, which sends one file as one implicit transaction. It sets no `lock_timeout`. `execEach()` (one statement at a time) is used by a few appliers (048, 126). Statements that are no-ops on a warm database still run on every load. This decides how every lock finding below is judged.
- **Serving.** `functions/index.js` pool: `app_readonly`, `max: 8`, `statement_timeout: 10000`, `lock_timeout: 2000`. A reader that waits 2 s on a lock fails with 55P03. Most matview routes degrade on that code. DbDataTable resources have no `missingMigration` degrade, so they return 500.
- **Workload shape.** Serving is read-only. Writes come only from operator-run loaders. So a `ShareLock` (blocks writes) costs nothing, and an `AccessExclusiveLock` (blocks reads) is the lock that matters.
- **Not covered.** Cloud SQL was not queried (see *Not checked*). Every *usage* check on the local database is unproven, because the restart reset the counters.

## 🔴 Critical

### [LOCK-001] Loader-applied migrations take `AccessExclusiveLock` on served tables on every load, with no `lock_timeout`, including one that holds it across a full-table UPDATE

- **File(s)**: `scripts/db/schema/pg/079_contracts_cais_id.sql` (lines with `ALTER TABLE contracts ADD COLUMN IF NOT EXISTS cais_id` → `UPDATE contracts …`), `088_drop_current_amount_eur.sql`, `035_procurement_search.sql`, `049_contracts_unp.sql`, `050_contract_lot_name.sql`, `078_contracts_current_value.sql`, `087_procurement_consortium.sql` (all applied by `scripts/db/load_pg.ts:225-251` through `exec()`). The same pattern is in 45 files with 199 `ALTER TABLE` statements. The largest are `003_tr_search.sql` (34, on `tr_companies`, `tr_officers` and `tr_person_roles`), `160_council_corpus.sql` (25), `089_declarations.sql` (15), `043_funds_serving.sql`, `042`/`131` (`kzk_appeals`), `104`, `117`, `128`, `152`–`154`.
- **Anchor**: `exec()` in `scripts/db/lib/pg.ts`. Pattern: `ALTER TABLE <served> ADD COLUMN IF NOT EXISTS …` / `DROP COLUMN IF EXISTS …`.
- **Category**: Locks (MIG-010, MIG-011, MIG-015, MIG-009)
- **Problem**: `IF NOT EXISTS` does not skip the lock. `ALTER TABLE` takes its lock before it checks whether the column exists. Proven on the local database inside a transaction that was rolled back:

  ```
  ALTER TABLE party_dim ADD COLUMN IF NOT EXISTS short text;   -- NOTICE: already exists, skipping
  → party_dim | AccessExclusiveLock
  ```

  `exec()` wraps the whole file in one transaction, so the lock is held until the file's last statement. The static linter misses most of these: it exempts tables created earlier in the same file, and here every `CREATE TABLE IF NOT EXISTS` is a no-op against a live table.

  Consequences on every `db:load:pg[:cloud]`:
  - `contracts` gets at least 7 separate `AccessExclusiveLock` acquisitions (035, 049, 050, 078, 079, 087, 088).
  - Each one queues behind any in-flight `/procurement` reader (up to the 10 s `statement_timeout`). Every new reader queues behind it and fails at the pool's 2 s `lock_timeout` with 55P03.
  - **079 holds the lock across a full scan.** Its `UPDATE contracts SET cais_id = … WHERE cais_id IS DISTINCT FROM contract_cais_ref(unp, ocid)` runs right after the `ALTER`. Measured locally (read-only `count(*)` of the same predicate): **1.9 s parallel seq scan over 410k rows**. That is already over the readers' 2 s lock budget once queueing is added, and Cloud SQL has 2 vCPUs against the local machine's parallel workers.
  - **088** drops and rebuilds `contracts_list` (the browser's view) and runs `ALTER TABLE contracts DROP COLUMN IF EXISTS` on every load.
  - The same mechanism covers the TR publish (`003`, 34 statements) and the declarations, council, funds and KZK loads.

  This is the general form of what CLAUDE.md already documents for one case (048's no-op `ALTER` on `price_products`, which is why 048 uses `execEach`).
- **Suggestion**: Make the warm path take no lock, then bound what remains.
  1. Add catalog-guarded helpers to `000_search_fns.sql`. They `EXECUTE` the DDL only when the catalog says it is needed, so the no-op path takes no lock: `ensure_column(table, column, ddl)`, `drop_column_if_present(table, column)`, `ensure_constraint(table, name, ddl)`. Rewrite every reconcile `ALTER` in a loader-applied file to call them.
  2. In 079, run the backfill `UPDATE` only in the branch where the column was just added. The loader already derives `cais_id` at load time (`load_pg.ts:531`). In 088, guard `DROP VIEW` + `rebuild_contracts_list()` on the column still existing.
  3. Runner belt (see LOCK-003).
  4. **Verify**: re-run the rolled-back lock probe per file and require no `AccessExclusiveLock` on a pre-existing relation. The plan's T5 gate makes this permanent.

## 🟡 Warnings

### [LOCK-002] Constraints dropped and re-added on every load (unique index rebuilt under `AccessExclusiveLock`)

- **File(s)**: `050_nzok_payment_streams.sql` (lines 23-31: `DROP CONSTRAINT … pkey` + `ADD PRIMARY KEY`, `DROP` + `ADD CHECK`), `065_nzok_ownership.sql` (CHECK), `115_person_role_place.sql` (lines 93-101, two CHECKs on every `db:resolve:persons`)
- **Anchor**: `load_nzok_hospital_pg.ts`, `resolve_persons.ts` SCHEMA_FILES
- **Category**: Locks (MIG-005, MIG-006)
- **Problem**: On every `db:load:nzok-hospital:pg`, `nzok_hospital_payments` (24,768 rows, 8 MB) has its primary-key index rebuilt and its CHECK re-validated, both under `AccessExclusiveLock`, inside the file's single transaction. The table is small, so each window is short. But the lock is unnecessary every time, and it sits in the reader queue exactly as in LOCK-001. On `person_role` the resolver deletes and recopies the table anyway, so the cost there is only the pattern.
- **Suggestion**: `ensure_constraint()` (LOCK-001 step 1). Add the constraint only when `pg_constraint` lacks it, or when its definition differs (`pg_get_constraintdef`). Never drop and re-add unconditionally. For a future CHECK on a live table, use `ADD … NOT VALID` followed by `VALIDATE CONSTRAINT`.

### [LOCK-003] The schema-apply path has no `lock_timeout` or retry on the serving database

- **File(s)**: `scripts/db/lib/pg.ts` (`exec`, `execEach`), `scripts/db/apply_functions.ts`
- **Anchor**: `export const exec = async (sql: string)`
- **Category**: Locks (MIG-010, LOCK-103)
- **Problem**: Once LOCK-001 is fixed, `AccessExclusiveLock` DDL is still legitimate in many places: 090's `DROP MATERIALIZED VIEW … CASCADE`, the matview rebuild files (120, 122, 188), 042's view drops, `DROP INDEX`. None of them bound how long they wait in the queue. A request that waits behind a 9 s reader stalls every reader behind it, each of which fails at 2 s. Only `scopedMatviews.ts` sets a `lock_timeout` (for its fallback plain refresh), and it does so per call.
- **Suggestion**: When `isServingDatabase()` is true, `exec`/`execEach` should run `SET lock_timeout = '3s'` on the client and retry the whole file up to 5 times with backoff on 55P03. This is safe because the file's transaction rolls back. Log every retry. Locally, keep the current behaviour (no timeout) so a long local test transaction cannot fail a refresh. **Verify**: a unit test with a fake client that throws 55P03 twice, then succeeds.

### [LOCK-004] Lock incidents are invisible and idle transactions are unbounded (verify on Cloud SQL)

- **File(s)**: Cloud SQL instance flags; `scripts/db/schema/pg/roles_readonly.sql`
- **Category**: Locks (LOCK-103)
- **Problem**: Locally `log_lock_waits = off` and `idle_in_transaction_session_timeout = 0`. CLAUDE.md records that the server's own `statement_timeout` is 0 on Cloud SQL too. The other two flags were not read from Cloud SQL. If they match local, a reader that waits on a loader's lock leaves nothing in the Postgres log. The 55P03 bursts are visible only as function-side 500s or degrades. Also, `app_readonly` has no role-level `statement_timeout` or idle timeout, so any client that connects as it without the pool's options (an AI tool, a script) is unbounded.
- **Suggestion**: On Cloud SQL, set `log_lock_waits = on` (a dynamic flag, no restart). Read the current flag list first, because `gcloud sql instances patch --database-flags` replaces the whole list. Then `ALTER ROLE app_readonly SET statement_timeout = '15s'; ALTER ROLE app_readonly SET idle_in_transaction_session_timeout = '30s';` (the pool's own 10 s still wins). Put the `ALTER ROLE` in `roles_readonly.sql` so local matches.

### [PERF-001] Local Postgres runs the stock config, so it cannot reproduce Cloud SQL's failure classes

- **File(s)**: `docker-compose.yml` (`command: postgres -c shared_preload_libraries=pg_stat_statements`)
- **Category**: Performance (PERF-003, CTX)
- **Problem**: Locally `shared_buffers = 128 MB`, `work_mem = 4 MB`, `temp_file_limit = -1`. Cloud SQL runs 4.3 GB, 16 MB and 2.5 GB. Local pg_stat_statements shows 17 GB of temp written per `REFRESH MATERIALIZED VIEW mp_similarity`, 6.6 GB per `procurement_normalcy_cache` build and ~750 MB per prices grid query. Those spills fill the Docker VM disk (the recorded `pgsql_tmp` 53100 incident). Meanwhile the unlimited `temp_file_limit` means local can never reproduce the cloud's 53400, which is the failure behind the dossier publish incident ("local was green both times"). The project's rule "local === deployed" holds for the schema, not for the planner.
- **Suggestion**: Mirror the cloud's limits in compose: `-c work_mem=16MB -c temp_file_limit=2569247kB -c shared_buffers=1GB -c maintenance_work_mem=256MB -c log_lock_waits=on` (shared_buffers scaled to the laptop VM). Re-run `db:refresh` once to find any step that now exceeds `temp_file_limit` locally. Such a step would fail on cloud today.

## 🟢 Suggestions

### [SCHEMA-001] Two duplicate indexes

- **File(s)**: `059_nzok_pathway_tariffs.sql` (`idx_nzok_pathway_tariffs_proc` = `nzok_pathway_tariffs_pkey`, 112 kB), `066_nzok_drug_quarterly.sql` (`idx_nzok_drug_q_inn` = `nzok_drug_quarterly_pkey`, 656 kB)
- **Category**: Schema (SCHEMA-002)
- **Problem**: Each pair is identical. The extra index costs write time on every load and nothing else.
- **Suggestion**: Remove the `CREATE INDEX` lines. Drop the extra index by hand, per database: `DROP INDEX CONCURRENTLY IF EXISTS …` (not inside a file, which `exec()` wraps in a transaction).

### [SCHEMA-002] Four scratch tables left in `public`

- **File(s)**: `_pid_before` (133,723 rows), `_pwy_before` (33,026), `tmp_all_slugs` (20,887), `tmp_rank_slugs` (14,496). They are named in `scripts/data_map/model.ts:1888-1893`. `check_cloud_migrations.ts:42` records `_pid_before` on Cloud SQL as well.
- **Category**: Schema (SCHEMA-006, SCHEMA-012)
- **Problem**: These are one-off snapshots from past audits. They show up in catalog sweeps (they produce 3 of the 15 SCHEMA-012 hits) and in the data map.
- **Suggestion**: Drop them on both databases after confirming nothing reads them (a grep found only the data-map labels). Then remove the labels.

### [SCHEMA-003] Unindexed foreign keys — all on insert-only or tiny parents, so no runtime cost

- **File(s)**: `134_rollcall.sql` (`vote_cast.party_id`, 4.2M rows; `mp_seat.party_id`; `vote_item.superseded_by`), `081_person_identity.sql` (`person_alias.source`), `048_prices.sql` (`price_chain_days.eik`, `price_kzp_products.cat`), `136_bill.sql`, `153_budget_admin.sql`, `208_budget_named_appropriation.sql`
- **Category**: Schema (SCHEMA-001, MIG-016)
- **Problem**: An unindexed FK costs something only when a parent key is deleted or updated. `party_dim` is insert-only (`load_rollcall_pg.ts:548`, `ON CONFLICT DO NOTHING`), and the other parents are small dimension tables. An index on `vote_cast(party_id)` would add ~90 MB and slow every roll-call load, to protect a delete that never happens.
- **Suggestion**: No index. Record the decision as suppressions with reasons in `.postgres-audit.json`, so the next audit does not raise it again. Revisit only if a loader ever starts deleting from `party_dim`.

### [SCHEMA-004] Single-column indexes over mostly-NULL columns

- **File(s)**: `idx_agri_eik` (84.5% NULL, 80 MB → ~13 MB as partial), `idx_tr_announced_act_announced` (93.1% NULL, 53 MB → ~4 MB)
- **Category**: Schema (SCHEMA-011)
- **Problem**: These indexes store the NULLs that no equality or range predicate ever looks up.
- **Suggestion**: `… WHERE col IS NOT NULL`. The planner proves `col = $1` implies it, so no query changes are needed. Build by hand with `CREATE INDEX CONCURRENTLY` under a new name, then drop the old index concurrently. EXPLAIN the readers before and after.

### [SCHEMA-005] A 514 MB index with zero scans (`idx_agri_oblast_total`)

- **Category**: Schema (SCHEMA-004, usage)
- **Problem**: It had zero scans locally, but that count only covers 93 hours since a restart. It proves nothing until Cloud SQL's `pg_stat_user_indexes` agrees over weeks. `price_chain_grid_eik` (121 MB) is in the same position.
- **Suggestion**: Check `idx_scan` on Cloud SQL (plan T0). Drop only if it is 0 there too and grep finds no `oblast`+`total` ordering on `agri_subsidies`.

### [SCHEMA-006] Large tables without a primary key

- **Category**: Schema (SCHEMA-006)
- **Problem**: `tr_officers` (937k rows), `tr_person_roles` (1.4M), `contractor_search`, `awarder_search`, `official_roster`, `mp_roster`, `company_politicians` and `ngo_board_links` have no primary key. All are TRUNCATE+COPY or rebuild tables with no row-level updates, and there is no logical replication. It does not matter today.
- **Suggestion**: None needed. Add a PK only if one of them gains row-level merges (`stage_merge.ts` requires a key anyway).

## Discarded after verification

- **PERF-008 / VAC-002** ("`price_facts` never analyzed, 116k dead tuples"): this is the counter reset. `reltuples` is 10.7M and `relallvisible` equals `relpages`, so the tables are healthy.
- **`tender_search_text` count at 52 s mean**: this is not a serving query. The serving shape (`to_tsvector('simple', fold) @@ fold_prefix_tsquery(…)`) measured 2–30 ms for common terms and uses `idx_tender_search_text_fts`.
- **`municipal_fiscal` 159k seq scans** come from the `municipal_fiscal.data.test.ts` probe. The **`person_search` LIKE scan** comes from no caller in the repo (an ad-hoc query).
- **MIG-001** (176 non-concurrent index builds): a `ShareLock` blocks only writes, and only loaders write. Not a finding in this workload.

## Not checked

- **Cloud SQL.** The skill's rule is that production is queried only when you ask for it explicitly. Still to do there: the read-only `audit.py` as a `pg_read_all_stats` role (real pg_stat_statements, including the recorded `/procurement/project?q` CPU driver), the flags in LOCK-004, SCHEMA-005's index usage, the presence of the scratch tables, and `pg_stat_database` lock and deadlock counts.
- **pgstattuple** is not installed, so real bloat (VAC-005) was not checked.
- **Security** of roles and grants belongs to `security-audit`.

## Re-run

```bash
python3 ~/.claude/skills/postgres-audit/scripts/lint_migrations.py --transactional yes scripts/db/schema/pg
python3 ~/.claude/skills/postgres-audit/scripts/audit.py --url-file <file-with-local-url> --format md
python3 ~/.claude/skills/postgres-audit/scripts/audit.py --url-file <file-with-cloud-readonly-url> --format md   # with your OK
```
