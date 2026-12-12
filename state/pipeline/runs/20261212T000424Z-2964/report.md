# Pipeline publish run — 20261212T000424Z-2964
Started 2026-12-12T00:04:24.536Z · ended 2026-12-12T00:08:57.765Z · git 71a1631d30 → 71a1631d30

## Verdict
**FAILED** (exit 1) — 3 unit(s): 2 ok · 0 partial · 1 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
- **cloud › db:load:rollcall:pg:cloud** — error, exit 1 after 32s; class `proxy-down`. The Cloud SQL proxy dropped — `nc -z 127.0.0.1 5434`, then `pnpm run db:proxy:cloud`; nothing committed, re-run the step.
  First error: `Error: read ECONNRESET`
  Repair packet: `state/pipeline/runs/20261212T000424Z-2964/failures/023-db_load_rollcall_pg_cloud.md` · log `logs/pipeline/20261212T000424Z-2964/023-db_load_rollcall_pg_cloud.log`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### bucket — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | bucket:sync:paths:dry | ok | 8s |  |
| 2 | bucket:sync:paths parliament/votes | ok | 7s |  |
| 3 | bucket:sync:paths parliament/votes/derived/hub_stats.json | ok | 3s |  |
| 4 | bucket:sync:paths macro.json | ok | 3s |  |
| 5 | bucket:sync:paths macro_fdi.json | ok | 3s |  |
| 6 | bucket:sync:paths macro_peers.json | ok | 3s |  |
| 7 | bucket:sync:paths cofog.json | ok | 3s |  |
| 8 | bucket:sync:paths debt-emissions.json | ok | 3s |  |
| 9 | bucket:sync:paths debt-emissions-domestic.json | ok | 3s |  |
| 10 | bucket:sync:paths administration | ok | 4s |  |
| 11 | bucket:sync:paths social/poverty_impact.json | ok | 3s |  |
| 12 | bucket:sync:paths data_map.json | ok | 3s |  |
| 13 | bucket:sync:paths home | ok | 4s |  |
| 14 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 15 | bucket:sync:paths home/flyover.json | ok | 3s |  |
| 16 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 17 | bucket:sync:paths home/feed.json | ok | 3s |  |
| 18 | bucket:gz | ok | 8s |  |

### cloud — failed

| # | step | status | time | note |
|---|---|---|---|---|
| 19 | db:load:place-dim:pg:cloud | ok | 4s |  |
| 20 | db:load:vaccines:pg:cloud | ok | 26s |  |
| 21 | db:load:open-calls:pg:cloud | ok | 6s |  |
| 22 | db:load:zdoi:pg:cloud | ok | 2m 11s |  |
| 23 | db:load:rollcall:pg:cloud | error | 32s | Error: read ECONNRESET |
| 24 | db:load:rollcall-derived:pg:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 25 | db:load:tr:pg:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 26 | db:load:cr-nkid:pg:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 27 | db:load:company-founded:pg:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 28 | db:refresh:risk:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 29 | db:load:tr-announced-acts:pg:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 30 | db:load:persons-browse:pg:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 31 | db:load:person-search:pg:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 32 | db:load:graph:pg:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 33 | db:load:tr-company-place:pg:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 34 | prices:ingest:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |
| 35 | myarea:alerts:cloud | skipped | 0ms | not run: db:load:rollcall:pg:cloud failed earlier in this publish |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 36 | db:check-generated | ok | 3s |  |
| 37 | db:check-cloud | ok | 2s |  |

## Findings
- ran under the pipeline lock held by session 20261211T233057Z-2f42
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:rollcall:pg:cloud → pnpm run db:load:rollcall-derived:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 4m 33s over 25 step(s).
No step ran more than 1.5× its median.

## Publish decision
**HELD**
- held: db:load:rollcall:pg:cloud failed — the manifest is left pending

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261212T000424Z-2964/failures/023-db_load_rollcall_pg_cloud.md
pnpm run pipeline:report --session 20261212T000424Z-2964
```
