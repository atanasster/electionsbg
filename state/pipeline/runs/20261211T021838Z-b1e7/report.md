# Pipeline publish run — 20261211T021838Z-b1e7
Started 2026-12-11T02:18:38.530Z · ended 2026-12-11T04:30:54.614Z · git 24552f5c21 → 24552f5c21

## Verdict
**CLEAN** (exit 0) — 3 unit(s): 3 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 2 step(s) ran 4× or more over their median:
- cloud › db:load:subcontractors:pg:cloud: 57m 41s vs median 2m 01s (29×)
- cloud › db:load:annexes:pg:cloud: 3m 36s vs median 25s (9×)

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
| 1 | bucket:sync:paths:dry | ok | 5s |  |
| 2 | bucket:sync:paths procurement/roads.json | ok | 2s |  |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | ok | 2s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 2s |  |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 2s |  |
| 6 | bucket:sync:paths education | ok | 3s |  |
| 7 | bucket:sync:paths roads/derived/hub_stats.json | ok | 2s |  |
| 8 | bucket:sync:paths water/flood_maintenance.json | ok | 2s |  |
| 9 | bucket:sync:paths water/derived/hub_stats.json | ok | 2s |  |
| 10 | bucket:sync:paths transport/derived/hub_stats.json | ok | 2s |  |
| 11 | bucket:sync:paths culture/derived/hub_stats.json | ok | 2s |  |
| 12 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 3s |  |
| 13 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 14 | bucket:sync:paths home/hub_stats.json | ok | 3s |  |
| 15 | bucket:sync:paths home/flyover.json | ok | 2s |  |
| 16 | bucket:sync:paths health/derived/hub_stats.json | ok | 2s |  |
| 17 | bucket:sync:paths education/derived/hub_stats.json | ok | 2s |  |
| 18 | bucket:sync:paths data_map.json | ok | 2s |  |
| 19 | bucket:sync:paths home | ok | 2s |  |
| 20 | bucket:gz | ok | 3s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 21 | db:load:pg:cloud | ok | 14m 34s |  |
| 22 | db:load:tenders:pg:cloud | ok | 7m 54s |  |
| 23 | db:load:tender-dossier:pg:cloud --incremental | ok | 31m 35s |  |
| 24 | db:load:subcontractors:pg:cloud | ok | 57m 41s |  |
| 25 | db:load:awarder-seats:pg:cloud | ok | 2m 17s |  |
| 26 | proc:verify-seats:cloud | ok | 2s |  |
| 27 | db:load:annexes:pg:cloud | ok | 3m 36s |  |
| 28 | db:load:procurement-scopes:pg:cloud | ok | 2m 38s |  |
| 29 | db:load:nzok-hospital-map:pg:cloud | ok | 3s |  |
| 30 | db:load:water-operator-map:pg:cloud | ok | 3s |  |
| 31 | db:load:mvr-directorate-map:pg:cloud | ok | 12s |  |
| 32 | db:load:transport-project-map:pg:cloud | ok | 6s |  |
| 33 | db:load:transport-facility-map:pg:cloud | ok | 5s |  |
| 34 | db:load:ted:pg:cloud | ok | 29s |  |
| 35 | db:load:employer-links:pg:cloud | ok | 36s |  |
| 36 | db:load:grant-links:pg:cloud | ok | 7s |  |
| 37 | db:load:persons-browse:pg:cloud | ok | 1m 06s |  |
| 38 | db:load:person-search:pg:cloud | ok | 1m 19s |  |
| 39 | db:load:graph:pg:cloud | ok | 1m 21s |  |
| 40 | db:load:agri-hub-stats:pg:cloud | ok | 58s |  |
| 41 | db:load:tr-company-place:pg:cloud | ok | 3m 43s |  |
| 42 | myarea:alerts:cloud | ok | 27s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 43 | db:check-generated | ok | 2s |  |
| 44 | db:check-cloud | ok | 30s |  |
| 45 | db:check-cloud › via BG proxy | ok | 3s |  |
Warning (db:check-cloud): failed direct (upstream-down: The Cloud SQL proxy is a real failure mode. Check `nc -z 127.0.0.1 5434`; restart with `pnpm run db:proxy:cloud`.); succeeded via BG proxy mac:8118

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 2h 12m 15s over 45 step(s).
- slower than usual: cloud › db:load:subcontractors:pg:cloud 57m 41s vs median 2m 01s
- slower than usual: cloud › db:load:annexes:pg:cloud 3m 36s vs median 25s
- slower than usual: cloud › db:load:mvr-directorate-map:pg:cloud 12s vs median 8s
- slower than usual: cloud › db:load:ted:pg:cloud 29s vs median 11s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 3m 43s vs median 58s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261211T021838Z-b1e7
```
