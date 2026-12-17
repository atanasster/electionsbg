# Pipeline publish run — 20261217T045915Z-ed2e
Started 2026-12-17T04:59:15.943Z · ended 2026-12-17T06:28:51.645Z · git 1701c14b10 → 1701c14b10

## Verdict
**CLEAN** (exit 0) — 3 unit(s): 3 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 1 step(s) ran 4× or more over their median:
- cloud › myarea:alerts:cloud: 5m 47s vs median 36s (10×)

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
| 1 | bucket:sync:paths:dry | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 2 | bucket:sync:paths macro.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 3 | bucket:sync:paths macro_fdi.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 4 | bucket:sync:paths macro_peers.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 5 | bucket:sync:paths cofog.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 6 | bucket:sync:paths debt-emissions.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 7 | bucket:sync:paths debt-emissions-domestic.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 8 | bucket:sync:paths administration | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 9 | bucket:sync:paths social/poverty_impact.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 10 | bucket:sync:paths budget | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 11 | bucket:sync:paths financing | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 12 | bucket:sync:paths grao | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 13 | bucket:sync:paths grao_population.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 14 | bucket:sync:paths data_map.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 15 | bucket:sync:paths home | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 16 | bucket:sync:paths governance/hub_stats.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 17 | bucket:sync:paths home/flyover.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 18 | bucket:sync:paths home/hub_stats.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 19 | bucket:sync:paths home/price_events.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 20 | bucket:sync:paths home/feed.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 21 | bucket:sync:paths procurement/derived/hub_stats.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 22 | bucket:sync:paths roads/derived/hub_stats.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 23 | bucket:sync:paths water/derived/hub_stats.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 24 | bucket:sync:paths transport/derived/hub_stats.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 25 | bucket:sync:paths education/derived/hub_stats.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 26 | bucket:sync:paths health/derived/hub_stats.json | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 27 | bucket:gz | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 28 | db:load:place-dim:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 29 | kzk:appeals:cloud --year 2026 | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 30 | db:load:kzk-decisions:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 31 | kzk:rejoin:cloud --apply | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 32 | db:load:funds:pg:cloud --full | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 33 | db:load:funds-fit:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 34 | db:load:clean-delivery:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 35 | db:load:vaccines:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 36 | db:load:open-calls:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 37 | db:load:zdoi:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 38 | db:load:tr:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 39 | db:load:cr-nkid:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 40 | db:load:company-founded:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 41 | db:refresh:risk:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 42 | db:load:tr-announced-acts:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 43 | db:load:grant-links:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 44 | db:load:council:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 45 | db:load:persons-browse:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 46 | db:load:person-search:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 47 | db:load:interreg:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 48 | db:load:graph:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 49 | db:load:agri-hub-stats:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 50 | db:load:tr-company-place:pg:cloud | skipped | 0ms | --start-at prices:ingest:cloud (done in 20261217T025455Z-b60a) |
| 51 | prices:ingest:cloud | ok | 1h 23m 32s |  |
| 52 | myarea:alerts:cloud | ok | 5m 47s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 53 | db:check-generated | ok | 7s |  |
| 54 | db:check-cloud | ok | 9s |  |

## Findings
- resumed publish 20261217T025455Z-b60a at prices:ingest:cloud
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run db:load:council:pg:cloud → pnpm run myarea:alerts:cloud → pnpm run kzk:appeals:cloud --year 2026 → pnpm run db:load:kzk-decisions:pg:cloud → pnpm run kzk:rejoin:cloud --apply → pnpm run db:load:funds:pg:cloud --full → pnpm run db:load:funds-fit:pg:cloud → pnpm run db:load:clean-delivery:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:interreg:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run kzk:appeals:cloud --year 2026 → pnpm run db:load:kzk-decisions:pg:cloud → pnpm run kzk:rejoin:cloud --apply → pnpm run db:load:funds:pg:cloud --full → pnpm run db:load:funds-fit:pg:cloud → pnpm run db:load:clean-delivery:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:grant-links:pg:cloud → pnpm run db:load:council:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:interreg:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:agri-hub-stats:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 29m 36s over 4 step(s).
- slower than usual: cloud › prices:ingest:cloud 1h 23m 32s vs median 27m 46s
- slower than usual: cloud › myarea:alerts:cloud 5m 47s vs median 36s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261217T045915Z-ed2e
```
