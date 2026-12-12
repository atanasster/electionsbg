# Pipeline publish run — 20261212T010656Z-3ea9
Started 2026-12-12T01:06:56.438Z · ended 2026-12-12T02:23:54.680Z · git e9da873da3 → e9da873da3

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
| 1 | bucket:sync:paths:dry | ok | 8s |  |
| 2 | bucket:sync:paths parliament/votes | ok | 5s |  |
| 3 | bucket:sync:paths parliament/votes/derived/hub_stats.json | ok | 3s |  |
| 4 | bucket:sync:paths macro.json | ok | 3s |  |
| 5 | bucket:sync:paths macro_fdi.json | ok | 2s |  |
| 6 | bucket:sync:paths macro_peers.json | ok | 3s |  |
| 7 | bucket:sync:paths cofog.json | ok | 3s |  |
| 8 | bucket:sync:paths debt-emissions.json | ok | 3s |  |
| 9 | bucket:sync:paths debt-emissions-domestic.json | ok | 2s |  |
| 10 | bucket:sync:paths administration | ok | 2s |  |
| 11 | bucket:sync:paths social/poverty_impact.json | ok | 3s |  |
| 12 | bucket:sync:paths data_map.json | ok | 2s |  |
| 13 | bucket:sync:paths home | ok | 3s |  |
| 14 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 15 | bucket:sync:paths home/flyover.json | ok | 2s |  |
| 16 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 17 | bucket:sync:paths home/feed.json | ok | 3s |  |
| 18 | bucket:sync:paths procurement/roads.json | ok | 3s |  |
| 19 | bucket:sync:paths procurement/derived/mp_party.json | ok | 2s |  |
| 20 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 2s |  |
| 21 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 2s |  |
| 22 | bucket:sync:paths culture/derived/hub_stats.json | ok | 3s |  |
| 23 | bucket:sync:paths roads/derived/hub_stats.json | ok | 3s |  |
| 24 | bucket:sync:paths water/flood_maintenance.json | ok | 3s |  |
| 25 | bucket:sync:paths water/derived/hub_stats.json | ok | 2s |  |
| 26 | bucket:sync:paths transport/derived/hub_stats.json | ok | 2s |  |
| 27 | bucket:sync:paths education/derived/hub_stats.json | ok | 2s |  |
| 28 | bucket:sync:paths health/derived/hub_stats.json | ok | 3s |  |
| 29 | bucket:sync:paths home/hub_stats.json | ok | 2s |  |
| 30 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 3s |  |
| 31 | bucket:gz | ok | 5s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 32 | db:load:place-dim:pg:cloud | ok | 4s |  |
| 33 | db:load:pg:cloud | ok | 16m 09s |  |
| 34 | db:load:tenders:pg:cloud | ok | 7m 49s |  |
| 35 | db:load:tender-dossier:pg:cloud --incremental | ok | 6m 01s |  |
| 36 | db:load:subcontractors:pg:cloud | ok | 3m 28s |  |
| 37 | db:load:awarder-seats:pg:cloud | ok | 2m 29s |  |
| 38 | proc:verify-seats:cloud | ok | 2s |  |
| 39 | db:load:annexes:pg:cloud | ok | 1m 27s |  |
| 40 | db:load:procurement-scopes:pg:cloud | ok | 2m 43s |  |
| 41 | db:load:nzok-hospital-map:pg:cloud | ok | 3s |  |
| 42 | db:load:water-operator-map:pg:cloud | ok | 3s |  |
| 43 | db:load:mvr-directorate-map:pg:cloud | ok | 12s |  |
| 44 | db:load:transport-project-map:pg:cloud | ok | 6s |  |
| 45 | db:load:transport-facility-map:pg:cloud | ok | 5s |  |
| 46 | db:load:vaccines:pg:cloud | ok | 26s |  |
| 47 | db:load:open-calls:pg:cloud | ok | 6s |  |
| 48 | db:load:zdoi:pg:cloud | ok | 2m 07s |  |
| 49 | db:load:rollcall:pg:cloud | ok | 1m 10s |  |
| 50 | db:load:rollcall-derived:pg:cloud | ok | 3m 39s |  |
| 51 | db:load:tr:pg:cloud | ok | 4m 41s |  |
| 52 | db:load:cr-nkid:pg:cloud | ok | 37s |  |
| 53 | db:load:company-founded:pg:cloud | ok | 14s |  |
| 54 | db:refresh:risk:cloud | ok | 1m 53s |  |
| 55 | db:load:tr-announced-acts:pg:cloud | ok | 13s |  |
| 56 | db:load:employer-links:pg:cloud | ok | 38s |  |
| 57 | db:load:grant-links:pg:cloud | ok | 8s |  |
| 58 | db:load:persons-browse:pg:cloud | ok | 1m 08s |  |
| 59 | db:load:person-search:pg:cloud | ok | 1m 21s |  |
| 60 | db:load:graph:pg:cloud | ok | 1m 20s |  |
| 61 | db:load:agri-hub-stats:pg:cloud | ok | 1m 09s |  |
| 62 | db:load:tr-company-place:pg:cloud | ok | 56s |  |
| 63 | prices:ingest:cloud | ok | 12m 06s |  |
| 64 | myarea:alerts:cloud | ok | 47s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 65 | db:check-generated | ok | 4s |  |
| 66 | db:check-cloud | ok | 2s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 16m 58s over 66 step(s).
- slower than usual: cloud › db:load:subcontractors:pg:cloud 3m 28s vs median 2m 01s
- slower than usual: cloud › db:load:annexes:pg:cloud 1m 27s vs median 27s
- slower than usual: cloud › myarea:alerts:cloud 47s vs median 30s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261212T010656Z-3ea9
```
