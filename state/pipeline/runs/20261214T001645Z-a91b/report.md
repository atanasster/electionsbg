# Pipeline publish run — 20261214T001645Z-a91b
Started 2026-12-14T00:16:45.063Z · ended 2026-12-14T01:31:55.861Z · git 28b0cd16cf → 28b0cd16cf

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
| 1 | bucket:sync:paths:dry | ok | 3s |  |
| 2 | bucket:sync:paths data_map.json | ok | 3s |  |
| 3 | bucket:sync:paths home | ok | 3s |  |
| 4 | bucket:sync:paths governance/hub_stats.json | ok | 2s |  |
| 5 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 6 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 7 | bucket:sync:paths home/feed.json | ok | 2s |  |
| 8 | bucket:gz | ok | 4s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 9 | db:load:zdoi:pg:cloud | ok | 2m 18s |  |
| 10 | prices:ingest:cloud | ok | 1h 11m 48s |  |
| 11 | myarea:alerts:cloud | ok | 33s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 12 | db:check-generated | ok | 2s |  |
| 13 | db:check-cloud | ok | 7s |  |

## Findings
- ran under the pipeline lock held by session 20261214T000053Z-318f

## Timings vs median
Sum of step durations: 1h 15m 11s over 13 step(s).
- slower than usual: cloud › prices:ingest:cloud 1h 11m 48s vs median 26m 40s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261214T001645Z-a91b
```
