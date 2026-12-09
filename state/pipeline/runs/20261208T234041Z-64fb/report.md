# Pipeline publish run — 20261208T234041Z-64fb
Started 2026-12-08T23:40:41.014Z · ended 2026-12-09T01:20:37.139Z · git 1c560101cd → 1c560101cd

## Verdict
**CLEAN** (exit 0) — 3 unit(s): 3 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 1 step(s) ran 4× or more over their median:
- cloud › db:load:annexes:pg:cloud: 2m 44s vs median 23s (7×)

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
| 2 | bucket:sync:paths security | ok | 3s |  |
| 3 | bucket:sync:paths data_map.json | ok | 2s |  |
| 4 | bucket:sync:paths procurement/roads.json | ok | 3s |  |
| 5 | bucket:sync:paths procurement/derived/mp_party.json | ok | 3s |  |
| 6 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 3s |  |
| 7 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 3s |  |
| 8 | bucket:sync:paths home | ok | 4s |  |
| 9 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 10 | bucket:sync:paths home/flyover.json | ok | 2s |  |
| 11 | bucket:sync:paths home/hub_stats.json | ok | 2s |  |
| 12 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 2s |  |
| 13 | bucket:sync:paths macro.json | ok | 3s |  |
| 14 | bucket:sync:paths macro_fdi.json | ok | 2s |  |
| 15 | bucket:sync:paths macro_peers.json | ok | 3s |  |
| 16 | bucket:sync:paths cofog.json | ok | 2s |  |
| 17 | bucket:sync:paths debt-emissions.json | ok | 2s |  |
| 18 | bucket:sync:paths debt-emissions-domestic.json | ok | 2s |  |
| 19 | bucket:sync:paths administration | ok | 2s |  |
| 20 | bucket:sync:paths social/poverty_impact.json | ok | 2s |  |
| 21 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 22 | bucket:sync:paths home/feed.json | ok | 3s |  |
| 23 | bucket:gz | ok | 2m 58s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 24 | db:load:place-dim:pg:cloud | ok | 4s |  |
| 25 | db:load:pg:cloud | ok | 13m 26s |  |
| 26 | db:load:tenders:pg:cloud | ok | 10m 16s |  |
| 27 | db:load:awarder-seats:pg:cloud | ok | 1m 54s |  |
| 28 | proc:verify-seats:cloud | ok | 2s |  |
| 29 | db:load:annexes:pg:cloud | ok | 2m 44s |  |
| 30 | db:load:procurement-scopes:pg:cloud | ok | 2m 37s |  |
| 31 | db:load:nzok-hospital-map:pg:cloud | ok | 5s |  |
| 32 | db:load:water-operator-map:pg:cloud | ok | 4s |  |
| 33 | db:load:mvr-directorate-map:pg:cloud | ok | 14s |  |
| 34 | db:load:transport-project-map:pg:cloud | ok | 6s |  |
| 35 | db:load:transport-facility-map:pg:cloud | ok | 5s |  |
| 36 | db:load:ted:pg:cloud | ok | 25s |  |
| 37 | db:load:vaccines:pg:cloud | ok | 29s |  |
| 38 | db:load:open-calls:pg:cloud | ok | 7s |  |
| 39 | db:load:zdoi:pg:cloud | ok | 4m 24s |  |
| 40 | db:load:magistrates:pg:cloud | ok | 21s |  |
| 41 | db:load:judicial-bodies:pg:cloud | ok | 4s |  |
| 42 | db:load:tr-name-fold-people:pg:cloud | ok | 9s |  |
| 43 | db:load:declarations:pg:cloud | ok | 2m 09s |  |
| 44 | db:resolve:persons:cloud | ok | 7m 59s |  |
| 45 | db:load:declarations:pg:cloud --resolve | ok | 5m 24s |  |
| 46 | db:load:company-politicians:pg:cloud | ok | 2m 10s |  |
| 47 | db:load:employer-links:pg:cloud | ok | 36s |  |
| 48 | db:load:grant-links:pg:cloud | ok | 8s |  |
| 49 | db:load:official-candidate-links:pg:cloud | ok | 5s |  |
| 50 | db:load:person-elections:pg:cloud | ok | 3m 45s |  |
| 51 | db:load:council:pg:cloud | ok | 26s |  |
| 52 | db:load:persons-browse:pg:cloud | ok | 56s |  |
| 53 | db:load:person-search:pg:cloud | ok | 1m 22s |  |
| 54 | db:load:graph:pg:cloud | ok | 1m 16s |  |
| 55 | db:load:agri-hub-stats:pg:cloud | ok | 1m 04s |  |
| 56 | db:load:tr-company-place:pg:cloud | ok | 57s |  |
| 57 | person:slugs:cloud | ok | 11s |  |
| 58 | data:local-person-refresh:cloud | ok | 1m 04s |  |
| 59 | prices:ingest:cloud | ok | 27m 36s |  |
| 60 | myarea:alerts:cloud | ok | 48s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 61 | db:check-generated | ok | 994ms |  |
| 62 | db:check-cloud | ok | 22s |  |

## Findings
- ran under the pipeline lock held by session 20261208T233152Z-edb3
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:magistrates:pg:cloud → pnpm run db:load:judicial-bodies:pg:cloud → pnpm run db:load:tr-name-fold-people:pg:cloud → pnpm run db:load:declarations:pg:cloud → pnpm run db:resolve:persons:cloud → pnpm run db:load:declarations:pg:cloud --resolve → pnpm run db:load:company-politicians:pg:cloud → pnpm run db:load:official-candidate-links:pg:cloud → pnpm run db:load:person-elections:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run person:slugs:cloud → pnpm run data:local-person-refresh:cloud → pnpm run myarea:alerts:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:magistrates:pg:cloud → pnpm run db:load:judicial-bodies:pg:cloud → pnpm run db:load:tr-name-fold-people:pg:cloud → pnpm run db:load:declarations:pg:cloud → pnpm run db:resolve:persons:cloud → pnpm run db:load:declarations:pg:cloud --resolve → pnpm run db:load:company-politicians:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:official-candidate-links:pg:cloud → pnpm run db:load:person-elections:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run person:slugs:cloud → pnpm run data:local-person-refresh:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 39m 56s over 62 step(s).
- slower than usual: cloud › db:load:annexes:pg:cloud 2m 44s vs median 23s
- slower than usual: cloud › db:load:ted:pg:cloud 25s vs median 9s
- slower than usual: cloud › db:load:zdoi:pg:cloud 4m 24s vs median 2m 10s
- slower than usual: cloud › db:load:declarations:pg:cloud 2m 09s vs median 41s
- slower than usual: cloud › db:load:person-elections:pg:cloud 3m 45s vs median 1m 17s
- slower than usual: cloud › db:load:council:pg:cloud 26s vs median 14s
- slower than usual: cloud › data:local-person-refresh:cloud 1m 04s vs median 26s
- slower than usual: cloud › myarea:alerts:cloud 48s vs median 26s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261208T234041Z-64fb
```
