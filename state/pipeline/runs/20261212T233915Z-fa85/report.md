# Pipeline publish run — 20261212T233915Z-fa85
Started 2026-12-12T23:39:15.338Z · ended 2026-12-13T01:03:46.838Z · git 22283040ac → 22283040ac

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
| 1 | bucket:sync:paths:dry | ok | 5s |  |
| 2 | bucket:sync:paths macro.json | ok | 3s |  |
| 3 | bucket:sync:paths macro_fdi.json | ok | 3s |  |
| 4 | bucket:sync:paths macro_peers.json | ok | 4s |  |
| 5 | bucket:sync:paths cofog.json | ok | 3s |  |
| 6 | bucket:sync:paths debt-emissions.json | ok | 3s |  |
| 7 | bucket:sync:paths debt-emissions-domestic.json | ok | 3s |  |
| 8 | bucket:sync:paths administration | ok | 4s |  |
| 9 | bucket:sync:paths social/poverty_impact.json | ok | 4s |  |
| 10 | bucket:sync:paths data_map.json | ok | 4s |  |
| 11 | bucket:sync:paths home | ok | 4s |  |
| 12 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 13 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 14 | bucket:sync:paths home/price_events.json | ok | 4s |  |
| 15 | bucket:sync:paths home/feed.json | ok | 4s |  |
| 16 | bucket:gz | ok | 5s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 17 | db:load:zdoi:pg:cloud | ok | 2m 21s |  |
| 18 | db:load:council:pg:cloud | ok | 27s |  |
| 19 | prices:ingest:cloud | ok | 1h 20m 09s |  |
| 20 | myarea:alerts:cloud | ok | 31s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 21 | db:check-generated | ok | 1s |  |
| 22 | db:check-cloud | ok | 3s |  |

## Findings
- ran under the pipeline lock held by session 20261212T231547Z-a8fa
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:zdoi:pg:cloud → pnpm run prices:ingest:cloud → pnpm run db:load:council:pg:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 24m 31s over 22 step(s).
- slower than usual: cloud › db:load:council:pg:cloud 27s vs median 14s
- slower than usual: cloud › prices:ingest:cloud 1h 20m 09s vs median 26m 40s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261212T233915Z-fa85
```
