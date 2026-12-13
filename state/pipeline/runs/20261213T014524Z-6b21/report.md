# Pipeline publish run — 20261213T014524Z-6b21
Started 2026-12-13T01:45:24.380Z · ended 2026-12-13T02:25:12.442Z · git 2ec8b51a4c → 2ec8b51a4c

## Verdict
**CLEAN** (exit 0) — 3 unit(s): 3 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 1 step(s) ran 4× or more over their median:
- cloud › db:load:annexes:pg:cloud: 4m 20s vs median 29s (9×)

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
| 2 | bucket:sync:paths procurement/roads.json | ok | 3s |  |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | ok | 3s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 2s |  |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 3s |  |
| 6 | bucket:sync:paths roads/derived/hub_stats.json | ok | 2s |  |
| 7 | bucket:sync:paths water/flood_maintenance.json | ok | 3s |  |
| 8 | bucket:sync:paths water/derived/hub_stats.json | ok | 3s |  |
| 9 | bucket:sync:paths transport/derived/hub_stats.json | ok | 3s |  |
| 10 | bucket:sync:paths education/derived/hub_stats.json | ok | 3s |  |
| 11 | bucket:sync:paths health/derived/hub_stats.json | ok | 3s |  |
| 12 | bucket:sync:paths culture/derived/hub_stats.json | ok | 2s |  |
| 13 | bucket:sync:paths culture/derived/fund_sources.json | ok | 3s |  |
| 14 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 3s |  |
| 15 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 16 | bucket:sync:paths home | ok | 4s |  |
| 17 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 18 | bucket:sync:paths home/hub_stats.json | ok | 3s |  |
| 19 | bucket:gz | ok | 4s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 20 | db:load:pg:cloud | ok | 11m 46s |  |
| 21 | db:load:tenders:pg:cloud | ok | 8m 05s |  |
| 22 | db:load:awarder-seats:pg:cloud | ok | 1m 54s |  |
| 23 | proc:verify-seats:cloud | ok | 2s |  |
| 24 | db:load:annexes:pg:cloud | ok | 4m 20s |  |
| 25 | db:load:procurement-scopes:pg:cloud | ok | 2m 46s |  |
| 26 | db:load:nzok-hospital-map:pg:cloud | ok | 3s |  |
| 27 | db:load:water-operator-map:pg:cloud | ok | 3s |  |
| 28 | db:load:mvr-directorate-map:pg:cloud | ok | 12s |  |
| 29 | db:load:transport-project-map:pg:cloud | ok | 15s |  |
| 30 | db:load:transport-facility-map:pg:cloud | ok | 5s |  |
| 31 | db:load:employer-links:pg:cloud | ok | 39s |  |
| 32 | db:load:grant-links:pg:cloud | ok | 6s |  |
| 33 | db:load:persons-browse:pg:cloud | ok | 1m 12s |  |
| 34 | db:load:person-search:pg:cloud | ok | 1m 26s |  |
| 35 | db:load:graph:pg:cloud | ok | 1m 20s |  |
| 36 | db:load:agri-hub-stats:pg:cloud | ok | 1m 03s |  |
| 37 | db:load:tr-company-place:pg:cloud | ok | 3m 30s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 38 | db:check-generated | ok | 2s |  |
| 39 | db:check-cloud | ok | 5s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud; run as pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud

## Timings vs median
Sum of step durations: 39m 48s over 39 step(s).
- slower than usual: cloud › db:load:annexes:pg:cloud 4m 20s vs median 29s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 3m 30s vs median 58s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261213T014524Z-6b21
```
