# Pipeline ingest run — 20261205T054848Z-bd9e
Started 2026-12-05T05:48:50.661Z · ended 2026-12-05T06:11:47.724Z · git 3f6ce63462 → c2fff0b419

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
| 1 | ingest_eop_dossier | ok | 5m 20s |  |
| 2 | db:load:tender-dossier:pg | ok | 12m 59s |  |
| 3 | db:load:subcontractors:pg | ok | 1m 01s |  |
| 4 | dossier:gates | ok | 2m 10s |  |

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | myarea:alerts | ok | 26s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | data:map | ok | 10s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 7 | db:gen-governance-hub-stats | ok | 864ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 8 | db:gen-home-hub-stats | ok | 417ms |  |
| 9 | db:gen-home-flyover | ok | 18s |  |
| 10 | db:gen-home-price-events | ok | 20s |  |
| 11 | db:gen-home-feed | ok | 2s |  |
| 12 | home:health | ok | 590ms |  |

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 13 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | db:check-cloud | ok | 2s |  |

## Findings
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261205T054848Z-bd9e/013-db_check-generated.log

## Timings vs median
Sum of step durations: 22m 52s over 14 step(s).
- slower than usual: eop_dossier › db:load:subcontractors:pg 1m 01s vs median 7s
- slower than usual: eop_dossier › dossier:gates 2m 10s vs median 1m 06s
- slower than usual: post:data-map › data:map 10s vs median 6s
- slower than usual: post:home › db:gen-home-flyover 18s vs median 7s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:publish
pnpm run pipeline:report --session 20261205T054848Z-bd9e
```
