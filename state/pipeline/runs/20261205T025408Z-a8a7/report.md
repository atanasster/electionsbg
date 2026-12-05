# Pipeline publish run — 20261205T025408Z-a8a7
Started 2026-12-05T02:54:08.711Z · ended 2026-12-05T04:21:01.655Z · git 4936a98c5d → 4936a98c5d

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
| 1 | bucket:sync:paths:dry | ok | 14s |  |
| 2 | bucket:sync:paths parliament/votes | ok | 6s |  |
| 3 | bucket:sync:paths parliament/votes/derived/hub_stats.json | ok | 3s |  |
| 4 | bucket:sync:paths macro.json | ok | 3s |  |
| 5 | bucket:sync:paths macro_fdi.json | ok | 3s |  |
| 6 | bucket:sync:paths macro_peers.json | ok | 3s |  |
| 7 | bucket:sync:paths cofog.json | ok | 3s |  |
| 8 | bucket:sync:paths debt-emissions.json | ok | 3s |  |
| 9 | bucket:sync:paths debt-emissions-domestic.json | ok | 3s |  |
| 10 | bucket:sync:paths administration | ok | 3s |  |
| 11 | bucket:sync:paths social/poverty_impact.json | ok | 3s |  |
| 12 | bucket:sync:paths regional.json | ok | 2s |  |
| 13 | bucket:sync:paths budget | ok | 7s |  |
| 14 | bucket:sync:paths data-changes.json | ok | 2s |  |
| 15 | bucket:sync:paths financing | ok | 3s |  |
| 16 | bucket:sync:paths data_map.json | ok | 3s |  |
| 17 | bucket:sync:paths home | ok | 4s |  |
| 18 | bucket:sync:paths health/derived/hub_stats.json | ok | 3s |  |
| 19 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 20 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 21 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 22 | bucket:sync:paths home/feed.json | ok | 3s |  |
| 23 | bucket:gz | ok | 3m 13s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 24 | db:load:place-dim:pg:cloud | ok | 4s |  |
| 25 | db:load:nzok-hospital:pg:cloud | ok | 43s |  |
| 26 | db:load:nzok-hospital-map:pg:cloud | ok | 3s |  |
| 27 | db:load:vaccines:pg:cloud | ok | 48s |  |
| 28 | db:load:zdoi:pg:cloud | ok | 2m 35s |  |
| 29 | db:load:rollcall:pg:cloud | ok | 8m 58s |  |
| 30 | db:load:rollcall-derived:pg:cloud | ok | 3m 49s |  |
| 31 | db:load:nzok-drug-quarterly:pg:cloud | ok | 7s |  |
| 32 | db:load:nzok-drug-prices:pg:cloud | ok | 17s |  |
| 33 | db:load:nzok-financials:pg:cloud | ok | 9s |  |
| 34 | db:load:nzok-activities:pg:cloud | ok | 55s |  |
| 35 | db:load:tr:pg:cloud | ok | 16m 05s |  |
| 36 | db:load:cr-nkid:pg:cloud | ok | 37s |  |
| 37 | db:load:company-founded:pg:cloud | ok | 15s |  |
| 38 | db:refresh:risk:cloud | ok | 2m 05s |  |
| 39 | db:load:tr-announced-acts:pg:cloud | ok | 15s |  |
| 40 | db:load:persons-browse:pg:cloud | ok | 1m 13s |  |
| 41 | db:load:person-search:pg:cloud | ok | 1m 31s |  |
| 42 | db:load:graph:pg:cloud | ok | 1m 42s |  |
| 43 | db:load:tr-company-place:pg:cloud | ok | 1m 21s |  |
| 44 | prices:ingest:cloud | ok | 37m 35s |  |
| 45 | myarea:alerts:cloud | ok | 1m 09s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 46 | db:check-generated | ok | 1s |  |
| 47 | db:check-cloud | ok | 3s |  |

## Findings
- ran under the pipeline lock held by session 20261205T001136Z-1efe
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:nzok-hospital:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:nzok-drug-quarterly:pg:cloud → pnpm run db:load:nzok-drug-prices:pg:cloud → pnpm run db:load:nzok-financials:pg:cloud → pnpm run db:load:nzok-activities:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:nzok-hospital:pg:cloud → pnpm run db:load:nzok-hospital-map:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:nzok-drug-quarterly:pg:cloud → pnpm run db:load:nzok-drug-prices:pg:cloud → pnpm run db:load:nzok-financials:pg:cloud → pnpm run db:load:nzok-activities:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 26m 53s over 47 step(s).
- slower than usual: cloud › db:load:vaccines:pg:cloud 48s vs median 26s
- slower than usual: cloud › db:load:rollcall:pg:cloud 8m 58s vs median 3m 20s
- slower than usual: cloud › db:load:nzok-activities:pg:cloud 55s vs median 21s
- slower than usual: cloud › db:load:cr-nkid:pg:cloud 37s vs median 13s
- slower than usual: cloud › db:load:graph:pg:cloud 1m 42s vs median 1m 01s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 1m 21s vs median 43s
- slower than usual: cloud › myarea:alerts:cloud 1m 09s vs median 23s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261205T025408Z-a8a7
```
