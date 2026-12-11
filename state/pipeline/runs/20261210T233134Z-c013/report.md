# Pipeline ingest run — 20261210T233134Z-c013
Started 2026-12-10T23:34:38.597Z · ended 2026-12-11T00:55:55.659Z · git 7aafd7714a → c5ff6d9da6

## Verdict
**DEGRADED** (exit 0) — 18 unit(s): 16 ok · 0 partial · 0 failed · 1 blocked · 0 needs operator · 1 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
- **update-rollcall** (pin-rollcall-counts): Update the four pinned counts in scripts/db/tests/rollcall.data.test.ts from the loader output. Runbook: `.claude/skills/update-rollcall/SKILL.md (Step 5c)`
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — ok
Summary: 14 changed, 1 error, 96 skipped, 33 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 2m 53s |  |

### update-rollcall — ok · marker stamped
Sources: `parliament_votes`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | rollcall:scrape | ok | 7m 06s |  |
| 3 | parliament:bills | ok | 5m 18s |  |
| 4 | db:load:rollcall:pg | ok | 19s |  |
| 5 | db:load:rollcall-derived:pg | ok | 1m 00s |  |
Files changed: `data/parliament/bills/ns52.json`, `data/parliament/votes/derived/attendance.json`, `data/parliament/votes/derived/cohesion.json`, `data/parliament/votes/derived/dissents.json`, `data/parliament/votes/derived/embedding.json`, `data/parliament/votes/derived/hub_feed/44.json`, `data/parliament/votes/derived/hub_feed/45.json`, `data/parliament/votes/derived/hub_feed/46.json`, `data/parliament/votes/derived/hub_feed/47.json`, `data/parliament/votes/derived/hub_feed/48.json`, `data/parliament/votes/derived/hub_feed/49.json`, `data/parliament/votes/derived/hub_feed/50.json`, `data/parliament/votes/derived/hub_feed/51.json`, `data/parliament/votes/derived/hub_feed/52.json`, `data/parliament/votes/derived/hub_stats.json`, `data/parliament/votes/derived/important_votes/44.json`, `data/parliament/votes/derived/important_votes/45.json`, `data/parliament/votes/derived/important_votes/46.json`, `data/parliament/votes/derived/important_votes/47.json`, `data/parliament/votes/derived/important_votes/48.json` … +39

### tr-daily-refresh — ok · marker stamped
Sources: `egov_commerce`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts | ok | 56s |  |
| 7 | tr:daily-refresh › db:pg:up | ok | 1s |  |
| 8 | tr:daily-refresh › db:load:tr:pg | ok | 1m 52s |  |
| 9 | tr:daily-refresh › db:load:cr-founding:pg | ok | 543ms |  |
| 10 | tr:daily-refresh › db:load:cr-nkid:pg | ok | 373ms |  |
| 11 | tr:daily-refresh › db:load:graph:pg | ok | 17s |  |
| 12 | tr:daily-refresh › db:load:tr-company-place:pg | ok | 10s |  |
| 13 | tr:daily-refresh › db:load:tr-announced-acts:pg | ok | 3s |  |
| 14 | db:load:company-founded:pg | ok | 508ms |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-open-calls — ok · marker stamped
Sources: `isun_procedures`, `interreg_calls`
Summary: 5 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | opencalls:isun | ok | 1m 15s |  |
| 16 | opencalls:az | ok | 26s |  |
| 17 | opencalls:interreg | ok | 5m 22s |  |
| 18 | db:load:open-calls:pg | ok | 747ms |  |
| 19 | open_calls.data.test | ok | 29s |  |
Files changed: `data/opencalls/az.json`, `data/opencalls/interreg.json`, `data/opencalls/isun.json`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 20 | zdoi:fetch --refresh | ok | 5m 34s |  |
| 21 | db:load:zdoi:pg | ok | 44s |  |
| 22 | zdoi.data.test | ok | 28s |  |

### update-macro — ok · marker stamped
Sources: `eurostat`
Summary: 6 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 23 | fetch_eurostat | ok | 17s |  |
| 24 | fetch_cofog | ok | 4s |  |
| 25 | fetch_eu_peers | ok | 24s |  |
| 26 | fetch_food_pli | ok | 2s |  |
| 27 | admin:build-context | ok | 465ms |  |
| 28 | social:poverty_impact | ok | 1s |  |
Files changed: `data/administration/context.json`, `data/cofog.json`, `data/macro.json`, `data/macro_peers.json`, `data/social/poverty_impact.json`

### update-noi — ok · marker stamped
Sources: `nssi_yearbook`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 29 | noi:write_pensions | ok | 7s |  |
| 30 | noi:pensioners-by-tp | ok | 1s |  |
| 31 | noi:pensioners-by-tp › via BG proxy | ok | 4s |  |
Warning (noi:pensioners-by-tp): failed direct (unknown: Error: POST listDatasets → 403 Forbidden); succeeded via BG proxy mac:8118

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`, `ial_shortage_list`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 32 | vaccines:snapshot --only his | ok | 3s |  |
| 33 | vaccines:snapshot --only infoapp | ok | 4s |  |
| 34 | vaccines:snapshot --only sespa | ok | 5s |  |
| 35 | db:load:vaccines:pg | ok | 2s |  |
Files changed: `data/health/vaccines/his_daily.jsonl`, `data/health/vaccines/shortage_weeks.jsonl`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 36 | prices | ok | 6m 36s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### eurostat_rail — ok · marker stamped
Sources: `eurostat_rail`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 37 | eurostat_rail | ok | 1s |  |
Files changed: `data/transport/rail_ridership.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 38 | myarea:alerts | ok | 35s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 39 | data:map | ok | 5s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 40 | db:gen-governance-hub-stats | ok | 675ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 41 | db:gen-home-hub-stats | ok | 197ms |  |
| 42 | db:gen-home-flyover | ok | 10s |  |
| 43 | db:gen-home-price-events | ok | 17s |  |
| 44 | db:gen-home-feed | ok | 1s |  |
| 45 | home:health | ok | 482ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 46 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 47 | db:check-cloud | ok | 2s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- watcher: aop_experts errored (2 run(s) in a row): The operation was aborted due to timeout (retried: via BG proxy: The operation was aborted due to timeout)
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261210T233134Z-c013/046-db_check-generated.log

## Timings vs median
Sum of step durations: 43m 20s over 47 step(s).
- slower than usual: update-rollcall › rollcall:scrape 7m 06s vs median 2m 28s
- slower than usual: update-macro › fetch_eu_peers 24s vs median 13s
- slower than usual: post:myarea-alerts › myarea:alerts 35s vs median 20s
- slower than usual: post:home › db:gen-home-price-events 17s vs median 11s

## Publish decision
**GO**
Published in this run: exit 0 (ok) · publish report `state/pipeline/runs/20261211T001512Z-1c02/report.md`

## Next commands
```bash
pnpm run pipeline:report --session 20261210T233134Z-c013
```
