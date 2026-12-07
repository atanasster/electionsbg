# Pipeline publish run — 20261207T150356Z-d066
Started 2026-12-07T15:03:56.718Z · ended 2026-12-07T15:48:27.213Z · git 63d27bfa78 → 63d27bfa78

## Verdict
**FAILED** (exit 1) — 3 unit(s): 2 ok · 0 partial · 1 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
- **verify › db:check-cloud** — error, exit 2 after 3s; class `unknown`. Exit 2 with no recognisable error — read the full log.
  First error: `could not read local (postgres://postgres:***@localhost:5433/electionsbg): the database system is in recovery mode`
  Repair packet: `state/pipeline/runs/20261207T150356Z-d066/failures/032-db_check-cloud.md` · log `logs/pipeline/20261207T150356Z-d066/032-db_check-cloud.log`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### bucket — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | bucket:sync:paths:dry | ok | 202ms |  |
| 2 | bucket:sync:paths procurement/roads.json | ok | 3s |  |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | ok | 2s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 3s |  |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 2s |  |
| 6 | bucket:sync:paths roads/derived/hub_stats.json | ok | 2s |  |
| 7 | bucket:sync:paths water/flood_maintenance.json | ok | 2s |  |
| 8 | bucket:sync:paths water/derived/hub_stats.json | ok | 2s |  |
| 9 | bucket:sync:paths transport/derived/hub_stats.json | ok | 2s |  |
| 10 | bucket:sync:paths education/derived/hub_stats.json | ok | 2s |  |
| 11 | bucket:sync:paths health/derived/hub_stats.json | ok | 2s |  |
| 12 | bucket:gz | ok | 2m 13s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 13 | db:load:pg:cloud | ok | 17m 13s |  |
| 14 | db:load:tenders:pg:cloud | ok | 11m 16s |  |
| 15 | db:load:awarder-seats:pg:cloud | ok | 2m 11s |  |
| 16 | proc:verify-seats:cloud | ok | 2s |  |
| 17 | db:load:annexes:pg:cloud | ok | 46s |  |
| 18 | db:load:procurement-scopes:pg:cloud | ok | 2m 57s |  |
| 19 | db:load:nzok-hospital-map:pg:cloud | ok | 3s |  |
| 20 | db:load:water-operator-map:pg:cloud | ok | 3s |  |
| 21 | db:load:mvr-directorate-map:pg:cloud | ok | 12s |  |
| 22 | db:load:transport-project-map:pg:cloud | ok | 5s |  |
| 23 | db:load:transport-facility-map:pg:cloud | ok | 4s |  |
| 24 | db:load:employer-links:pg:cloud | ok | 41s |  |
| 25 | db:load:grant-links:pg:cloud | ok | 6s |  |
| 26 | db:load:persons-browse:pg:cloud | ok | 1m 14s |  |
| 27 | db:load:person-search:pg:cloud | ok | 1m 29s |  |
| 28 | db:load:graph:pg:cloud | ok | 1m 24s |  |
| 29 | db:load:agri-hub-stats:pg:cloud | ok | 1m 06s |  |
| 30 | db:load:tr-company-place:pg:cloud | ok | 1m 00s |  |

### verify — failed

| # | step | status | time | note |
|---|---|---|---|---|
| 31 | db:check-generated | ok | 1s |  |
| 32 | db:check-cloud | error | 3s | could not read local (postgres://postgres:***@localhost:5433/electionsbg): the database system is in recovery mode |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud; run as pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud

## Timings vs median
Sum of step durations: 44m 30s over 32 step(s).
- slower than usual: cloud › db:load:annexes:pg:cloud 46s vs median 21s

## Publish decision
**HELD**
- held: db:check-cloud failed — the manifest is left pending

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261207T150356Z-d066/failures/032-db_check-cloud.md
pnpm run pipeline:report --session 20261207T150356Z-d066
```
