# Pipeline publish run — 20261130T073804Z-1513
Started 2026-11-30T07:38:04.549Z · ended 2026-11-30T08:13:12.192Z · git 8eeba0166e → 8eeba0166e

## Verdict
**CLEAN** (exit 0) — 3 unit(s): 3 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### bucket — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | bucket:sync:paths:dry | ok | 4s |  |
| 2 | bucket:sync:paths data_map.json | ok | 3s |  |
| 3 | bucket:sync:paths home | ok | 3s |  |
| 4 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 5 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 6 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 7 | bucket:sync:paths home/feed.json | ok | 3s |  |
| 8 | bucket:gz | ok | 2m 32s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 9 | db:load:place-dim:pg:cloud | ok | 4s |  |
| 10 | db:load:vaccines:pg:cloud | ok | 24s |  |
| 11 | db:load:zdoi:pg:cloud | ok | 2m 43s |  |
| 12 | db:load:council:pg:cloud | ok | 23s |  |
| 13 | prices:ingest:cloud | ok | 27m 56s |  |
| 14 | myarea:alerts:cloud | ok | 43s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | db:check-generated | ok | 1s |  |
| 16 | db:check-cloud | ok | 2s |  |

## Findings
- ran under the pipeline lock held by session 20261130T054422Z-3fb4
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run db:load:council:pg:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 35m 08s over 16 step(s).
- slower than usual: cloud › db:load:council:pg:cloud 23s vs median 12s
- slower than usual: cloud › myarea:alerts:cloud 43s vs median 21s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261130T073804Z-1513
```
