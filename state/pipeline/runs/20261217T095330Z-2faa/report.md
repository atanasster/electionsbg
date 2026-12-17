# Pipeline publish run — 20261217T095330Z-2faa
Started 2026-12-17T09:53:30.667Z · ended 2026-12-17T10:00:12.207Z · git ce5e3c2b95 → ce5e3c2b95

## Verdict
**FAILED** (exit 1) — 3 unit(s): 2 ok · 0 partial · 1 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
- **cloud › db:load:pg:cloud** — error, exit 1 after 4m 54s; class `lock-timeout`. A reader or another loader held the lock — retry off-peak; see CLAUDE.md on stage-merge reloads.
  First error: `severity: 'ERROR',`
  Repair packet: `state/pipeline/runs/20261217T095330Z-2faa/failures/026-db_load_pg_cloud.md` · log `logs/pipeline/20261217T095330Z-2faa/026-db_load_pg_cloud.log`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### bucket — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | bucket:sync:paths:dry | ok | 17s |  |
| 2 | bucket:sync:paths procurement/roads.json | ok | 3s |  |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | ok | 3s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 3s |  |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 3s |  |
| 6 | bucket:sync:paths education | ok | 4s |  |
| 7 | bucket:sync:paths roads/derived/hub_stats.json | ok | 3s |  |
| 8 | bucket:sync:paths water/flood_maintenance.json | ok | 3s |  |
| 9 | bucket:sync:paths water/derived/hub_stats.json | ok | 3s |  |
| 10 | bucket:sync:paths transport/derived/hub_stats.json | ok | 3s |  |
| 11 | bucket:sync:paths health/derived/hub_stats.json | ok | 3s |  |
| 12 | bucket:sync:paths culture/derived/hub_stats.json | ok | 3s |  |
| 13 | bucket:sync:paths culture/derived/fund_sources.json | ok | 2s |  |
| 14 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 3s |  |
| 15 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 16 | bucket:sync:paths home | ok | 4s |  |
| 17 | bucket:sync:paths budget | ok | 4s |  |
| 18 | bucket:sync:paths data-changes.json | ok | 4s |  |
| 19 | bucket:sync:paths education/derived/hub_stats.json | ok | 3s |  |
| 20 | bucket:sync:paths home/flyover.json | ok | 4s |  |
| 21 | bucket:sync:paths home/hub_stats.json | ok | 3s |  |
| 22 | bucket:sync:paths administration | ok | 4s |  |
| 23 | bucket:sync:paths data_map.json | ok | 4s |  |
| 24 | bucket:gz | ok | 5s |  |

### cloud — failed

| # | step | status | time | note |
|---|---|---|---|---|
| 25 | db:load:place-dim:pg:cloud | ok | 5s |  |
| 26 | db:load:pg:cloud | error | 4m 54s | severity: 'ERROR', |
| 27 | db:load:tenders:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 28 | db:load:tender-dossier:pg:cloud --incremental | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 29 | db:load:subcontractors:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 30 | db:load:awarder-seats:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 31 | proc:verify-seats:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 32 | db:load:annexes:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 33 | db:load:procurement-scopes:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 34 | db:load:nzok-hospital-map:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 35 | db:load:water-operator-map:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 36 | db:load:mvr-directorate-map:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 37 | db:load:transport-project-map:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 38 | db:load:transport-facility-map:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 39 | db:load:cprs:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 40 | db:load:ted:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 41 | db:load:adfi:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 42 | db:load:budget:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 43 | db:load:budget-muni:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 44 | db:load:budget-hub:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 45 | db:load:budget-named:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 46 | db:load:budget-decrees:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 47 | db:load:admin-services:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 48 | db:load:admin-service-requests:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 49 | db:load:employer-links:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 50 | db:load:grant-links:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 51 | db:load:persons-browse:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 52 | db:load:person-search:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 53 | db:load:graph:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 54 | db:load:agri-hub-stats:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 55 | db:load:tr-company-place:pg:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |
| 56 | myarea:alerts:cloud | skipped | 0ms | not run: db:load:pg:cloud failed earlier in this publish |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 57 | db:check-generated | ok | 2s |  |
| 58 | db:check-cloud | ok | 5s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:cprs:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:adfi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:admin-services:pg:cloud → pnpm run db:load:admin-service-requests:pg:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:cprs:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:adfi:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:admin-services:pg:cloud → pnpm run db:load:admin-service-requests:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 6m 41s over 28 step(s).
- slower than usual: bucket › bucket:sync:paths:dry 17s vs median 8s

## Publish decision
**HELD**
- held: db:load:pg:cloud failed — the manifest is left pending

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261217T095330Z-2faa/failures/026-db_load_pg_cloud.md
pnpm run pipeline:report --session 20261217T095330Z-2faa
```
