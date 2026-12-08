# Pipeline ingest run — 20261208T020441Z-a8c7
Started 2026-12-08T02:04:44.082Z · ended 2026-12-08T05:33:14.949Z · git 76a5330fd2 → dea917f7a1

## Verdict
**FAILED** (exit 1) — 12 unit(s): 10 ok · 0 partial · 2 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
- **eop_dossier › db:load:tender-dossier:pg** — error, exit 1 after 57m 21s; class `db-local-down`. Local Postgres is down — `pnpm run db:pg:up`. The step is pinned to the local database, so this dropped connection was the docker Postgres (restarted, OOM-killed, or its container removed) — `docker ps -a | grep electionsbg-pg`.
  First error: `at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)`
  Repair packet: `state/pipeline/runs/20261208T020441Z-a8c7/failures/021-db_load_tender-dossier_pg.md` · log `logs/pipeline/20261208T020441Z-a8c7/021-db_load_tender-dossier_pg.log`
- **update-vaccines › db:load:vaccines:pg** — error, exit 1 after 40s; class `db-local-down`. Local Postgres is down — `pnpm run db:pg:up`. The step is pinned to the local database, so this dropped connection was the docker Postgres (restarted, OOM-killed, or its container removed) — `docker ps -a | grep electionsbg-pg`.
  First error: `at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)`
  Repair packet: `state/pipeline/runs/20261208T020441Z-a8c7/failures/025-db_load_vaccines_pg.md` · log `logs/pipeline/20261208T020441Z-a8c7/025-db_load_vaccines_pg.log`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### update-persons — ok · marker stamped
Sources: `ivss_declarations`
Summary: 19 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | db:load:place-dim:pg | ok | 3s |  |
| 2 | db:load:judicial-bodies:pg | ok | 5s |  |
| 3 | db:load:declarations:pg | ok | 1m 03s |  |
| 4 | db:load:employer-links:pg | ok | 30s |  |
| 5 | db:load:tr-name-fold-people:pg | ok | 6s |  |
| 6 | db:load:ds:pg | ok | 47s |  |
| 7 | db:resolve:persons | ok | 7m 15s |  |
| 8 | db:load:declarations:pg --resolve | ok | 3m 59s |  |
| 9 | db:load:company-politicians:pg | ok | 3m 02s |  |
| 10 | db:load:person-elections:pg | ok | 4m 19s |  |
| 11 | db:load:official-candidate-links:pg | ok | 2s |  |
| 12 | db:load:council:pg | ok | 35s |  |
| 13 | db:load:persons-browse:pg | ok | 1m 05s |  |
| 14 | db:load:person-search:pg | ok | 2m 01s |  |
| 15 | db:load:graph:pg | ok | 2m 59s |  |
| 16 | db:load:agri-hub-stats:pg | ok | 21m 01s |  |
| 17 | db:load:tr-company-place:pg | ok | 5m 31s |  |
| 18 | data:local-person-refresh | ok | 52s |  |
| 19 | test:person | ok | 1m 06s |  |

### eop_dossier — failed · marker NOT stamped
Why: db:load:tender-dossier:pg failed
Sources: `eop_procurement`

| # | step | status | time | note |
|---|---|---|---|---|
| 20 | ingest_eop_dossier | ok | 54m 02s |  |
| 21 | db:load:tender-dossier:pg | error | 57m 21s | at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10) |
| 22 | db:load:subcontractors:pg | skipped | 0ms | not run: db:load:tender-dossier:pg failed |
| 23 | dossier:gates | skipped | 0ms | not run: db:load:tender-dossier:pg failed |

### update-vaccines — failed · marker NOT stamped
Why: db:load:vaccines:pg failed
Sources: `his_immunizations_daily`

| # | step | status | time | note |
|---|---|---|---|---|
| 24 | vaccines:snapshot --only his | ok | 4s |  |
| 25 | db:load:vaccines:pg | error | 40s | at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10) |
Files changed: `data/health/vaccines/his_daily.jsonl`

### update-council-minutes — ok · marker stamped
Sources: `council_minutes`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 26 | council:scrape | ok | 24m 26s |  |
| 27 | db:load:council:pg | ok | 1m 10s |  |
| 28 | council:index_corpus.test | ok | 26s |  |
Files changed: `data/council/RSE01/2026/RSE01-2026-prot39-r1115.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1116.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1117.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1119.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1120.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1121.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1123.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1124.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1125.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1126.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1127.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1128.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1129.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1130.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1131.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1132.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1133.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1134.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1135.json`, `data/council/RSE01/2026/RSE01-2026-prot39-r1136.json` … +31

### post:funds-political-links — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 29 | funds:political-links | ok | 43s |  |
Files changed: `data/funds/derived/political_links.json`

### post:declarations-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 30 | db:gen-declarations-hub-stats | ok | 1m 54s |  |
Files changed: `data/governance/declarations_hub_stats.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 31 | myarea:alerts | ok | 7m 33s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 32 | data:map | ok | 27s |  |

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 33 | db:gen-governance-hub-stats | ok | 3s |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 34 | db:gen-home-hub-stats | ok | 459ms |  |
| 35 | db:gen-home-flyover | ok | 2m 11s |  |
| 36 | db:gen-home-price-events | ok | 39s |  |
| 37 | db:gen-home-feed | ok | 2s |  |
| 38 | home:health | ok | 675ms |  |
Files changed: `data/home/flyover.json`, `data/home/hub_stats.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 39 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 40 | db:check-cloud | ok | 3s |  |

## Findings
- unrouted watcher sources: tender_document_route
- eop_dossier › db:load:tender-dossier:pg failed with db-local-down, but the environment answered again right after — a transient blip; later handlers ran (re-run eop_dossier)
- update-vaccines › db:load:vaccines:pg failed with db-local-down, but the environment answered again right after — a transient blip; later handlers ran (re-run update-vaccines)
- db:check-generated exited 1: it found something — read logs/pipeline/20261208T020441Z-a8c7/039-db_check-generated.log
- left uncommitted (written by a failed handler or post-step): data/health/vaccines/his_daily.jsonl

## Timings vs median
Sum of step durations: 3h 28m 08s over 38 step(s).
- slower than usual: update-persons › db:load:declarations:pg 1m 03s vs median 14s
- slower than usual: update-persons › db:load:employer-links:pg 30s vs median 10s
- slower than usual: update-persons › db:resolve:persons 7m 15s vs median 2m 39s
- slower than usual: update-persons › db:load:declarations:pg --resolve 3m 59s vs median 1m 04s
- slower than usual: update-persons › db:load:company-politicians:pg 3m 02s vs median 54s
- slower than usual: update-persons › db:load:person-elections:pg 4m 19s vs median 39s
- slower than usual: update-persons › db:load:persons-browse:pg 1m 05s vs median 15s
- slower than usual: update-persons › db:load:person-search:pg 2m 01s vs median 20s
- slower than usual: update-persons › db:load:graph:pg 2m 59s vs median 12s
- slower than usual: update-persons › db:load:agri-hub-stats:pg 21m 01s vs median 19s
- slower than usual: update-persons › db:load:tr-company-place:pg 5m 31s vs median 9s
- slower than usual: update-persons › data:local-person-refresh 52s vs median 26s
- slower than usual: update-persons › test:person 1m 06s vs median 29s
- slower than usual: eop_dossier › ingest_eop_dossier 54m 02s vs median 5m 41s
- slower than usual: eop_dossier › db:load:tender-dossier:pg 57m 21s vs median 19m 42s
- slower than usual: update-council-minutes › council:scrape 24m 26s vs median 10m 52s
- slower than usual: update-council-minutes › council:index_corpus.test 26s vs median 13s
- slower than usual: post:funds-political-links › funds:political-links 43s vs median 11s
- slower than usual: post:myarea-alerts › myarea:alerts 7m 33s vs median 18s
- slower than usual: post:data-map › data:map 27s vs median 6s
- slower than usual: post:home › db:gen-home-flyover 2m 11s vs median 7s

## Publish decision
**HELD**
- held: eop_dossier: db:load:tender-dossier:pg failed
- held: update-vaccines: db:load:vaccines:pg failed

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261208T020441Z-a8c7/failures/021-db_load_tender-dossier_pg.md
# fix, then re-run: see state/pipeline/runs/20261208T020441Z-a8c7/failures/025-db_load_vaccines_pg.md
# publish held — fix the failures above, then: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261208T020441Z-a8c7
```
