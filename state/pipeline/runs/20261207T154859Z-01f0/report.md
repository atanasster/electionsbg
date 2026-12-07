# Pipeline publish run — 20261207T154859Z-01f0
Started 2026-12-07T15:48:59.036Z · ended 2026-12-07T15:49:06.680Z · git 2a6b598446 → 2a6b598446

## Verdict
**DEGRADED** (exit 0) — 3 unit(s): 2 ok · 1 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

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
| 1 | bucket:sync:paths:dry | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 2 | bucket:sync:paths procurement/roads.json | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 6 | bucket:sync:paths roads/derived/hub_stats.json | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 7 | bucket:sync:paths water/flood_maintenance.json | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 8 | bucket:sync:paths water/derived/hub_stats.json | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 9 | bucket:sync:paths transport/derived/hub_stats.json | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 10 | bucket:sync:paths education/derived/hub_stats.json | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 11 | bucket:sync:paths health/derived/hub_stats.json | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 12 | bucket:gz | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 13 | db:load:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 14 | db:load:tenders:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 15 | db:load:awarder-seats:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 16 | proc:verify-seats:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 17 | db:load:annexes:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 18 | db:load:procurement-scopes:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 19 | db:load:nzok-hospital-map:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 20 | db:load:water-operator-map:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 21 | db:load:mvr-directorate-map:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 22 | db:load:transport-project-map:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 23 | db:load:transport-facility-map:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 24 | db:load:employer-links:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 25 | db:load:grant-links:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 26 | db:load:persons-browse:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 27 | db:load:person-search:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 28 | db:load:graph:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 29 | db:load:agri-hub-stats:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 30 | db:load:tr-company-place:pg:cloud | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |

### verify — partial
Why: db:check-cloud found drift — read logs/pipeline/20261207T154859Z-01f0/032-db_check-cloud.log

| # | step | status | time | note |
|---|---|---|---|---|
| 31 | db:check-generated | skipped | 0ms | --start-at db:check-cloud (done in 20261207T150356Z-d066) |
| 32 | db:check-cloud | ok | 8s |  |

## Findings
- resumed publish 20261207T150356Z-d066 at db:check-cloud
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud; run as pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud
- db:check-cloud exited 1: it found something — read logs/pipeline/20261207T154859Z-01f0/032-db_check-cloud.log and act on what it names

## Timings vs median
Sum of step durations: 8s over 1 step(s).
No step ran more than 1.5× its median.

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261207T154859Z-01f0
```
