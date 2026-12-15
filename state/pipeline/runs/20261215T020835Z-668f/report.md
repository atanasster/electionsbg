# Pipeline ingest run — 20261215T020835Z-668f
Started 2026-12-15T02:08:39.668Z · ended 2026-12-15T02:13:09.353Z · git 883334b9d2 → 5f15b7c371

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
| 1 | ingest_eop_dossier | ok | 11s |  |
| 2 | db:load:tender-dossier:pg | ok | 1m 48s |  |
| 3 | db:load:subcontractors:pg | ok | 21s |  |
| 4 | dossier:gates | ok | 1m 08s |  |

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | myarea:alerts | ok | 24s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | data:map | ok | 6s |  |

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 7 | db:gen-governance-hub-stats | ok | 708ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 8 | db:gen-home-hub-stats | ok | 196ms |  |
| 9 | db:gen-home-flyover | ok | 8s |  |
| 10 | db:gen-home-price-events | ok | 14s |  |
| 11 | db:gen-home-feed | ok | 1s |  |
| 12 | home:health | ok | 479ms |  |

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 13 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | db:check-cloud | ok | 3s |  |

## Findings
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261215T020835Z-668f/013-db_check-generated.log

## Timings vs median
Sum of step durations: 4m 28s over 14 step(s).
- slower than usual: eop_dossier › db:load:subcontractors:pg 21s vs median 7s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:publish
pnpm run pipeline:report --session 20261215T020835Z-668f
```
