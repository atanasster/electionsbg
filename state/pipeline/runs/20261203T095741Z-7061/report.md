# Pipeline publish run — 20261203T095741Z-7061
Started 2026-12-03T09:57:41.620Z · ended 2026-12-03T13:42:19.031Z · git 0cea56ecdd → 0cea56ecdd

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
| 1 | bucket:sync:paths:dry | ok | 16s |  |
| 2 | bucket:sync:paths parliament/votes | ok | 15s |  |
| 3 | bucket:sync:paths parliament/votes/derived/hub_stats.json | ok | 3s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 3s |  |
| 5 | bucket:sync:paths macro.json | ok | 3s |  |
| 6 | bucket:sync:paths macro_fdi.json | ok | 3s |  |
| 7 | bucket:sync:paths macro_peers.json | ok | 3s |  |
| 8 | bucket:sync:paths cofog.json | ok | 2s |  |
| 9 | bucket:sync:paths debt-emissions.json | ok | 3s |  |
| 10 | bucket:sync:paths debt-emissions-domestic.json | ok | 2s |  |
| 11 | bucket:sync:paths administration | ok | 3s |  |
| 12 | bucket:sync:paths social/poverty_impact.json | ok | 2s |  |
| 13 | bucket:sync:paths tourism | ok | 3s |  |
| 14 | bucket:sync:paths data_map.json | ok | 2s |  |
| 15 | bucket:sync:paths home | ok | 4s |  |
| 16 | bucket:sync:paths roads/derived/hub_stats.json | ok | 2s |  |
| 17 | bucket:sync:paths transport/derived/hub_stats.json | ok | 3s |  |
| 18 | bucket:sync:paths education/derived/hub_stats.json | ok | 3s |  |
| 19 | bucket:sync:paths health/derived/hub_stats.json | ok | 3s |  |
| 20 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 21 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 22 | bucket:sync:paths home/hub_stats.json | ok | 2s |  |
| 23 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 24 | bucket:sync:paths home/feed.json | ok | 3s |  |
| 25 | bucket:sync:paths procurement/roads.json | ok | 3s |  |
| 26 | bucket:sync:paths procurement/derived/mp_party.json | ok | 3s |  |
| 27 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 3s |  |
| 28 | bucket:sync:paths culture/derived/hub_stats.json | ok | 3s |  |
| 29 | bucket:sync:paths culture/derived/fund_sources.json | ok | 3s |  |
| 30 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 3s |  |
| 31 | bucket:sync:paths water/derived/hub_stats.json | ok | 2s |  |
| 32 | bucket:sync:paths water/flood_maintenance.json | ok | 3s |  |
| 33 | bucket:sync:paths budget | ok | 16s |  |
| 34 | bucket:sync:paths culture | ok | 3s |  |
| 35 | bucket:gz | ok | 2m 18s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 36 | db:load:place-dim:pg:cloud | ok | 5s |  |
| 37 | db:load:pg:cloud | ok | 26m 44s |  |
| 38 | db:load:tenders:pg:cloud | ok | 16m 00s |  |
| 39 | db:load:tender-dossier:pg:cloud --incremental | ok | 1h 17m 47s |  |
| 40 | db:load:subcontractors:pg:cloud | ok | 2m 01s |  |
| 41 | db:load:awarder-seats:pg:cloud | ok | 3m 06s |  |
| 42 | proc:verify-seats:cloud | ok | 2s |  |
| 43 | db:load:annexes:pg:cloud | ok | 1m 02s |  |
| 44 | db:load:procurement-scopes:pg:cloud | ok | 2m 48s |  |
| 45 | db:load:nzok-hospital-map:pg:cloud | ok | 4s |  |
| 46 | db:load:water-operator-map:pg:cloud | ok | 3s |  |
| 47 | db:load:mvr-directorate-map:pg:cloud | ok | 13s |  |
| 48 | db:load:transport-project-map:pg:cloud | ok | 6s |  |
| 49 | db:load:transport-facility-map:pg:cloud | ok | 5s |  |
| 50 | db:load:ted:pg:cloud | ok | 41s |  |
| 51 | db:load:adfi:pg:cloud | ok | 6s |  |
| 52 | kzk:appeals:cloud --year 2026 | ok | 1m 22s |  |
| 53 | db:load:funds:pg:cloud --full | ok | 2m 31s |  |
| 54 | db:load:funds-fit:pg:cloud | ok | 10s |  |
| 55 | db:load:clean-delivery:pg:cloud | ok | 14s |  |
| 56 | db:load:budget:pg:cloud | ok | 28s |  |
| 57 | db:load:budget-muni:pg:cloud | ok | 24s |  |
| 58 | db:load:budget-hub:pg:cloud | ok | 4s |  |
| 59 | db:load:budget-named:pg:cloud | ok | 7s |  |
| 60 | db:load:budget-decrees:pg:cloud | ok | 33s |  |
| 61 | db:load:vaccines:pg:cloud | ok | 42s |  |
| 62 | db:load:zdoi:pg:cloud | ok | 2m 04s |  |
| 63 | db:load:rollcall:pg:cloud | ok | 13m 23s |  |
| 64 | db:load:rollcall-derived:pg:cloud | ok | 4m 02s |  |
| 65 | db:load:tr:pg:cloud | ok | 25m 52s |  |
| 66 | db:load:cr-nkid:pg:cloud | ok | 38s |  |
| 67 | db:load:company-founded:pg:cloud | ok | 17s |  |
| 68 | db:refresh:risk:cloud | ok | 2m 00s |  |
| 69 | db:load:tr-announced-acts:pg:cloud | ok | 16s |  |
| 70 | db:load:employer-links:pg:cloud | ok | 36s |  |
| 71 | db:load:grant-links:pg:cloud | ok | 9s |  |
| 72 | db:load:council:pg:cloud | ok | 30s |  |
| 73 | db:load:persons-browse:pg:cloud | ok | 1m 35s |  |
| 74 | db:load:person-search:pg:cloud | ok | 1m 30s |  |
| 75 | db:load:graph:pg:cloud | ok | 1m 50s |  |
| 76 | db:load:agri-hub-stats:pg:cloud | ok | 1m 20s |  |
| 77 | db:load:tr-company-place:pg:cloud | ok | 1m 00s |  |
| 78 | prices:ingest:cloud | ok | 25m 09s |  |
| 79 | myarea:alerts:cloud | ok | 25s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 80 | db:check-generated | ok | 2s |  |
| 81 | db:check-cloud | ok | 2s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run kzk:appeals:cloud --year 2026 → pnpm run db:load:funds:pg:cloud --full → pnpm run db:load:funds-fit:pg:cloud → pnpm run db:load:clean-delivery:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run db:load:council:pg:cloud → pnpm run myarea:alerts:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:adfi:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:adfi:pg:cloud → pnpm run kzk:appeals:cloud --year 2026 → pnpm run db:load:funds:pg:cloud --full → pnpm run db:load:funds-fit:pg:cloud → pnpm run db:load:clean-delivery:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 3h 44m 37s over 81 step(s).
- slower than usual: bucket › bucket:sync:paths budget 16s vs median 5s
- slower than usual: cloud › db:load:pg:cloud 26m 44s vs median 12m 22s
- slower than usual: cloud › db:load:awarder-seats:pg:cloud 3m 06s vs median 1m 53s
- slower than usual: cloud › db:load:annexes:pg:cloud 1m 02s vs median 20s
- slower than usual: cloud › db:load:ted:pg:cloud 41s vs median 9s
- slower than usual: cloud › kzk:appeals:cloud --year 2026 1m 22s vs median 46s
- slower than usual: cloud › db:load:funds:pg:cloud --full 2m 31s vs median 1m 08s
- slower than usual: cloud › db:load:funds-fit:pg:cloud 10s vs median 6s
- slower than usual: cloud › db:load:budget:pg:cloud 28s vs median 9s
- slower than usual: cloud › db:load:budget-muni:pg:cloud 24s vs median 6s
- slower than usual: cloud › db:load:budget-decrees:pg:cloud 33s vs median 13s
- slower than usual: cloud › db:load:vaccines:pg:cloud 42s vs median 25s
- slower than usual: cloud › db:load:rollcall:pg:cloud 13m 23s vs median 3m 18s
- slower than usual: cloud › db:load:tr:pg:cloud 25m 52s vs median 15m 59s
- slower than usual: cloud › db:load:cr-nkid:pg:cloud 38s vs median 12s
- slower than usual: cloud › db:load:grant-links:pg:cloud 9s vs median 5s
- slower than usual: cloud › db:load:council:pg:cloud 30s vs median 13s
- slower than usual: cloud › db:load:graph:pg:cloud 1m 50s vs median 1m 01s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 1m 00s vs median 39s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261203T095741Z-7061
```
