# Pipeline publish run — 20261215T021332Z-18b8
Started 2026-12-15T02:13:32.171Z · ended 2026-12-15T03:52:19.457Z · git 5670599cc6 → 5670599cc6

## Verdict
**CLEAN** (exit 0) — 3 unit(s): 3 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 2 step(s) ran 4× or more over their median:
- cloud › db:load:subcontractors:pg:cloud: 53m 06s vs median 3m 28s (15×)
- cloud › db:load:annexes:pg:cloud: 3m 38s vs median 36s (6×)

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
| 2 | bucket:sync:paths procurement/roads.json | ok | 3s |  |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | ok | 3s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 3s |  |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 3s |  |
| 6 | bucket:sync:paths culture/derived/hub_stats.json | ok | 3s |  |
| 7 | bucket:sync:paths roads/derived/hub_stats.json | ok | 3s |  |
| 8 | bucket:sync:paths water/flood_maintenance.json | ok | 3s |  |
| 9 | bucket:sync:paths water/derived/hub_stats.json | ok | 3s |  |
| 10 | bucket:sync:paths transport/derived/hub_stats.json | ok | 2s |  |
| 11 | bucket:sync:paths education/derived/hub_stats.json | ok | 2s |  |
| 12 | bucket:sync:paths health/derived/hub_stats.json | ok | 3s |  |
| 13 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 14 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 15 | bucket:sync:paths home/hub_stats.json | ok | 2s |  |
| 16 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 2s |  |
| 17 | bucket:sync:paths data_map.json | ok | 3s |  |
| 18 | bucket:sync:paths home | ok | 4s |  |
| 19 | bucket:gz | ok | 5s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 20 | db:load:pg:cloud | ok | 12m 29s |  |
| 21 | db:load:tenders:pg:cloud | ok | 7m 51s |  |
| 22 | db:load:tender-dossier:pg:cloud --incremental | ok | 5m 49s |  |
| 23 | db:load:subcontractors:pg:cloud | ok | 53m 06s |  |
| 24 | db:load:awarder-seats:pg:cloud | ok | 2m 15s |  |
| 25 | proc:verify-seats:cloud | ok | 2s |  |
| 26 | db:load:annexes:pg:cloud | ok | 3m 38s |  |
| 27 | db:load:procurement-scopes:pg:cloud | ok | 2m 50s |  |
| 28 | db:load:nzok-hospital-map:pg:cloud | ok | 3s |  |
| 29 | db:load:water-operator-map:pg:cloud | ok | 3s |  |
| 30 | db:load:mvr-directorate-map:pg:cloud | ok | 12s |  |
| 31 | db:load:transport-project-map:pg:cloud | ok | 6s |  |
| 32 | db:load:transport-facility-map:pg:cloud | ok | 4s |  |
| 33 | db:load:ted:pg:cloud | ok | 17s |  |
| 34 | db:load:employer-links:pg:cloud | ok | 37s |  |
| 35 | db:load:grant-links:pg:cloud | ok | 8s |  |
| 36 | db:load:persons-browse:pg:cloud | ok | 1m 10s |  |
| 37 | db:load:person-search:pg:cloud | ok | 1m 26s |  |
| 38 | db:load:graph:pg:cloud | ok | 1m 27s |  |
| 39 | db:load:agri-hub-stats:pg:cloud | ok | 1m 02s |  |
| 40 | db:load:tr-company-place:pg:cloud | ok | 2m 37s |  |
| 41 | myarea:alerts:cloud | ok | 35s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 42 | db:check-generated | ok | 2s |  |
| 43 | db:check-cloud | ok | 3s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 38m 47s over 43 step(s).
- slower than usual: cloud › db:load:subcontractors:pg:cloud 53m 06s vs median 3m 28s
- slower than usual: cloud › db:load:annexes:pg:cloud 3m 38s vs median 36s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 2m 37s vs median 1m 01s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261215T021332Z-18b8
```
