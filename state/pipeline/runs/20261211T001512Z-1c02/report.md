# Pipeline publish run — 20261211T001512Z-1c02
Started 2026-12-11T00:15:12.729Z · ended 2026-12-11T00:55:54.456Z · git 19aff4c550 → 19aff4c550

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
| 1 | bucket:sync:paths:dry | ok | 9s |  |
| 2 | bucket:sync:paths parliament/votes | ok | 6s |  |
| 3 | bucket:sync:paths parliament/votes/derived/hub_stats.json | ok | 3s |  |
| 4 | bucket:sync:paths macro.json | ok | 2s |  |
| 5 | bucket:sync:paths macro_fdi.json | ok | 2s |  |
| 6 | bucket:sync:paths macro_peers.json | ok | 2s |  |
| 7 | bucket:sync:paths cofog.json | ok | 2s |  |
| 8 | bucket:sync:paths debt-emissions.json | ok | 3s |  |
| 9 | bucket:sync:paths debt-emissions-domestic.json | ok | 2s |  |
| 10 | bucket:sync:paths administration | ok | 3s |  |
| 11 | bucket:sync:paths social/poverty_impact.json | ok | 2s |  |
| 12 | bucket:sync:paths budget | ok | 3s |  |
| 13 | bucket:sync:paths transport | ok | 3s |  |
| 14 | bucket:sync:paths data_map.json | ok | 2s |  |
| 15 | bucket:sync:paths home | ok | 3s |  |
| 16 | bucket:sync:paths governance/hub_stats.json | ok | 2s |  |
| 17 | bucket:sync:paths home/flyover.json | ok | 2s |  |
| 18 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 19 | bucket:sync:paths home/feed.json | ok | 2s |  |
| 20 | bucket:gz | ok | 7s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 21 | db:load:place-dim:pg:cloud | ok | 12s |  |
| 22 | db:load:vaccines:pg:cloud | ok | 1m 13s |  |
| 23 | db:load:open-calls:pg:cloud | ok | 9s |  |
| 24 | db:load:zdoi:pg:cloud | ok | 3m 31s |  |
| 25 | db:load:rollcall:pg:cloud | ok | 1m 27s |  |
| 26 | db:load:rollcall-derived:pg:cloud | ok | 3m 23s |  |
| 27 | db:load:tr:pg:cloud | ok | 4m 39s |  |
| 28 | db:load:cr-nkid:pg:cloud | ok | 39s |  |
| 29 | db:load:company-founded:pg:cloud | ok | 23s |  |
| 30 | db:refresh:risk:cloud | ok | 1m 47s |  |
| 31 | db:load:tr-announced-acts:pg:cloud | ok | 13s |  |
| 32 | db:load:persons-browse:pg:cloud | ok | 1m 13s |  |
| 33 | db:load:person-search:pg:cloud | ok | 1m 22s |  |
| 34 | db:load:graph:pg:cloud | ok | 1m 21s |  |
| 35 | db:load:tr-company-place:pg:cloud | ok | 3m 23s |  |
| 36 | prices:ingest:cloud | ok | 13m 27s |  |
| 37 | myarea:alerts:cloud | ok | 1m 16s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 38 | db:check-generated | ok | 1s |  |
| 39 | db:check-cloud | ok | 2s |  |

## Findings
- ran under the pipeline lock held by session 20261210T233134Z-c013
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 40m 42s over 39 step(s).
- slower than usual: bucket › bucket:sync:paths:dry 9s vs median 6s
- slower than usual: cloud › db:load:vaccines:pg:cloud 1m 13s vs median 26s
- slower than usual: cloud › db:load:zdoi:pg:cloud 3m 31s vs median 2m 15s
- slower than usual: cloud › db:load:cr-nkid:pg:cloud 39s vs median 25s
- slower than usual: cloud › db:load:company-founded:pg:cloud 23s vs median 15s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 3m 23s vs median 56s
- slower than usual: cloud › myarea:alerts:cloud 1m 16s vs median 30s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261211T001512Z-1c02
```
