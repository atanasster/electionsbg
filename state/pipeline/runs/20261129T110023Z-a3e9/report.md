# Pipeline publish run — 20261129T110023Z-a3e9
Started 2026-11-29T11:00:23.904Z · ended 2026-11-29T12:11:54.737Z · git c6e72b8cb7 → c6e72b8cb7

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
| 1 | bucket:sync:paths:dry | ok | 6s |  |
| 2 | bucket:sync:paths data_map.json | ok | 4s |  |
| 3 | bucket:sync:paths home | ok | 5s |  |
| 4 | bucket:sync:paths governance/hub_stats.json | ok | 4s |  |
| 5 | bucket:sync:paths home/flyover.json | ok | 5s |  |
| 6 | bucket:sync:paths home/price_events.json | ok | 4s |  |
| 7 | bucket:sync:paths home/feed.json | ok | 4s |  |
| 8 | bucket:gz | ok | 5m 03s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 9 | prices:ingest:cloud | ok | 1h 04m 42s |  |
| 10 | myarea:alerts:cloud | ok | 1m 08s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 11 | db:check-generated | ok | 3s |  |
| 12 | db:check-cloud | ok | 3s |  |

## Findings
_(none)_

## Timings vs median
Sum of step durations: 1h 11m 31s over 12 step(s).
- slower than usual: bucket › bucket:gz 5m 03s vs median 2m 35s
- slower than usual: cloud › prices:ingest:cloud 1h 04m 42s vs median 24m 56s
- slower than usual: cloud › myarea:alerts:cloud 1m 08s vs median 21s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261129T110023Z-a3e9
```
