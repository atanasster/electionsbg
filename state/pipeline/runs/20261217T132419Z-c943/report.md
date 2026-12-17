# Pipeline publish run — 20261217T132419Z-c943
Started 2026-12-17T13:24:19.107Z · ended 2026-12-17T14:54:25.851Z · git 82f6cf861c → 82f6cf861c

## Verdict
**FAILED** (exit 1) — 3 unit(s): 2 ok · 0 partial · 1 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 1 step(s) ran 4× or more over their median:
- cloud › db:load:tender-dossier:pg:cloud --incremental: 1h 30m 00s vs median 12m 18s (7×)

## Failures
- **cloud › db:load:tender-dossier:pg:cloud --incremental** — timeout, exit signal after 1h 30m 00s; class `timeout`. The step exceeded its timeout and was killed — check whether it hung (no output for a long stretch) or is just slower than its budget.
  First error: `slice 10/11 — 23,815 procedure(s) published`
  Repair packet: `state/pipeline/runs/20261217T132419Z-c943/failures/028-db_load_tender-dossier_pg_cloud_--incremental.md` · log `logs/pipeline/20261217T132419Z-c943/028-db_load_tender-dossier_pg_cloud_--incremental.log`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### bucket — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | bucket:sync:paths:dry | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 2 | bucket:sync:paths procurement/roads.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 6 | bucket:sync:paths education | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 7 | bucket:sync:paths roads/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 8 | bucket:sync:paths water/flood_maintenance.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 9 | bucket:sync:paths water/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 10 | bucket:sync:paths transport/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 11 | bucket:sync:paths health/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 12 | bucket:sync:paths culture/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 13 | bucket:sync:paths culture/derived/fund_sources.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 14 | bucket:sync:paths governance/declarations_hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 15 | bucket:sync:paths governance/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 16 | bucket:sync:paths home | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 17 | bucket:sync:paths budget | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 18 | bucket:sync:paths data-changes.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 19 | bucket:sync:paths education/derived/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 20 | bucket:sync:paths home/flyover.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 21 | bucket:sync:paths home/hub_stats.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 22 | bucket:sync:paths administration | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 23 | bucket:sync:paths data_map.json | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 24 | bucket:gz | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |

### cloud — failed

| # | step | status | time | note |
|---|---|---|---|---|
| 25 | db:load:place-dim:pg:cloud | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 26 | db:load:pg:cloud | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 27 | db:load:tenders:pg:cloud | skipped | 0ms | --start-at db:load:tender-dossier:pg:cloud --incremental (done in 20261217T100043Z-b877) |
| 28 | db:load:tender-dossier:pg:cloud --incremental | timeout | 1h 30m 00s | slice 10/11 — 23,815 procedure(s) published |
| 29 | db:load:subcontractors:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 30 | db:load:awarder-seats:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 31 | proc:verify-seats:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 32 | db:load:annexes:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 33 | db:load:procurement-scopes:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 34 | db:load:nzok-hospital-map:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 35 | db:load:water-operator-map:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 36 | db:load:mvr-directorate-map:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 37 | db:load:transport-project-map:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 38 | db:load:transport-facility-map:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 39 | db:load:cprs:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 40 | db:load:ted:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 41 | db:load:adfi:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 42 | db:load:budget:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 43 | db:load:budget-muni:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 44 | db:load:budget-hub:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 45 | db:load:budget-named:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 46 | db:load:budget-decrees:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 47 | db:load:admin-services:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 48 | db:load:admin-service-requests:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 49 | db:load:employer-links:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 50 | db:load:grant-links:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 51 | db:load:persons-browse:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 52 | db:load:person-search:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 53 | db:load:graph:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 54 | db:load:agri-hub-stats:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 55 | db:load:tr-company-place:pg:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |
| 56 | myarea:alerts:cloud | skipped | 0ms | not run: db:load:tender-dossier:pg:cloud --incremental failed earlier in this publish |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 57 | db:check-generated | ok | 2s |  |
| 58 | db:check-cloud | ok | 5s |  |

## Findings
- resumed publish 20261217T100043Z-b877 at db:load:tender-dossier:pg:cloud --incremental
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:cprs:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:adfi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:admin-services:pg:cloud → pnpm run db:load:admin-service-requests:pg:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:cprs:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:adfi:pg:cloud → pnpm run db:load:budget:pg:cloud → pnpm run db:load:budget-muni:pg:cloud → pnpm run db:load:budget-hub:pg:cloud → pnpm run db:load:budget-named:pg:cloud → pnpm run db:load:budget-decrees:pg:cloud → pnpm run db:load:admin-services:pg:cloud → pnpm run db:load:admin-service-requests:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 30m 07s over 3 step(s).
- slower than usual: cloud › db:load:tender-dossier:pg:cloud --incremental 1h 30m 00s vs median 12m 18s

## Publish decision
**HELD**
- held: db:load:tender-dossier:pg:cloud --incremental failed — the manifest is left pending

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261217T132419Z-c943/failures/028-db_load_tender-dossier_pg_cloud_--incremental.md
pnpm run pipeline:report --session 20261217T132419Z-c943
```
