# Pipeline publish run — 20261207T130543Z-bcd5
Started 2026-12-07T13:05:43.353Z · ended 2026-12-07T14:26:45.217Z · git c6b8efbaee → c6b8efbaee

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
| 1 | bucket:sync:paths:dry | ok | 9s |  |
| 2 | bucket:sync:paths macro.json | ok | 3s |  |
| 3 | bucket:sync:paths macro_fdi.json | ok | 2s |  |
| 4 | bucket:sync:paths macro_peers.json | ok | 3s |  |
| 5 | bucket:sync:paths cofog.json | ok | 3s |  |
| 6 | bucket:sync:paths debt-emissions.json | ok | 3s |  |
| 7 | bucket:sync:paths debt-emissions-domestic.json | ok | 3s |  |
| 8 | bucket:sync:paths administration | ok | 3s |  |
| 9 | bucket:sync:paths social/poverty_impact.json | ok | 2s |  |
| 10 | bucket:sync:paths energy | ok | 4s |  |
| 11 | bucket:sync:paths data_map.json | ok | 3s |  |
| 12 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 13 | bucket:sync:paths home | ok | 4s |  |
| 14 | bucket:sync:paths home/flyover.json | ok | 2s |  |
| 15 | bucket:sync:paths home/price_events.json | ok | 2s |  |
| 16 | bucket:sync:paths home/feed.json | ok | 3s |  |
| 17 | bucket:sync:paths judiciary | ok | 3s |  |
| 18 | bucket:gz | ok | 2m 36s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 19 | db:load:place-dim:pg:cloud | ok | 6s |  |
| 20 | db:load:vaccines:pg:cloud | ok | 30s |  |
| 21 | db:load:open-calls:pg:cloud | ok | 6s |  |
| 22 | db:load:zdoi:pg:cloud | ok | 3m 05s |  |
| 23 | db:load:judiciary-payloads:pg:cloud | ok | 3s |  |
| 24 | db:load:tr:pg:cloud | ok | 29m 23s |  |
| 25 | db:load:cr-nkid:pg:cloud | ok | 38s |  |
| 26 | db:load:company-founded:pg:cloud | ok | 19s |  |
| 27 | db:refresh:risk:cloud | ok | 2m 17s |  |
| 28 | db:load:tr-announced-acts:pg:cloud | ok | 26s |  |
| 29 | db:load:persons-browse:pg:cloud | ok | 1m 19s |  |
| 30 | db:load:person-search:pg:cloud | ok | 1m 37s |  |
| 31 | db:load:graph:pg:cloud | ok | 1m 42s |  |
| 32 | db:load:tr-company-place:pg:cloud | ok | 1m 24s |  |
| 33 | prices:ingest:cloud | ok | 33m 21s |  |
| 34 | myarea:alerts:cloud | ok | 53s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 35 | db:check-generated | ok | 2s |  |
| 36 | db:check-cloud | ok | 19s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:judiciary-payloads:pg:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run db:load:open-calls:pg:cloud → pnpm run db:load:zdoi:pg:cloud → pnpm run db:load:judiciary-payloads:pg:cloud → pnpm run db:load:tr:pg:cloud → pnpm run db:load:cr-nkid:pg:cloud → pnpm run db:load:company-founded:pg:cloud → pnpm run db:refresh:risk:cloud → pnpm run db:load:tr-announced-acts:pg:cloud → pnpm run db:load:persons-browse:pg:cloud → pnpm run db:load:person-search:pg:cloud → pnpm run db:load:graph:pg:cloud → pnpm run db:load:tr-company-place:pg:cloud → pnpm run prices:ingest:cloud → pnpm run myarea:alerts:cloud
- db:check-generated exited 1: it found something — read logs/pipeline/20261207T130543Z-bcd5/035-db_check-generated.log and act on what it names

## Timings vs median
Sum of step durations: 1h 21m 00s over 36 step(s).
- slower than usual: bucket › bucket:sync:paths:dry 9s vs median 5s
- slower than usual: cloud › db:load:tr:pg:cloud 29m 23s vs median 16m 29s
- slower than usual: cloud › db:load:cr-nkid:pg:cloud 38s vs median 14s
- slower than usual: cloud › db:load:tr-announced-acts:pg:cloud 26s vs median 15s
- slower than usual: cloud › db:load:tr-company-place:pg:cloud 1m 24s vs median 48s
- slower than usual: cloud › myarea:alerts:cloud 53s vs median 25s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261207T130543Z-bcd5
```
