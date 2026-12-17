# Pipeline publish run — 20261217T151250Z-686f
Started 2026-12-17T15:12:50.101Z · ended 2026-12-17T18:01:36.941Z · git 39a35e18aa → 00ee0ee2b4

## Verdict
**CLEAN** (exit 0) — 3 unit(s): 3 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 2 step(s) ran 4× or more over their median:
- cloud › db:load:tender-dossier:pg:cloud --incremental: 1h 20m 25s vs median 12m 18s (7×)
- cloud › db:load:annexes:pg:cloud: 3m 26s vs median 37s (6×)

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
| 1 | bucket:sync:paths:dry | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 2 | bucket:sync:paths procurement/roads.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 6 | bucket:sync:paths education | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 7 | bucket:sync:paths roads/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 8 | bucket:sync:paths water/flood_maintenance.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 9 | bucket:sync:paths water/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 10 | bucket:sync:paths transport/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 11 | bucket:sync:paths health/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 12 | bucket:sync:paths culture/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 13 | bucket:sync:paths culture/derived/fund_sources.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 14 | bucket:sync:paths governance/declarations_hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 15 | bucket:sync:paths governance/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 16 | bucket:sync:paths home | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 17 | bucket:sync:paths budget | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 18 | bucket:sync:paths data-changes.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 19 | bucket:sync:paths education/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 20 | bucket:sync:paths home/flyover.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 21 | bucket:sync:paths home/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 22 | bucket:sync:paths administration | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 23 | bucket:sync:paths data_map.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 24 | bucket:gz | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 25 | db:load:place-dim:pg:cloud | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 26 | db:load:pg:cloud | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 27 | db:load:tenders:pg:cloud | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T132419Z-c943) |
| 28 | db:load:tender-dossier:pg:cloud --incremental | ok | 1h 20m 25s |  |
| 29 | db:load:subcontractors:pg:cloud | ok | 1h 05m 56s |  |
| 30 | db:load:awarder-seats:pg:cloud | ok | 2m 39s |  |
| 31 | proc:verify-seats:cloud | ok | 2s |  |
| 32 | db:load:annexes:pg:cloud | ok | 3m 26s |  |
| 33 | db:load:procurement-scopes:pg:cloud | ok | 3m 02s |  |
| 34 | db:load:nzok-hospital-map:pg:cloud | ok | 3s |  |
| 35 | db:load:water-operator-map:pg:cloud | ok | 3s |  |
| 36 | db:load:mvr-directorate-map:pg:cloud | ok | 12s |  |
| 37 | db:load:transport-project-map:pg:cloud | ok | 7s |  |
| 38 | db:load:transport-facility-map:pg:cloud | ok | 5s |  |
| 39 | db:load:cprs:pg:cloud | ok | 13s |  |
| 40 | db:load:ted:pg:cloud | ok | 23s |  |
| 41 | db:load:adfi:pg:cloud | ok | 7s |  |
| 42 | db:load:budget:pg:cloud | ok | 28s |  |
| 43 | db:load:budget-muni:pg:cloud | ok | 17s |  |
| 44 | db:load:budget-hub:pg:cloud | ok | 4s |  |
| 45 | db:load:budget-named:pg:cloud | ok | 6s |  |
| 46 | db:load:budget-decrees:pg:cloud | ok | 15s |  |
| 47 | db:load:admin-services:pg:cloud | ok | 5s |  |
| 48 | db:load:admin-service-requests:pg:cloud | ok | 5s |  |
| 49 | db:load:employer-links:pg:cloud | ok | 40s |  |
| 50 | db:load:grant-links:pg:cloud | ok | 10s |  |
| 51 | db:load:persons-browse:pg:cloud | ok | 1m 27s |  |
| 52 | db:load:person-search:pg:cloud | ok | 1m 33s |  |
| 53 | db:load:graph:pg:cloud | ok | 1m 39s |  |
| 54 | db:load:agri-hub-stats:pg:cloud | ok | 1m 17s |  |
| 55 | db:load:tr-company-place:pg:cloud | ok | 3m 16s |  |
| 56 | myarea:alerts:cloud | ok | 36s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 57 | db:check-generated | ok | 2s |  |
| 58 | db:check-cloud | ok | 5s |  |

## Findings
- resumed publish 20261217T132419Z-c943 at db:load:tender-dossier:pg:cloud --incremental
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:cprs:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:adfi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:admin-services:pg:cloud → pnpm run db:load:admin-service-requests:pg:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:cprs:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:adfi:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:admin-services:pg:cloud → pnpm run db:load:admin-service-requests:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 2h 48m 47s over 31 step(s).
- slower than usual: cloud › db:load:tender-dossier:pg:cloud --incremental 1h 20m 25s vs median 12m 18s
- slower than usual: cloud › db:load:subcontractors:pg:cloud 1h 05m 56s vs median 28m 17s
- slower than usual: cloud › db:load:annexes:pg:cloud 3m 26s vs median 37s
- slower than usual: cloud › db:load:cprs:pg:cloud 13s vs median 5s
- slower than usual: cloud › db:load:budget:pg:cloud 28s vs median 9s
- slower than usual: cloud › db:load:budget-muni:pg:cloud 17s vs median 6s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 3m 16s vs median 1m 03s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261217T151250Z-686f
```
