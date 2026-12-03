# Pipeline ingest run — 20261203T092235Z-81c0
Started 2026-12-03T09:22:37.166Z · ended 2026-12-03T09:57:12.068Z · git e3782cbcc3 → d79fef4a69

## Verdict
**CLEAN** (exit 0) — 7 unit(s): 7 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### eop_dossier — ok · marker stamped
Sources: `eop_procurement`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | ingest_eop_dossier | ok | 6m 03s |  |
| 2 | db:load:tender-dossier:pg | ok | 26m 25s |  |
| 3 | db:load:subcontractors:pg | ok | 17s |  |
| 4 | dossier:gates | ok | 1m 06s |  |

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | myarea:alerts | ok | 15s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | data:map | ok | 5s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 7 | db:gen-governance-hub-stats | ok | 556ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 8 | db:gen-home-hub-stats | ok | 172ms |  |
| 9 | db:gen-home-flyover | ok | 6s |  |
| 10 | db:gen-home-price-events | ok | 11s |  |
| 11 | db:gen-home-feed | ok | 1s |  |
| 12 | home:health | ok | 429ms |  |
Files changed: `data/home/feed.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 13 | db:check-generated | ok | 1s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | db:check-cloud | ok | 2s |  |

## Findings
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261203T092235Z-81c0/013-db_check-generated.log
- db:check-cloud exited 1: it found something — read logs/pipeline/20261203T092235Z-81c0/014-db_check-cloud.log

## Timings vs median
Sum of step durations: 34m 33s over 14 step(s).
- slower than usual: eop_dossier › db:load:subcontractors:pg 17s vs median 7s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:publish
pnpm run pipeline:report --session 20261203T092235Z-81c0
```
