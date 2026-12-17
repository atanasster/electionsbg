# Pipeline publish run — 20261217T025455Z-b60a
Started 2026-12-17T02:54:55.952Z · ended 2026-12-17T04:57:54.327Z · git c74770be14 → c74770be14

## Verdict
**FAILED** (exit 1) — 3 unit(s): 2 ok · 0 partial · 1 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
- **cloud › prices:ingest:cloud** — timeout, exit signal after 1h 30m 01s; class `timeout`. The step exceeded its timeout and was killed — check whether it hung (no output for a long stretch) or is just slower than its budget.
  First error: `[product-days] 1,045,058 rows for 3,000 products`
  Repair packet: `state/pipeline/runs/20261217T025455Z-b60a/failures/051-prices_ingest_cloud.md` · log `logs/pipeline/20261217T025455Z-b60a/051-prices_ingest_cloud.log`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### bucket — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | bucket:sync:paths:dry | ok | 16s |  |
| 2 | bucket:sync:paths macro.json | ok | 3s |  |
| 3 | bucket:sync:paths macro_fdi.json | ok | 3s |  |
| 4 | bucket:sync:paths macro_peers.json | ok | 3s |  |
| 5 | bucket:sync:paths cofog.json | ok | 3s |  |
| 6 | bucket:sync:paths debt-emissions.json | ok | 3s |  |
| 7 | bucket:sync:paths debt-emissions-domestic.json | ok | 3s |  |
| 8 | bucket:sync:paths administration | ok | 4s |  |
| 9 | bucket:sync:paths social/poverty_impact.json | ok | 3s |  |
| 10 | bucket:sync:paths budget | ok | 5s |  |
| 11 | bucket:sync:paths financing | ok | 6s |  |
| 12 | bucket:sync:paths grao | ok | 15s |  |
| 13 | bucket:sync:paths grao_population.json | ok | 4s |  |
| 14 | bucket:sync:paths data_map.json | ok | 6s |  |
| 15 | bucket:sync:paths home | ok | 5s |  |
| 16 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 17 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 18 | bucket:sync:paths home/hub_stats.json | ok | 3s |  |
| 19 | bucket:sync:paths home/price_events.json | ok | 3s |  |
| 20 | bucket:sync:paths home/feed.json | ok | 2s |  |
| 21 | bucket:sync:paths procurement/derived/hub_stats.json | ok | 3s |  |
| 22 | bucket:sync:paths roads/derived/hub_stats.json | ok | 4s |  |
| 23 | bucket:sync:paths water/derived/hub_stats.json | ok | 4s |  |
| 24 | bucket:sync:paths transport/derived/hub_stats.json | ok | 4s |  |
| 25 | bucket:sync:paths education/derived/hub_stats.json | ok | 4s |  |
| 26 | bucket:sync:paths health/derived/hub_stats.json | ok | 3s |  |
| 27 | bucket:gz | ok | 5s |  |

### cloud — failed

| # | step | status | time | note |
|---|---|---|---|---|
| 28 | db:load:place-dim:pg:cloud | ok | 5s |  |
| 29 | kzk:appeals:cloud --year 2026 | ok | 1m 25s |  |
| 30 | db:load:kzk-decisions:pg:cloud | ok | 9s |  |
| 31 | kzk:rejoin:cloud --apply | ok | 2m 26s |  |
| 32 | db:load:funds:pg:cloud --full | ok | 2m 31s |  |
| 33 | db:load:funds-fit:pg:cloud | ok | 9s |  |
| 34 | db:load:clean-delivery:pg:cloud | ok | 10s |  |
| 35 | db:load:vaccines:pg:cloud | ok | 26s |  |
| 36 | db:load:open-calls:pg:cloud | ok | 7s |  |
| 37 | db:load:zdoi:pg:cloud | ok | 2m 32s |  |
| 38 | db:load:tr:pg:cloud | ok | 5m 02s |  |
| 39 | db:load:cr-nkid:pg:cloud | ok | 39s |  |
| 40 | db:load:company-founded:pg:cloud | ok | 15s |  |
| 41 | db:refresh:risk:cloud | ok | 2m 03s |  |
| 42 | db:load:tr-announced-acts:pg:cloud | ok | 16s |  |
| 43 | db:load:grant-links:pg:cloud | ok | 11s |  |
| 44 | db:load:council:pg:cloud | ok | 29s |  |
| 45 | db:load:persons-browse:pg:cloud | ok | 1m 34s |  |
| 46 | db:load:person-search:pg:cloud | ok | 1m 38s |  |
| 47 | db:load:interreg:pg:cloud | ok | 1m 24s |  |
| 48 | db:load:graph:pg:cloud | ok | 1m 52s |  |
| 49 | db:load:agri-hub-stats:pg:cloud | ok | 1m 20s |  |
| 50 | db:load:tr-company-place:pg:cloud | ok | 3m 55s |  |
| 51 | prices:ingest:cloud | timeout | 1h 30m 01s | [product-days] 1,045,058 rows for 3,000 products |
| 52 | myarea:alerts:cloud | skipped | 0ms | not run: prices:ingest:cloud failed earlier in this publish |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 53 | db:check-generated | ok | 5s |  |
| 54 | db:check-cloud | ok | 9s |  |

## Findings
- ran under the pipeline lock held by session 20261217T013114Z-6c90
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run db:load:council:pg:cloud → pnpm run myarea:alerts:cloud → pnpm run kzk:appeals:cloud --year 2026 → pnpm run db:load:kzk-decisions:pg:cloud → pnpm run kzk:rejoin:cloud --apply → pnpm run db:load:funds:pg:cloud --full → pnpm run db:load:funds-fit:pg:cloud → pnpm run db:load:clean-delivery:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:interreg:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run kzk:appeals:cloud --year 2026 → pnpm run db:load:kzk-decisions:pg:cloud → pnpm run kzk:rejoin:cloud --apply → pnpm run db:load:funds:pg:cloud --full → pnpm run db:load:funds-fit:pg:cloud → pnpm run db:load:clean-delivery:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:interreg:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 2h 02m 58s over 53 step(s).
- slower than usual: bucket › bucket:sync:paths:dry 16s vs median 6s
- slower than usual: cloud › kzk:appeals:cloud --year 2026 1m 25s vs median 50s
- slower than usual: cloud › db:load:funds:pg:cloud --full 2m 31s vs median 1m 13s
- slower than usual: cloud › db:load:funds-fit:pg:cloud 9s vs median 6s
- slower than usual: cloud › db:load:council:pg:cloud 29s vs median 14s
- slower than usual: cloud › db:load:interreg:pg:cloud 1m 24s vs median 22s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 3m 55s vs median 1m 03s
- slower than usual: cloud › prices:ingest:cloud 1h 30m 01s vs median 27m 46s

## Publish decision
**HELD**
- held: prices:ingest:cloud failed — the manifest is left pending

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261217T025455Z-b60a/failures/051-prices_ingest_cloud.md
pnpm run pipeline:report --session 20261217T025455Z-b60a
```
