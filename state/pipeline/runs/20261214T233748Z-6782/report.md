# Pipeline publish run — 20261214T233748Z-6782
Started 2026-12-14T23:37:48.981Z · ended 2026-12-15T01:05:47.492Z · git aefb48de98 → aefb48de98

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
| 1 | bucket:sync:paths:dry | ok | 3s |  |
| 2 | bucket:sync:paths data_map.json | ok | 2s |  |
| 3 | bucket:sync:paths home | ok | 2s |  |
| 4 | bucket:sync:paths governance/hub_stats.json | ok | 2s |  |
| 5 | bucket:sync:paths home/flyover.json | ok | 2s |  |
| 6 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 7 | bucket:sync:paths home/feed.json | ok | 2s |  |
| 8 | bucket:gz | ok | 4s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 9 | db:load:place-dim:pg:cloud | ok | 5s |  |
| 10 | db:load:vaccines:pg:cloud | ok | 26s |  |
| 11 | db:load:zdoi:pg:cloud | ok | 2m 25s |  |
| 12 | db:load:tr:pg:cloud | ok | 4m 49s |  |
| 13 | db:load:cr-nkid:pg:cloud | ok | 36s |  |
| 14 | db:load:company-founded:pg:cloud | ok | 14s |  |
| 15 | db:refresh:risk:cloud | ok | 1m 55s |  |
| 16 | db:load:tr-announced-acts:pg:cloud | ok | 13s |  |
| 17 | db:load:persons-browse:pg:cloud | ok | 1m 09s |  |
| 18 | db:load:person-search:pg:cloud | ok | 1m 25s |  |
| 19 | db:load:graph:pg:cloud | ok | 1m 31s |  |
| 20 | db:load:tr-company-place:pg:cloud | ok | 3m 24s |  |
| 21 | prices:ingest:cloud | ok | 1h 08m 45s |  |
| 22 | myarea:alerts:cloud | ok | 37s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 23 | db:check-generated | ok | 2s |  |
| 24 | db:check-cloud | ok | 2s |  |

## Findings
- ran under the pipeline lock held by session 20261214T231419Z-accb
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 27m 58s over 24 step(s).
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 3m 24s vs median 1m 00s
- slower than usual: cloud › prices:ingest:cloud 1h 08m 45s vs median 27m 31s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261214T233748Z-6782
```
