# Pipeline publish run — 20261202T100017Z-6a2c
Started 2026-12-02T10:00:17.682Z · ended 2026-12-02T12:18:04.112Z · git 79c56a0627 → 79c56a0627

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
| 1 | bucket:sync:paths:dry | ok | 6s |  |
| 2 | bucket:sync:paths procurement/roads.json | ok | 2s |  |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | ok | 2s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 2s |  |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 2s |  |
| 6 | bucket:sync:paths culture/derived/hub_stats.json | ok | 2s |  |
| 7 | bucket:sync:paths culture/derived/fund_sources.json | ok | 2s |  |
| 8 | bucket:sync:paths education/derived/hub_stats.json | ok | 2s |  |
| 9 | bucket:sync:paths health/derived/hub_stats.json | ok | 2s |  |
| 10 | bucket:sync:paths roads/derived/hub_stats.json | ok | 2s |  |
| 11 | bucket:sync:paths transport/derived/hub_stats.json | ok | 2s |  |
| 12 | bucket:sync:paths governance/hub_stats.json | ok | 2s |  |
| 13 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 2s |  |
| 14 | bucket:sync:paths parliament/votes | ok | 5s |  |
| 15 | bucket:sync:paths parliament/votes/derived/hub_stats.json | ok | 2s |  |
| 16 | bucket:sync:paths macro.json | ok | 2s |  |
| 17 | bucket:sync:paths macro_fdi.json | ok | 3s |  |
| 18 | bucket:sync:paths macro_peers.json | ok | 3s |  |
| 19 | bucket:sync:paths cofog.json | ok | 3s |  |
| 20 | bucket:sync:paths debt-emissions.json | ok | 2s |  |
| 21 | bucket:sync:paths debt-emissions-domestic.json | ok | 2s |  |
| 22 | bucket:sync:paths administration | ok | 3s |  |
| 23 | bucket:sync:paths social/poverty_impact.json | ok | 2s |  |
| 24 | bucket:sync:paths data_map.json | ok | 2s |  |
| 25 | bucket:sync:paths home | ok | 3s |  |
| 26 | bucket:sync:paths home/flyover.json | ok | 2s |  |
| 27 | bucket:sync:paths home/hub_stats.json | ok | 2s |  |
| 28 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 29 | bucket:sync:paths home/feed.json | ok | 2s |  |
| 30 | bucket:gz | ok | 3m 39s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 31 | db:load:place-dim:pg:cloud | ok | 4s |  |
| 32 | db:load:pg:cloud | ok | 14m 52s |  |
| 33 | db:load:tenders:pg:cloud | ok | 11m 21s |  |
| 34 | db:load:awarder-seats:pg:cloud | ok | 2m 18s |  |
| 35 | proc:verify-seats:cloud | ok | 2s |  |
| 36 | db:load:annexes:pg:cloud | ok | 38s |  |
| 37 | db:load:procurement-scopes:pg:cloud | ok | 2m 53s |  |
| 38 | db:load:nzok-hospital-map:pg:cloud | ok | 3s |  |
| 39 | db:load:water-operator-map:pg:cloud | ok | 2s |  |
| 40 | db:load:mvr-directorate-map:pg:cloud | ok | 11s |  |
| 41 | db:load:transport-project-map:pg:cloud | ok | 5s |  |
| 42 | db:load:transport-facility-map:pg:cloud | ok | 4s |  |
| 43 | db:load:ted:pg:cloud | ok | 25s |  |
| 44 | db:load:vaccines:pg:cloud | ok | 26s |  |
| 45 | db:load:zdoi:pg:cloud | ok | 2m 01s |  |
| 46 | db:load:rollcall:pg:cloud | ok | 8m 32s |  |
| 47 | db:load:rollcall-derived:pg:cloud | ok | 3m 41s |  |
| 48 | db:load:judicial-bodies:pg:cloud | ok | 4s |  |
| 49 | db:load:tr:pg:cloud | ok | 16m 12s |  |
| 50 | db:load:cr-nkid:pg:cloud | ok | 36s |  |
| 51 | db:load:company-founded:pg:cloud | ok | 15s |  |
| 52 | db:refresh:risk:cloud | ok | 2m 01s |  |
| 53 | db:load:tr-announced-acts:pg:cloud | ok | 14s |  |
| 54 | db:load:tr-name-fold-people:pg:cloud | ok | 10s |  |
| 55 | db:load:ds:pg:cloud | ok | 14s |  |
| 56 | db:load:declarations:pg:cloud | ok | 1m 26s |  |
| 57 | db:resolve:persons:cloud | ok | 8m 24s |  |
| 58 | db:load:declarations:pg:cloud --resolve | ok | 6m 19s |  |
| 59 | db:load:company-politicians:pg:cloud | ok | 2m 29s |  |
| 60 | db:load:employer-links:pg:cloud | ok | 38s |  |
| 61 | db:load:grant-links:pg:cloud | ok | 8s |  |
| 62 | db:load:official-candidate-links:pg:cloud | ok | 4s |  |
| 63 | db:load:person-elections:pg:cloud | ok | 1m 59s |  |
| 64 | db:load:council:pg:cloud | ok | 29s |  |
| 65 | db:load:persons-browse:pg:cloud | ok | 1m 37s |  |
| 66 | db:load:person-search:pg:cloud | ok | 1m 38s |  |
| 67 | db:load:graph:pg:cloud | ok | 1m 47s |  |
| 68 | db:load:agri-hub-stats:pg:cloud | ok | 1m 58s |  |
| 69 | db:load:tr-company-place:pg:cloud | ok | 1m 02s |  |
| 70 | person:slugs:cloud | ok | 6s |  |
| 71 | data:local-person-refresh:cloud | ok | 27s |  |
| 72 | prices:ingest:cloud | ok | 34m 38s |  |
| 73 | myarea:alerts:cloud | ok | 24s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 74 | db:check-generated | ok | 2s |  |
| 75 | db:check-cloud | ok | 2s |  |

## Findings
- ran under the pipeline lock held by session 20261202T073531Z-651e
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:judicial-bodies:pg:cloud → pnpm run db:load:tr-name-fold-people:pg:cloud → pnpm run db:load:ds:pg:cloud → pnpm run db:load:declarations:pg:cloud → pnpm run db:resolve:persons:cloud → pnpm run db:load:declarations:pg:cloud --resolve → pnpm run db:load:company-politicians:pg:cloud → pnpm run db:load:official-candidate-links:pg:cloud → pnpm run db:load:person-elections:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run person:slugs:cloud → pnpm run data:local-person-refresh:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:judicial-bodies:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:tr-name-fold-people:pg:cloud → pnpm run db:load:ds:pg:cloud → pnpm run db:load:declarations:pg:cloud → pnpm run db:resolve:persons:cloud → pnpm run db:load:declarations:pg:cloud --resolve → pnpm run db:load:company-politicians:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:official-candidate-links:pg:cloud → pnpm run db:load:person-elections:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run person:slugs:cloud → pnpm run data:local-person-refresh:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 2h 17m 46s over 75 step(s).
- slower than usual: cloud › db:load:annexes:pg:cloud 38s vs median 19s
- slower than usual: cloud › db:load:ted:pg:cloud 25s vs median 9s
- slower than usual: cloud › db:load:rollcall:pg:cloud 8m 32s vs median 3m 12s
- slower than usual: cloud › db:load:cr-nkid:pg:cloud 36s vs median 11s
- slower than usual: cloud › db:load:declarations:pg:cloud 1m 26s vs median 41s
- slower than usual: cloud › db:load:person-elections:pg:cloud 1m 59s vs median 1m 16s
- slower than usual: cloud › db:load:council:pg:cloud 29s vs median 13s
- slower than usual: cloud › db:load:graph:pg:cloud 1m 47s vs median 1m 01s
- slower than usual: cloud › db:load:agri-hub-stats:pg:cloud 1m 58s vs median 1m 01s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 1m 02s vs median 38s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261202T100017Z-6a2c
```
