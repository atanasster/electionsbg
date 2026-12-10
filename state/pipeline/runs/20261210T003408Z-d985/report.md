# Pipeline ingest run — 20261210T003408Z-d985
Started 2026-12-10T00:34:13.630Z · ended 2026-12-10T00:52:33.086Z · git 710e7e2188 → 08960e83b7

## Verdict
**CLEAN** (exit 0) — 9 unit(s): 9 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | zdoi:fetch --refresh | ok | 5m 58s |  |
| 2 | db:load:zdoi:pg | ok | 1m 15s |  |
| 3 | zdoi.data.test | ok | 43s |  |

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`, `ncipd_flu_weekly`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 4 | vaccines:snapshot --only his | ok | 4s |  |
| 5 | vaccines:snapshot --only infoapp | ok | 7s |  |
| 6 | vaccines:snapshot --only ncipd | ok | 4s |  |
| 7 | db:load:vaccines:pg | ok | 5s |  |

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 8 | prices | ok | 8m 08s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 9 | myarea:alerts | ok | 56s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 10 | data:map | ok | 11s |  |

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 11 | db:gen-governance-hub-stats | ok | 2s |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 12 | db:gen-home-hub-stats | ok | 2s |  |
| 13 | db:gen-home-flyover | ok | 12s |  |
| 14 | db:gen-home-price-events | ok | 14s |  |
| 15 | db:gen-home-feed | ok | 3s |  |
| 16 | home:health | ok | 4s |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 17 | db:check-generated | ok | 6s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 18 | db:check-cloud | ok | 4s |  |

## Findings
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261210T003408Z-d985/017-db_check-generated.log

## Timings vs median
Sum of step durations: 18m 17s over 18 step(s).
- slower than usual: update-zdoi › db:load:zdoi:pg 1m 15s vs median 45s
- slower than usual: update-zdoi › zdoi.data.test 43s vs median 25s
- slower than usual: post:myarea-alerts › myarea:alerts 56s vs median 19s
- slower than usual: post:data-map › data:map 11s vs median 6s
- slower than usual: post:home › db:gen-home-flyover 12s vs median 8s
- slower than usual: post:home › db:gen-home-price-events 14s vs median 8s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:publish
pnpm run pipeline:report --session 20261210T003408Z-d985
```
