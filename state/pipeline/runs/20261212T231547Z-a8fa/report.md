# Pipeline ingest run — 20261212T231547Z-a8fa
Started 2026-12-12T23:18:41.047Z · ended 2026-12-13T01:03:47.473Z · git c14e4259a6 → e8618a7e75

## Verdict
**DEGRADED** (exit 0) — 14 unit(s): 10 ok · 1 partial · 0 failed · 2 blocked · 0 needs operator · 1 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — partial
Why: standing problem(s): minfin_mreports failing 3 runs in a row
Summary: 1 blocked, 5 changed, 6 error, 96 skipped, 36 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 2m 41s |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`

### eop_dossier — blocked
Why: egress:bg: exit IP country US; КЗК, АСП and ГИТ answer only a Bulgarian exit — and no BG proxy answered (CLAUDE.md, "Bulgarian egress via the Mac mini")
Sources: `eop_procurement`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | zdoi:fetch --refresh | ok | 5m 28s |  |
| 3 | db:load:zdoi:pg | ok | 48s |  |
| 4 | zdoi.data.test | ok | 29s |  |

### update-macro — ok · marker stamped
Sources: `eurostat`
Summary: 6 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | fetch_eurostat | ok | 12s |  |
| 6 | fetch_cofog | ok | 5s |  |
| 7 | fetch_eu_peers | ok | 11s |  |
| 8 | fetch_food_pli | ok | 2s |  |
| 9 | admin:build-context | ok | 456ms |  |
| 10 | social:poverty_impact | ok | 762ms |  |
Files changed: `data/administration/context.json`, `data/cofog.json`, `data/macro.json`, `data/macro_peers.json`, `data/social/poverty_impact.json`

### update-vaccines — blocked
Why: egress:bg: exit IP country US; КЗК, АСП and ГИТ answer only a Bulgarian exit — and no BG proxy answered (CLAUDE.md, "Bulgarian egress via the Mac mini")
Sources: `his_immunizations_daily`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 11 | prices | ok | 3m 32s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### update-council-minutes — ok · marker stamped
Sources: `council_minutes`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 12 | council:scrape | ok | 8m 00s |  |
| 13 | db:load:council:pg | ok | 3s |  |
| 14 | council:index_corpus.test | ok | 23s |  |
Files changed: `data/council/index.json`, `state/ingest/council_BGS01.json`, `state/ingest/council_DOB28.json`, `state/ingest/council_GAB05.json`, `state/ingest/council_HKV09.json`, `state/ingest/council_HKV34.json`, `state/ingest/council_PDV01.json`, `state/ingest/council_PER32.json`, `state/ingest/council_PVN01.json`, `state/ingest/council_RAZ26.json`, `state/ingest/council_RSE01.json`, `state/ingest/council_SLV01.json`, `state/ingest/council_SOF.json`, `state/ingest/council_SZR01.json`, `state/ingest/council_SZR12.json`, `state/ingest/council_VAR01.json`, `state/ingest/council_VTR01.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | myarea:alerts | ok | 38s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 16 | data:map | ok | 5s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 17 | db:gen-governance-hub-stats | ok | 684ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 18 | db:gen-home-hub-stats | ok | 443ms |  |
| 19 | db:gen-home-flyover | ok | 10s |  |
| 20 | db:gen-home-price-events | ok | 15s |  |
| 21 | db:gen-home-feed | ok | 1s |  |
| 22 | home:health | ok | 440ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 23 | db:check-generated | ok | 1s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 24 | db:check-cloud | ok | 4s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- watcher: egov_commerce errored (1 run(s) in a row): HTTP 403 Forbidden
- watcher: mon_ri_register errored (1 run(s) in a row): POST getResourceData → 403 Forbidden
- watcher: minfin_mreports errored (3 run(s) in a row): The operation was aborted due to timeout
- watcher: indicators_mon_dzi errored (1 run(s) in a row): HTTP 403 Forbidden
- watcher: indicators_mon_nvo errored (1 run(s) in a row): HTTP 403 Forbidden
- watcher: iaos_air_quality errored (2 run(s) in a row): HTTP 403 Forbidden
- watcher: 1 source(s) not probed from exit US: ial_shortage_list
- watcher STANDING: minfin_mreports failing 3 runs in a row
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261212T231547Z-a8fa/023-db_check-generated.log

## Timings vs median
Sum of step durations: 23m 12s over 24 step(s).
- slower than usual: post:myarea-alerts › myarea:alerts 38s vs median 25s

## Publish decision
**GO**
Published in this run: exit 0 (ok) · publish report `state/pipeline/runs/20261212T233915Z-fa85/report.md`

## Next commands
```bash
pnpm run pipeline:report --session 20261212T231547Z-a8fa
```
