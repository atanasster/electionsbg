# Pipeline ingest run — 20261214T043001Z-f89c
Started 2026-12-14T04:30:04.444Z · ended 2026-12-14T04:31:39.255Z · git 5e3e420e6e → 769d719348

## Verdict
**CLEAN** (exit 0) — 7 unit(s): 7 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `ncipd_flu_weekly`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | vaccines:snapshot --only his | ok | 3s |  |
| 2 | vaccines:snapshot --only ncipd | ok | 3s |  |
| 3 | db:load:vaccines:pg | ok | 3s |  |
Files changed: `data/health/vaccines/flu_weeks.jsonl`, `data/health/vaccines/his_daily.jsonl`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 4 | myarea:alerts | ok | 33s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | data:map | ok | 8s |  |

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | db:gen-governance-hub-stats | ok | 747ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 7 | db:gen-home-hub-stats | ok | 444ms |  |
| 8 | db:gen-home-flyover | ok | 16s |  |
| 9 | db:gen-home-price-events | ok | 16s |  |
| 10 | db:gen-home-feed | ok | 1s |  |
| 11 | home:health | ok | 455ms |  |

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 12 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 13 | db:check-cloud | ok | 7s |  |

## Findings
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261214T043001Z-f89c/012-db_check-generated.log

## Timings vs median
Sum of step durations: 1m 33s over 13 step(s).
- slower than usual: post:home › db:gen-home-flyover 16s vs median 10s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:publish
pnpm run pipeline:report --session 20261214T043001Z-f89c
```
