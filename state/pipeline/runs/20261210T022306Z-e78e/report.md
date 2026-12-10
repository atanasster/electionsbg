# Pipeline publish run — 20261210T022306Z-e78e
Started 2026-12-10T02:23:06.979Z · ended 2026-12-10T03:45:37.965Z · git b7fa0aeb84 → b7fa0aeb84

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
| 2 | bucket:sync:paths parliament/votes | ok | 7s |  |
| 3 | bucket:sync:paths parliament/votes/derived/hub_stats.json | ok | 3s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 3s |  |
| 5 | bucket:sync:paths financing | ok | 4s |  |
| 6 | bucket:sync:paths data_map.json | ok | 3s |  |
| 7 | bucket:sync:paths home | ok | 4s |  |
| 8 | bucket:sync:paths roads/derived/hub_stats.json | ok | 3s |  |
| 9 | bucket:sync:paths water/flood_maintenance.json | ok | 3s |  |
| 10 | bucket:sync:paths water/derived/hub_stats.json | ok | 3s |  |
| 11 | bucket:sync:paths transport/derived/hub_stats.json | ok | 2s |  |
| 12 | bucket:sync:paths education/derived/hub_stats.json | ok | 3s |  |
| 13 | bucket:sync:paths health/derived/hub_stats.json | ok | 3s |  |
| 14 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 15 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 16 | bucket:sync:paths home/hub_stats.json | ok | 3s |  |
| 17 | bucket:sync:paths home/feed.json | ok | 3s |  |
| 18 | bucket:sync:paths culture | ok | 4s |  |
| 19 | bucket:sync:paths budget | ok | 16s |  |
| 20 | bucket:sync:paths home/price_events.json | ok | 3s |  |
| 21 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 3s |  |
| 22 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 3s |  |
| 23 | bucket:sync:paths data-changes.json | ok | 4s |  |
| 24 | bucket:sync:paths culture/derived/hub_stats.json | ok | 3s |  |
| 25 | bucket:gz | ok | 5s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 26 | db:load:place-dim:pg:cloud | ok | 4s |  |
| 27 | db:load:pg:cloud | ok | 12m 33s |  |
| 28 | db:load:tenders:pg:cloud | ok | 7m 42s |  |
| 29 | db:load:awarder-seats:pg:cloud | ok | 1m 53s |  |
| 30 | proc:verify-seats:cloud | ok | 2s |  |
| 31 | db:load:annexes:pg:cloud | ok | 37s |  |
| 32 | db:load:procurement-scopes:pg:cloud | ok | 2m 30s |  |
| 33 | db:load:nzok-hospital-map:pg:cloud | ok | 3s |  |
| 34 | db:load:water-operator-map:pg:cloud | ok | 3s |  |
| 35 | db:load:mvr-directorate-map:pg:cloud | ok | 12s |  |
| 36 | db:load:transport-project-map:pg:cloud | ok | 6s |  |
| 37 | db:load:transport-facility-map:pg:cloud | ok | 5s |  |
| 38 | db:load:ted:pg:cloud | ok | 20s |  |
| 39 | db:load:adfi:pg:cloud | ok | 8s |  |
| 40 | kzk:appeals:cloud --year 2026 | ok | 1m 17s |  |
| 41 | db:load:kzk-decisions:pg:cloud | ok | 9s |  |
| 42 | kzk:rejoin:cloud --apply | ok | 2m 07s |  |
| 43 | db:load:funds:pg:cloud --full | ok | 2m 28s |  |
| 44 | db:load:funds-fit:pg:cloud | ok | 10s |  |
| 45 | db:load:clean-delivery:pg:cloud | ok | 15s |  |
| 46 | db:load:budget:pg:cloud | ok | 28s |  |
| 47 | db:load:budget-muni:pg:cloud | ok | 20s |  |
| 48 | db:load:budget-hub:pg:cloud | ok | 4s |  |
| 49 | db:load:budget-named:pg:cloud | ok | 5s |  |
| 50 | db:load:budget-decrees:pg:cloud | ok | 13s |  |
| 51 | db:load:vaccines:pg:cloud | ok | 26s |  |
| 52 | db:load:open-calls:pg:cloud | ok | 6s |  |
| 53 | db:load:zdoi:pg:cloud | ok | 2m 15s |  |
| 54 | db:load:rollcall:pg:cloud | ok | 1m 34s |  |
| 55 | db:load:rollcall-derived:pg:cloud | ok | 3m 19s |  |
| 56 | db:load:tr:pg:cloud | ok | 12m 14s |  |
| 57 | db:load:cr-nkid:pg:cloud | ok | 36s |  |
| 58 | db:load:company-founded:pg:cloud | ok | 14s |  |
| 59 | db:refresh:risk:cloud | ok | 1m 43s |  |
| 60 | db:load:tr-announced-acts:pg:cloud | ok | 12s |  |
| 61 | db:load:employer-links:pg:cloud | ok | 36s |  |
| 62 | db:load:grant-links:pg:cloud | ok | 7s |  |
| 63 | db:load:council:pg:cloud | ok | 27s |  |
| 64 | db:load:persons-browse:pg:cloud | ok | 59s |  |
| 65 | db:load:person-search:pg:cloud | ok | 1m 20s |  |
| 66 | db:load:graph:pg:cloud | ok | 1m 19s |  |
| 67 | db:load:agri-hub-stats:pg:cloud | ok | 57s |  |
| 68 | db:load:tr-company-place:pg:cloud | ok | 53s |  |
| 69 | prices:ingest:cloud | ok | 16m 21s |  |
| 70 | myarea:alerts:cloud | ok | 1m 01s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 71 | db:check-generated | ok | 3s |  |
| 72 | db:check-cloud | ok | 2s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run kzk:appeals:cloud --year 2026 → pnpm run db:load:kzk-decisions:pg:cloud → pnpm run kzk:rejoin:cloud --apply → pnpm run db:load:funds:pg:cloud --full → pnpm run db:load:funds-fit:pg:cloud → pnpm run db:load:clean-delivery:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run myarea:alerts:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:adfi:pg:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:adfi:pg:cloud → pnpm run kzk:appeals:cloud --year 2026 → pnpm run db:load:kzk-decisions:pg:cloud → pnpm run kzk:rejoin:cloud --apply → pnpm run db:load:funds:pg:cloud --full → pnpm run db:load:funds-fit:pg:cloud → pnpm run db:load:clean-delivery:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 22m 31s over 72 step(s).
- slower than usual: bucket › bucket:sync:paths:dry 16s vs median 6s
- slower than usual: bucket › bucket:sync:paths budget 16s vs median 6s
- slower than usual: cloud › db:load:ted:pg:cloud 20s vs median 10s
- slower than usual: cloud › kzk:appeals:cloud --year 2026 1m 17s vs median 48s
- slower than usual: cloud › db:load:funds:pg:cloud --full 2m 28s vs median 1m 08s
- slower than usual: cloud › db:load:funds-fit:pg:cloud 10s vs median 6s
- slower than usual: cloud › db:load:budget:pg:cloud 28s vs median 9s
- slower than usual: cloud › db:load:budget-muni:pg:cloud 20s vs median 6s
- slower than usual: cloud › db:load:cr-nkid:pg:cloud 36s vs median 14s
- slower than usual: cloud › db:load:council:pg:cloud 27s vs median 14s
- slower than usual: cloud › myarea:alerts:cloud 1m 01s vs median 27s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261210T022306Z-e78e
```
