# Pipeline publish run — 20261205T061212Z-ceed
Started 2026-12-05T06:12:12.828Z · ended 2026-12-05T07:19:52.157Z · git 5c11c84bc8 → 5c11c84bc8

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
| 1 | bucket:sync:paths:dry | ok | 7s |  |
| 2 | bucket:sync:paths procurement/roads.json | ok | 4s |  |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | ok | 4s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 3s |  |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 3s |  |
| 6 | bucket:sync:paths culture/derived/hub_stats.json | ok | 3s |  |
| 7 | bucket:sync:paths roads/derived/hub_stats.json | ok | 4s |  |
| 8 | bucket:sync:paths water/flood_maintenance.json | ok | 3s |  |
| 9 | bucket:sync:paths water/derived/hub_stats.json | ok | 4s |  |
| 10 | bucket:sync:paths transport/derived/hub_stats.json | ok | 3s |  |
| 11 | bucket:sync:paths education/derived/hub_stats.json | ok | 2s |  |
| 12 | bucket:sync:paths health/derived/hub_stats.json | ok | 2s |  |
| 13 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 14 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 15 | bucket:sync:paths home/hub_stats.json | ok | 2s |  |
| 16 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 3s |  |
| 17 | bucket:sync:paths data-changes.json | ok | 3s |  |
| 18 | bucket:sync:paths budget | ok | 5s |  |
| 19 | bucket:sync:paths data_map.json | ok | 3s |  |
| 20 | bucket:sync:paths home | ok | 3s |  |
| 21 | bucket:gz | ok | 2m 37s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 22 | db:load:place-dim:pg:cloud | ok | 4s |  |
| 23 | db:load:pg:cloud | ok | 15m 25s |  |
| 24 | db:load:tenders:pg:cloud | ok | 11m 40s |  |
| 25 | db:load:tender-dossier:pg:cloud --incremental | ok | 18m 36s |  |
| 26 | db:load:subcontractors:pg:cloud | ok | 2m 01s |  |
| 27 | db:load:awarder-seats:pg:cloud | ok | 2m 51s |  |
| 28 | proc:verify-seats:cloud | ok | 2s |  |
| 29 | db:load:annexes:pg:cloud | ok | 30s |  |
| 30 | db:load:procurement-scopes:pg:cloud | ok | 2m 56s |  |
| 31 | db:load:nzok-hospital-map:pg:cloud | ok | 3s |  |
| 32 | db:load:water-operator-map:pg:cloud | ok | 3s |  |
| 33 | db:load:mvr-directorate-map:pg:cloud | ok | 12s |  |
| 34 | db:load:transport-project-map:pg:cloud | ok | 6s |  |
| 35 | db:load:transport-facility-map:pg:cloud | ok | 5s |  |
| 36 | db:load:ted:pg:cloud | ok | 19s |  |
| 37 | db:load:budget:pg:cloud | ok | 26s |  |
| 38 | db:load:budget-muni:pg:cloud | ok | 19s |  |
| 39 | db:load:budget-hub:pg:cloud | ok | 4s |  |
| 40 | db:load:budget-named:pg:cloud | ok | 5s |  |
| 41 | db:load:budget-decrees:pg:cloud | ok | 14s |  |
| 42 | db:load:employer-links:pg:cloud | ok | 46s |  |
| 43 | db:load:grant-links:pg:cloud | ok | 8s |  |
| 44 | db:load:persons-browse:pg:cloud | ok | 1m 11s |  |
| 45 | db:load:person-search:pg:cloud | ok | 1m 33s |  |
| 46 | db:load:graph:pg:cloud | ok | 1m 36s |  |
| 47 | db:load:agri-hub-stats:pg:cloud | ok | 1m 07s |  |
| 48 | db:load:tr-company-place:pg:cloud | ok | 1m 05s |  |
| 49 | myarea:alerts:cloud | ok | 28s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 50 | db:check-generated | ok | 2s |  |
| 51 | db:check-cloud | ok | 2s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 07m 39s over 51 step(s).
- slower than usual: cloud › db:load:awarder-seats:pg:cloud 2m 51s vs median 1m 53s
- slower than usual: cloud › db:load:ted:pg:cloud 19s vs median 9s
- slower than usual: cloud › db:load:budget:pg:cloud 26s vs median 9s
- slower than usual: cloud › db:load:budget-muni:pg:cloud 19s vs median 6s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261205T061212Z-ceed
```
