# Pipeline publish run — 20261129T073150Z-4602
Started 2026-11-29T07:31:50.215Z · ended 2026-11-29T08:04:24.045Z · git 1aa6002be7 → 1aa6002be7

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
| 2 | bucket:sync:paths macro.json | ok | 3s |  |
| 3 | bucket:sync:paths macro_fdi.json | ok | 2s |  |
| 4 | bucket:sync:paths macro_peers.json | ok | 3s |  |
| 5 | bucket:sync:paths cofog.json | ok | 3s |  |
| 6 | bucket:sync:paths debt-emissions.json | ok | 3s |  |
| 7 | bucket:sync:paths debt-emissions-domestic.json | ok | 3s |  |
| 8 | bucket:sync:paths administration | ok | 4s |  |
| 9 | bucket:sync:paths social/poverty_impact.json | ok | 3s |  |
| 10 | bucket:sync:paths data_map.json | ok | 3s |  |
| 11 | bucket:sync:paths home | ok | 4s |  |
| 12 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 13 | bucket:gz | ok | 2m 42s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | db:load:place-dim:pg:cloud | ok | 4s |  |
| 15 | db:load:vaccines:pg:cloud | ok | 26s |  |
| 16 | db:load:zdoi:pg:cloud | ok | 2m 07s |  |
| 17 | db:load:tr:pg:cloud | ok | 12m 34s |  |
| 18 | db:load:cr-nkid:pg:cloud | ok | 37s |  |
| 19 | db:load:company-founded:pg:cloud | ok | 21s |  |
| 20 | db:refresh:risk:cloud | ok | 2m 59s |  |
| 21 | db:load:tr-announced-acts:pg:cloud | ok | 15s |  |
| 22 | db:load:persons-browse:pg:cloud | ok | 1m 31s |  |
| 23 | db:load:person-search:pg:cloud | ok | 1m 25s |  |
| 24 | db:load:graph:pg:cloud | ok | 1m 14s |  |
| 25 | db:load:tr-company-place:pg:cloud | ok | 48s |  |
| 26 | prices:payloads:cloud | ok | 4m 29s |  |
| 27 | myarea:alerts:cloud | ok | 21s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 28 | db:check-generated | ok | 1s |  |
| 29 | db:check-cloud | ok | 2s |  |

## Findings
- ran under the pipeline lock held by session 20261129T054406Z-df6f
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:payloads:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:payloads:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 32m 34s over 29 step(s).
- slower than usual: cloud › db:load:cr-nkid:pg:cloud 37s vs median 11s
- slower than usual: cloud › db:load:company-founded:pg:cloud 21s vs median 13s
- slower than usual: cloud › db:refresh:risk:cloud 2m 59s vs median 1m 54s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261129T073150Z-4602
```
