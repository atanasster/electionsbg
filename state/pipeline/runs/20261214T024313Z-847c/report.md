# Pipeline publish run — 20261214T024313Z-847c
Started 2026-12-14T02:43:13.082Z · ended 2026-12-14T03:21:51.145Z · git a4a2248626 → a4a2248626

## Verdict
**FAILED** (exit 1) — 3 unit(s): 2 ok · 0 partial · 1 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 1 step(s) ran 4× or more over their median:
- cloud › db:load:annexes:pg:cloud: 3m 59s vs median 32s (7×)

## Failures
- **cloud › db:load:transport-project-map:pg:cloud** — error, exit 1 after 31s; class `proxy-down`. The Cloud SQL proxy dropped — `nc -z 127.0.0.1 5434`, then `pnpm run db:proxy:cloud`; nothing committed, re-run the step.
  First error: `Error: read ECONNRESET`
  Repair packet: `state/pipeline/runs/20261214T024313Z-847c/failures/028-db_load_transport-project-map_pg_cloud.md` · log `logs/pipeline/20261214T024313Z-847c/028-db_load_transport-project-map_pg_cloud.log`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### bucket — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | bucket:sync:paths:dry | ok | 463ms |  |
| 2 | bucket:sync:paths procurement/roads.json | ok | 4s |  |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | ok | 3s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 2s |  |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 2s |  |
| 6 | bucket:sync:paths roads/derived/hub_stats.json | ok | 3s |  |
| 7 | bucket:sync:paths water/flood_maintenance.json | ok | 3s |  |
| 8 | bucket:sync:paths water/derived/hub_stats.json | ok | 3s |  |
| 9 | bucket:sync:paths transport/derived/hub_stats.json | ok | 2s |  |
| 10 | bucket:sync:paths education/derived/hub_stats.json | ok | 2s |  |
| 11 | bucket:sync:paths health/derived/hub_stats.json | ok | 2s |  |
| 12 | bucket:sync:paths culture/derived/hub_stats.json | ok | 2s |  |
| 13 | bucket:sync:paths culture/derived/fund_sources.json | ok | 3s |  |
| 14 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 2s |  |
| 15 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 16 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 17 | bucket:sync:paths home/hub_stats.json | ok | 3s |  |
| 18 | bucket:gz | ok | 4s |  |

### cloud — failed

| # | step | status | time | note |
|---|---|---|---|---|
| 19 | db:load:pg:cloud | ok | 17m 32s |  |
| 20 | db:load:tenders:pg:cloud | ok | 10m 31s |  |
| 21 | db:load:awarder-seats:pg:cloud | ok | 2m 01s |  |
| 22 | proc:verify-seats:cloud | ok | 3s |  |
| 23 | db:load:annexes:pg:cloud | ok | 3m 59s |  |
| 24 | db:load:procurement-scopes:pg:cloud | ok | 2m 47s |  |
| 25 | db:load:nzok-hospital-map:pg:cloud | ok | 4s |  |
| 26 | db:load:water-operator-map:pg:cloud | ok | 3s |  |
| 27 | db:load:mvr-directorate-map:pg:cloud | ok | 13s |  |
| 28 | db:load:transport-project-map:pg:cloud | error | 31s | Error: read ECONNRESET |
| 29 | db:load:transport-facility-map:pg:cloud | skipped | 0ms | not run: db:load:transport-project-map:pg:cloud failed earlier in this publish |
| 30 | db:load:ted:pg:cloud | skipped | 0ms | not run: db:load:transport-project-map:pg:cloud failed earlier in this publish |
| 31 | db:load:employer-links:pg:cloud | skipped | 0ms | not run: db:load:transport-project-map:pg:cloud failed earlier in this publish |
| 32 | db:load:grant-links:pg:cloud | skipped | 0ms | not run: db:load:transport-project-map:pg:cloud failed earlier in this publish |
| 33 | db:load:persons-browse:pg:cloud | skipped | 0ms | not run: db:load:transport-project-map:pg:cloud failed earlier in this publish |
| 34 | db:load:person-search:pg:cloud | skipped | 0ms | not run: db:load:transport-project-map:pg:cloud failed earlier in this publish |
| 35 | db:load:graph:pg:cloud | skipped | 0ms | not run: db:load:transport-project-map:pg:cloud failed earlier in this publish |
| 36 | db:load:agri-hub-stats:pg:cloud | skipped | 0ms | not run: db:load:transport-project-map:pg:cloud failed earlier in this publish |
| 37 | db:load:tr-company-place:pg:cloud | skipped | 0ms | not run: db:load:transport-project-map:pg:cloud failed earlier in this publish |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 38 | db:check-generated | ok | 2s |  |
| 39 | db:check-cloud | ok | 4s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:ted:pg:cloud; run as pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud

## Timings vs median
Sum of step durations: 38m 38s over 30 step(s).
- slower than usual: cloud › db:load:annexes:pg:cloud 3m 59s vs median 32s
- slower than usual: cloud › db:load:transport-project-map:pg:cloud 31s vs median 5s

## Publish decision
**HELD**
- held: db:load:transport-project-map:pg:cloud failed — the manifest is left pending

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261214T024313Z-847c/failures/028-db_load_transport-project-map_pg_cloud.md
pnpm run pipeline:report --session 20261214T024313Z-847c
```
