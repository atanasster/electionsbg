# Pipeline ingest run — 20261211T020247Z-7524
Started 2026-12-11T02:02:53.423Z · ended 2026-12-11T02:18:17.019Z · git 6604cbc205 → 5275d0a673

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
| 1 | ingest_eop_dossier | ok | 9m 54s |  |
| 2 | db:load:tender-dossier:pg | ok | 2m 09s |  |
| 3 | db:load:subcontractors:pg | ok | 43s |  |
| 4 | dossier:gates | ok | 1m 29s |  |

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | myarea:alerts | ok | 22s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | data:map | ok | 6s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 7 | db:gen-governance-hub-stats | ok | 728ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 8 | db:gen-home-hub-stats | ok | 510ms |  |
| 9 | db:gen-home-flyover | ok | 14s |  |
| 10 | db:gen-home-price-events | ok | 17s |  |
| 11 | db:gen-home-feed | ok | 1s |  |
| 12 | home:health | ok | 486ms |  |

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 13 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | db:check-cloud | ok | 4s |  |

## Findings
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261211T020247Z-7524/013-db_check-generated.log

## Timings vs median
Sum of step durations: 15m 22s over 14 step(s).
- slower than usual: eop_dossier › ingest_eop_dossier 9m 54s vs median 6m 03s
- slower than usual: eop_dossier › db:load:subcontractors:pg 43s vs median 7s
- slower than usual: post:home › db:gen-home-flyover 14s vs median 9s
- slower than usual: post:home › db:gen-home-price-events 17s vs median 11s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:publish
pnpm run pipeline:report --session 20261211T020247Z-7524
```
