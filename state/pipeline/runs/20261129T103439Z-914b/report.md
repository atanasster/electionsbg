# Pipeline ingest run — 20261129T103439Z-914b
Started 2026-11-29T10:34:40.876Z · ended 2026-11-29T10:59:54.482Z · git 18c5f237a4 → a4f17184e8

## Verdict
**CLEAN** (exit 0) — 7 unit(s): 7 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | prices | ok | 21m 25s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | myarea:alerts | ok | 1m 22s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 3 | data:map | ok | 25s |  |

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 4 | db:gen-governance-hub-stats | ok | 4s |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | db:gen-home-hub-stats | ok | 6s |  |
| 6 | db:gen-home-flyover | ok | 1m 23s |  |
| 7 | db:gen-home-price-events | ok | 15s |  |
| 8 | db:gen-home-feed | ok | 3s |  |
| 9 | home:health | ok | 631ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 10 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 11 | db:check-cloud | ok | 3s |  |

## Findings
- db:check-generated exited 1: it found something — read logs/pipeline/20261129T103439Z-914b/010-db_check-generated.log

## Timings vs median
Sum of step durations: 25m 07s over 11 step(s).
- slower than usual: update-prices › prices 21m 25s vs median 8m 03s
- slower than usual: post:myarea-alerts › myarea:alerts 1m 22s vs median 18s
- slower than usual: post:data-map › data:map 25s vs median 6s
- slower than usual: post:home › db:gen-home-flyover 1m 23s vs median 9s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:publish
pnpm run pipeline:report --session 20261129T103439Z-914b
```
