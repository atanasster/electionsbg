# Pipeline ingest run — 20261207T235648Z-e2c3
Started 2026-12-07T23:56:50.561Z · ended 2026-12-07T23:59:45.735Z · git c0a7041668 → 98ff8761e9

## Verdict
**FAILED** (exit 1) — 7 unit(s): 0 ok · 0 partial · 6 failed · 1 blocked · 0 needs operator · 0 skipped

## Failures
- **update-persons › db:load:place-dim:pg** — error, exit 1 after 2m 32s; class `db-local-down`. Local Postgres is down — `pnpm run db:pg:up`. The step is pinned to the local database, so this dropped connection was the docker Postgres (restarted, OOM-killed, or its container removed) — `docker ps -a | grep electionsbg-pg`.
  First error: `at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)`
  Repair packet: `state/pipeline/runs/20261207T235648Z-e2c3/failures/001-db_load_place-dim_pg.md` · log `logs/pipeline/20261207T235648Z-e2c3/001-db_load_place-dim_pg.log`
- **update-vaccines › db:load:vaccines:pg** — error, exit 1 after 778ms; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `the database system is in recovery mode`
  Repair packet: `state/pipeline/runs/20261207T235648Z-e2c3/failures/021-db_load_vaccines_pg.md` · log `logs/pipeline/20261207T235648Z-e2c3/021-db_load_vaccines_pg.log`
- **post:myarea-alerts › myarea:alerts** — error, exit 1 after 1s; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `` Error: [alerts] municipal awarders: Postgres unavailable — refusing to rewrite every alerts file without procurement data. Run `pnpm run db:pg:up` (and db:load:awarder-seats:pg), or set ALERTS_ALLOW_EMPTY=1 to accept empty alerts. Cause: the database system is in recovery mode ``
  Repair packet: `state/pipeline/runs/20261207T235648Z-e2c3/failures/022-myarea_alerts.md` · log `logs/pipeline/20261207T235648Z-e2c3/022-myarea_alerts.log`
- **post:governance-hub-stats › db:gen-governance-hub-stats** — error, exit 1 after 292ms; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `error: the database system is in recovery mode`
  Repair packet: `state/pipeline/runs/20261207T235648Z-e2c3/failures/023-db_gen-governance-hub-stats.md` · log `logs/pipeline/20261207T235648Z-e2c3/023-db_gen-governance-hub-stats.log`
- **post:home › db:gen-home-flyover** — error, exit 1 after 418ms; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `error: the database system is in recovery mode`
  Repair packet: `state/pipeline/runs/20261207T235648Z-e2c3/failures/025-db_gen-home-flyover.md` · log `logs/pipeline/20261207T235648Z-e2c3/025-db_gen-home-flyover.log`
- **post:check-cloud › db:check-cloud** — error, exit 2 after 895ms; class `unknown`. Exit 2 with no recognisable error — read the full log.
  First error: `could not read local (postgres://postgres:***@localhost:5433/electionsbg): the database system is in recovery mode`
  Repair packet: `state/pipeline/runs/20261207T235648Z-e2c3/failures/029-db_check-cloud.md` · log `logs/pipeline/20261207T235648Z-e2c3/029-db_check-cloud.log`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### update-persons — failed · marker NOT stamped
Why: db:load:place-dim:pg failed
Sources: `ivss_declarations`

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | db:load:place-dim:pg | error | 2m 32s | at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10) |
| 2 | db:load:judicial-bodies:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 3 | db:load:declarations:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 4 | db:load:employer-links:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 5 | db:load:tr-name-fold-people:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 6 | db:load:ds:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 7 | db:resolve:persons | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 8 | db:load:declarations:pg --resolve | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 9 | db:load:company-politicians:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 10 | db:load:person-elections:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 11 | db:load:official-candidate-links:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 12 | db:load:council:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 13 | db:load:persons-browse:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 14 | db:load:person-search:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 15 | db:load:graph:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 16 | db:load:agri-hub-stats:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 17 | db:load:tr-company-place:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 18 | data:local-person-refresh | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 19 | test:person | skipped | 0ms | not run: db:load:place-dim:pg failed |

### update-vaccines — failed · marker NOT stamped
Why: db:load:vaccines:pg failed
Sources: `his_immunizations_daily`

| # | step | status | time | note |
|---|---|---|---|---|
| 20 | vaccines:snapshot --only his | ok | 6s |  |
| 21 | db:load:vaccines:pg | error | 778ms | the database system is in recovery mode |

### update-council-minutes — blocked
Why: runs after update-persons, which did not complete in this run (failed)
Sources: `council_minutes`

### post:myarea-alerts — failed
Why: myarea:alerts failed

| # | step | status | time | note |
|---|---|---|---|---|
| 22 | myarea:alerts | error | 1s | Error: [alerts] municipal awarders: Postgres unavailable — refusing to rewrite every alerts file without procurement data. Run `pnpm run db:pg:up` (and db:load: |

### post:governance-hub-stats — failed
Why: db:gen-governance-hub-stats failed

| # | step | status | time | note |
|---|---|---|---|---|
| 23 | db:gen-governance-hub-stats | error | 292ms | error: the database system is in recovery mode |

### post:home — failed
Why: db:gen-home-flyover failed

| # | step | status | time | note |
|---|---|---|---|---|
| 24 | db:gen-home-hub-stats | ok | 433ms |  |
| 25 | db:gen-home-flyover | error | 418ms | error: the database system is in recovery mode |
| 26 | db:gen-home-price-events | skipped | 0ms | not run: db:gen-home-flyover failed |
| 27 | db:gen-home-feed | skipped | 0ms | not run: db:gen-home-flyover failed |
| 28 | home:health | skipped | 0ms | not run: db:gen-home-flyover failed |
Files changed: `data/home/hub_stats.json`

### post:check-cloud — failed
Why: db:check-cloud failed

| # | step | status | time | note |
|---|---|---|---|---|
| 29 | db:check-cloud | error | 895ms | could not read local (postgres://postgres:***@localhost:5433/electionsbg): the database system is in recovery mode |

## Findings
- unrouted watcher sources: tender_document_route
- update-persons › db:load:place-dim:pg failed with db-local-down, but the environment answered again right after — a transient blip; later handlers ran (re-run update-persons)
- post-step(s) owed by an earlier run, re-run now: myarea-alerts, governance-hub-stats, home, check-cloud
- post-step(s) owed to the next run: home, myarea-alerts, governance-hub-stats, check-cloud (state/pipeline/owed_post_steps.json)
- left uncommitted (written by a failed handler or post-step): data/home/hub_stats.json

## Timings vs median
Sum of step durations: 2m 42s over 8 step(s).
No step ran more than 1.5× its median.

## Publish decision
**HELD**
- held: update-persons: db:load:place-dim:pg failed
- held: update-vaccines: db:load:vaccines:pg failed
- held: post-step myarea-alerts: myarea:alerts failed
- held: post-step governance-hub-stats: db:gen-governance-hub-stats failed
- held: post-step home: db:gen-home-flyover failed
- held: post-step check-cloud: db:check-cloud failed

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261207T235648Z-e2c3/failures/001-db_load_place-dim_pg.md
# fix, then re-run: see state/pipeline/runs/20261207T235648Z-e2c3/failures/021-db_load_vaccines_pg.md
# fix, then re-run: see state/pipeline/runs/20261207T235648Z-e2c3/failures/022-myarea_alerts.md
# fix, then re-run: see state/pipeline/runs/20261207T235648Z-e2c3/failures/023-db_gen-governance-hub-stats.md
# fix, then re-run: see state/pipeline/runs/20261207T235648Z-e2c3/failures/025-db_gen-home-flyover.md
# fix, then re-run: see state/pipeline/runs/20261207T235648Z-e2c3/failures/029-db_check-cloud.md
# publish held — fix the failures above, then: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261207T235648Z-e2c3
```
