# Pipeline publish run — 20261214T032212Z-b1cc
Started 2026-12-14T03:22:12.797Z · ended 2026-12-14T03:37:34.343Z · git 554620e03b → 554620e03b

## Verdict
**CLEAN** (exit 0) — 3 unit(s): 3 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 1 step(s) ran 4× or more over their median:
- cloud › db:load:tr-company-place:pg:cloud: 7m 31s vs median 1m 00s (8×)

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
| 1 | bucket:sync:paths:dry | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 2 | bucket:sync:paths procurement/roads.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 6 | bucket:sync:paths roads/derived/hub_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 7 | bucket:sync:paths water/flood_maintenance.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 8 | bucket:sync:paths water/derived/hub_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 9 | bucket:sync:paths transport/derived/hub_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 10 | bucket:sync:paths education/derived/hub_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 11 | bucket:sync:paths health/derived/hub_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 12 | bucket:sync:paths culture/derived/hub_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 13 | bucket:sync:paths culture/derived/fund_sources.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 14 | bucket:sync:paths governance/declarations_hub_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 15 | bucket:sync:paths governance/hub_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 16 | bucket:sync:paths home/flyover.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 17 | bucket:sync:paths home/hub_stats.json | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 18 | bucket:gz | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 19 | db:load:pg:cloud | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 20 | db:load:tenders:pg:cloud | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 21 | db:load:awarder-seats:pg:cloud | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 22 | proc:verify-seats:cloud | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 23 | db:load:annexes:pg:cloud | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 24 | db:load:procurement-scopes:pg:cloud | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 25 | db:load:nzok-hospital-map:pg:cloud | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 26 | db:load:water-operator-map:pg:cloud | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 27 | db:load:mvr-directorate-map:pg:cloud | skipped | 0ms | --start-at db:load:transport-project-map:pg:cloud (done in 20261214T024313Z-847c) |
| 28 | db:load:transport-project-map:pg:cloud | ok | 13s |  |
| 29 | db:load:transport-facility-map:pg:cloud | ok | 7s |  |
| 30 | db:load:ted:pg:cloud | ok | 1m 12s |  |
| 31 | db:load:employer-links:pg:cloud | ok | 41s |  |
| 32 | db:load:grant-links:pg:cloud | ok | 9s |  |
| 33 | db:load:persons-browse:pg:cloud | ok | 1m 11s |  |
| 34 | db:load:person-search:pg:cloud | ok | 1m 28s |  |
| 35 | db:load:graph:pg:cloud | ok | 1m 35s |  |
| 36 | db:load:agri-hub-stats:pg:cloud | ok | 1m 05s |  |
| 37 | db:load:tr-company-place:pg:cloud | ok | 7m 31s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 38 | db:check-generated | ok | 3s |  |
| 39 | db:check-cloud | ok | 5s |  |

## Findings
- resumed publish 20261214T024313Z-847c at db:load:transport-project-map:pg:cloud
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:ted:pg:cloud; run as pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud

## Timings vs median
Sum of step durations: 15m 21s over 12 step(s).
- slower than usual: cloud › db:load:transport-project-map:pg:cloud 13s vs median 5s
- slower than usual: cloud › db:load:ted:pg:cloud 1m 12s vs median 12s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 7m 31s vs median 1m 00s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261214T032212Z-b1cc
```
