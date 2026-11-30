# Pipeline publish run — 20261130T090213Z-171e
Started 2026-11-30T09:02:13.863Z · ended 2026-11-30T09:06:18.021Z · git b9a9e6964a → b9a9e6964a

## Verdict
**FAILED** (exit 1) — 3 unit(s): 1 ok · 0 partial · 1 failed · 0 blocked · 0 needs operator · 1 skipped

## Failures
- **bucket › bucket:gz** — error, exit 1 after 3m 09s; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `uploaded 840/850 gzipped, 10 failed.`
  Repair packet: `state/pipeline/runs/20261130T090213Z-171e/failures/014-bucket_gz.md` · log `logs/pipeline/20261130T090213Z-171e/014-bucket_gz.log`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### bucket — failed

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | bucket:sync:paths:dry | ok | 300ms |  |
| 2 | bucket:sync:paths procurement/roads.json | ok | 5s |  |
| 3 | bucket:sync:paths procurement/derived/mp_party.json | ok | 4s |  |
| 4 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 5s |  |
| 5 | bucket:sync:paths procurement/derived/sector_stats.json | ok | 5s |  |
| 6 | bucket:sync:paths culture/derived/hub_stats.json | ok | 4s |  |
| 7 | bucket:sync:paths culture/derived/fund_sources.json | ok | 4s |  |
| 8 | bucket:sync:paths education/derived/hub_stats.json | ok | 4s |  |
| 9 | bucket:sync:paths health/derived/hub_stats.json | ok | 4s |  |
| 10 | bucket:sync:paths roads/derived/hub_stats.json | ok | 4s |  |
| 11 | bucket:sync:paths transport/derived/hub_stats.json | ok | 4s |  |
| 12 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 13 | bucket:sync:paths governance/declarations_hub_stats.json | ok | 4s |  |
| 14 | bucket:gz | error | 3m 09s | uploaded 840/850 gzipped, 10 failed. |

### cloud — skipped

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | db:load:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 16 | db:load:tenders:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 17 | db:load:awarder-seats:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 18 | proc:verify-seats:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 19 | db:load:annexes:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 20 | db:load:procurement-scopes:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 21 | db:load:nzok-hospital-map:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 22 | db:load:water-operator-map:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 23 | db:load:mvr-directorate-map:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 24 | db:load:transport-project-map:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 25 | db:load:transport-facility-map:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 26 | db:load:ted:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 27 | db:load:employer-links:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 28 | db:load:grant-links:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 29 | db:load:persons-browse:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 30 | db:load:person-search:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 31 | db:load:graph:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 32 | db:load:agri-hub-stats:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |
| 33 | db:load:tr-company-place:pg:cloud | skipped | 0ms | not run: bucket:gz failed earlier in this publish |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 34 | db:check-generated | ok | 2s |  |
| 35 | db:check-cloud | ok | 2s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:ted:pg:cloud; run as pnpm run db:load:pg:cloud → pnpm run db:load:tenders:pg:cloud → pnpm run db:load:awarder-seats:pg:cloud → pnpm run proc:verify-seats:cloud → pnpm run db:load:annexes:pg:cloud → pnpm run db:load:procurement-scopes:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:water-operator-map:pg:cloud → pnpm run db:load:mvr-directorate-map:pg:cloud → pnpm run db:load:transport-project-map:pg:cloud → pnpm run db:load:transport-facility-map:pg:cloud → pnpm run db:load:ted:pg:cloud → pnpm run db:load:employer-links:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud
- db:check-generated exited 1: it found something — read logs/pipeline/20261130T090213Z-171e/034-db_check-generated.log and act on what it names

## Timings vs median
Sum of step durations: 4m 04s over 16 step(s).
No step ran more than 1.5× its median.

## Publish decision
**HELD**
- held: bucket:gz failed — the manifest is left pending

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261130T090213Z-171e/failures/014-bucket_gz.md
pnpm run pipeline:report --session 20261130T090213Z-171e
```
