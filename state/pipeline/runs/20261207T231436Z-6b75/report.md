# Pipeline ingest run — 20261207T231436Z-6b75
Started 2026-12-07T23:16:01.099Z · ended 2026-12-07T23:54:14.470Z · git 3a52bda315 → ac2d22e1ca

## Verdict
**FAILED** (exit 1) — 13 unit(s): 4 ok · 0 partial · 6 failed · 2 blocked · 0 needs operator · 1 skipped

## Failures
- **update-persons › db:load:person-search:pg** — error, exit 1 after 1m 04s; class `db-local-down`. Local Postgres is down — `pnpm run db:pg:up`. The step is pinned to the local database, so this dropped connection was the docker Postgres (restarted, OOM-killed, or its container removed) — `docker ps -a | grep electionsbg-pg`.
  First error: `at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)`
  Repair packet: `state/pipeline/runs/20261207T231436Z-6b75/failures/015-db_load_person-search_pg.md` · log `logs/pipeline/20261207T231436Z-6b75/015-db_load_person-search_pg.log`
- **update-vaccines › db:load:vaccines:pg** — error, exit 1 after 1s; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `the database system is in recovery mode`
  Repair packet: `state/pipeline/runs/20261207T231436Z-6b75/failures/022-db_load_vaccines_pg.md` · log `logs/pipeline/20261207T231436Z-6b75/022-db_load_vaccines_pg.log`
- **post:myarea-alerts › myarea:alerts** — error, exit 1 after 972ms; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `` Error: [alerts] municipal awarders: Postgres unavailable — refusing to rewrite every alerts file without procurement data. Run `pnpm run db:pg:up` (and db:load:awarder-seats:pg), or set ALERTS_ALLOW_EMPTY=1 to accept empty alerts. Cause: the database system is in recovery mode ``
  Repair packet: `state/pipeline/runs/20261207T231436Z-6b75/failures/024-myarea_alerts.md` · log `logs/pipeline/20261207T231436Z-6b75/024-myarea_alerts.log`
- **post:governance-hub-stats › db:gen-governance-hub-stats** — error, exit 1 after 1s; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `error: the database system is not yet accepting connections`
  Repair packet: `state/pipeline/runs/20261207T231436Z-6b75/failures/026-db_gen-governance-hub-stats.md` · log `logs/pipeline/20261207T231436Z-6b75/026-db_gen-governance-hub-stats.log`
- **post:home › db:gen-home-flyover** — error, exit 1 after 556ms; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `error: the database system is not yet accepting connections`
  Repair packet: `state/pipeline/runs/20261207T231436Z-6b75/failures/028-db_gen-home-flyover.md` · log `logs/pipeline/20261207T231436Z-6b75/028-db_gen-home-flyover.log`
- **post:check-cloud › db:check-cloud** — error, exit 2 after 602ms; class `unknown`. Exit 2 with no recognisable error — read the full log.
  First error: `could not read local (postgres://postgres:***@localhost:5433/electionsbg): the database system is not yet accepting connections`
  Repair packet: `state/pipeline/runs/20261207T231436Z-6b75/failures/033-db_check-cloud.md` · log `logs/pipeline/20261207T231436Z-6b75/033-db_check-cloud.log`

## Needs operator
_(none)_

## Needs agent
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — ok
Summary: 3 changed, 135 skipped, 6 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 1m 20s |  |

### update-persons — failed · marker NOT stamped
Why: db:load:person-search:pg failed
Sources: `ivss_declarations`

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | db:load:place-dim:pg | ok | 4s |  |
| 3 | db:load:judicial-bodies:pg | ok | 2s |  |
| 4 | db:load:declarations:pg | ok | 50s |  |
| 5 | db:load:employer-links:pg | ok | 1m 15s |  |
| 6 | db:load:tr-name-fold-people:pg | ok | 6s |  |
| 7 | db:load:ds:pg | ok | 7s |  |
| 8 | db:resolve:persons | ok | 7m 30s |  |
| 9 | db:load:declarations:pg --resolve | ok | 4m 42s |  |
| 10 | db:load:company-politicians:pg | ok | 6m 32s |  |
| 11 | db:load:person-elections:pg | ok | 5m 34s |  |
| 12 | db:load:official-candidate-links:pg | ok | 8s |  |
| 13 | db:load:council:pg | ok | 19s |  |
| 14 | db:load:persons-browse:pg | ok | 9m 26s |  |
| 15 | db:load:person-search:pg | error | 1m 04s | at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10) |
| 16 | db:load:graph:pg | skipped | 0ms | not run: db:load:person-search:pg failed |
| 17 | db:load:agri-hub-stats:pg | skipped | 0ms | not run: db:load:person-search:pg failed |
| 18 | db:load:tr-company-place:pg | skipped | 0ms | not run: db:load:person-search:pg failed |
| 19 | data:local-person-refresh | skipped | 0ms | not run: db:load:person-search:pg failed |
| 20 | test:person | skipped | 0ms | not run: db:load:person-search:pg failed |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-vaccines — failed · marker NOT stamped
Why: db:load:vaccines:pg failed
Sources: `his_immunizations_daily`

| # | step | status | time | note |
|---|---|---|---|---|
| 21 | vaccines:snapshot --only his | ok | 4s |  |
| 22 | db:load:vaccines:pg | error | 1s | the database system is in recovery mode |

### update-council-minutes — blocked
Why: runs after update-persons, which did not complete in this run (failed)
Sources: `council_minutes`

### eurostat_road_safety — ok · marker stamped
Sources: `eurostat_road_safety`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 23 | eurostat_road_safety | ok | 2s |  |
Files changed: `data/security/road_safety.json`

### post:myarea-alerts — failed
Why: myarea:alerts failed

| # | step | status | time | note |
|---|---|---|---|---|
| 24 | myarea:alerts | error | 972ms | Error: [alerts] municipal awarders: Postgres unavailable — refusing to rewrite every alerts file without procurement data. Run `pnpm run db:pg:up` (and db:load: |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 25 | data:map | ok | 8s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — failed
Why: db:gen-governance-hub-stats failed

| # | step | status | time | note |
|---|---|---|---|---|
| 26 | db:gen-governance-hub-stats | error | 1s | error: the database system is not yet accepting connections |

### post:home — failed
Why: db:gen-home-flyover failed

| # | step | status | time | note |
|---|---|---|---|---|
| 27 | db:gen-home-hub-stats | ok | 714ms |  |
| 28 | db:gen-home-flyover | error | 556ms | error: the database system is not yet accepting connections |
| 29 | db:gen-home-price-events | skipped | 0ms | not run: db:gen-home-flyover failed |
| 30 | db:gen-home-feed | skipped | 0ms | not run: db:gen-home-flyover failed |
| 31 | home:health | skipped | 0ms | not run: db:gen-home-flyover failed |
Files changed: `data/home/hub_stats.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 32 | db:check-generated | ok | 2s |  |

### post:check-cloud — failed
Why: db:check-cloud failed

| # | step | status | time | note |
|---|---|---|---|---|
| 33 | db:check-cloud | error | 602ms | could not read local (postgres://postgres:***@localhost:5433/electionsbg): the database system is not yet accepting connections |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- unrouted watcher sources: tender_document_route
- update-persons › db:load:person-search:pg failed with db-local-down, but the environment answered again right after — a transient blip; later handlers ran (re-run update-persons)
- db:check-generated exited 1: it found something — read logs/pipeline/20261207T231436Z-6b75/032-db_check-generated.log
- post-step(s) owed to the next run: home, myarea-alerts, governance-hub-stats, check-cloud (state/pipeline/owed_post_steps.json)
- left uncommitted (written by a failed handler or post-step): data/home/hub_stats.json

## Timings vs median
Sum of step durations: 39m 19s over 25 step(s).
- slower than usual: update-persons › db:load:declarations:pg 50s vs median 14s
- slower than usual: update-persons › db:load:employer-links:pg 1m 15s vs median 9s
- slower than usual: update-persons › db:resolve:persons 7m 30s vs median 2m 38s
- slower than usual: update-persons › db:load:declarations:pg --resolve 4m 42s vs median 1m 03s
- slower than usual: update-persons › db:load:company-politicians:pg 6m 32s vs median 54s
- slower than usual: update-persons › db:load:person-elections:pg 5m 34s vs median 39s
- slower than usual: update-persons › db:load:persons-browse:pg 9m 26s vs median 15s
- slower than usual: update-persons › db:load:person-search:pg 1m 04s vs median 20s

## Publish decision
**HELD**
- held: update-persons: db:load:person-search:pg failed
- held: update-vaccines: db:load:vaccines:pg failed
- held: post-step myarea-alerts: myarea:alerts failed
- held: post-step governance-hub-stats: db:gen-governance-hub-stats failed
- held: post-step home: db:gen-home-flyover failed
- held: post-step check-cloud: db:check-cloud failed

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261207T231436Z-6b75/failures/015-db_load_person-search_pg.md
# fix, then re-run: see state/pipeline/runs/20261207T231436Z-6b75/failures/022-db_load_vaccines_pg.md
# fix, then re-run: see state/pipeline/runs/20261207T231436Z-6b75/failures/024-myarea_alerts.md
# fix, then re-run: see state/pipeline/runs/20261207T231436Z-6b75/failures/026-db_gen-governance-hub-stats.md
# fix, then re-run: see state/pipeline/runs/20261207T231436Z-6b75/failures/028-db_gen-home-flyover.md
# fix, then re-run: see state/pipeline/runs/20261207T231436Z-6b75/failures/033-db_check-cloud.md
# publish held — fix the failures above, then: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261207T231436Z-6b75
```
