# Pipeline ingest run — 20261130T054422Z-3fb4
Started 2026-11-30T05:51:06.142Z · ended 2026-11-30T08:13:13.510Z · git bcb563be17 → 0310b5063f

## Verdict
**DEGRADED** (exit 0) — 12 unit(s): 11 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 1 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — ok
Summary: 8 changed, 97 skipped, 38 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 6m 39s |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | zdoi:fetch --refresh | ok | 1h 31m 15s |  |
| 3 | db:load:zdoi:pg | ok | 40s |  |
| 4 | zdoi.data.test | ok | 13s |  |

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`, `ncipd_flu_weekly`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | vaccines:snapshot --only his | ok | 3s |  |
| 6 | vaccines:snapshot --only infoapp | ok | 4s |  |
| 7 | vaccines:snapshot --only ncipd | ok | 3s |  |
| 8 | db:load:vaccines:pg | ok | 2s |  |
Files changed: `data/health/vaccines/flu_weeks.jsonl`, `data/health/vaccines/his_daily.jsonl`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 9 | prices | ok | 6m 43s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### update-council-minutes — ok · marker stamped
Sources: `council_minutes`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 10 | council:scrape | ok | 7m 01s |  |
| 11 | db:load:council:pg | ok | 3s |  |
| 12 | council:index_corpus.test | ok | 10s |  |
Files changed: `data/council/index.json`, `state/ingest/council_BGS01.json`, `state/ingest/council_DOB28.json`, `state/ingest/council_GAB05.json`, `state/ingest/council_HKV09.json`, `state/ingest/council_PDV01.json`, `state/ingest/council_PER32.json`, `state/ingest/council_PVN01.json`, `state/ingest/council_RAZ26.json`, `state/ingest/council_RSE01.json`, `state/ingest/council_SLV01.json`, `state/ingest/council_SOF.json`, `state/ingest/council_SZR01.json`, `state/ingest/council_VAR01.json`, `state/ingest/council_VTR01.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 13 | myarea:alerts | ok | 19s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | data:map | ok | 5s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | db:gen-governance-hub-stats | ok | 644ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 16 | db:gen-home-hub-stats | ok | 184ms |  |
| 17 | db:gen-home-flyover | ok | 7s |  |
| 18 | db:gen-home-price-events | ok | 3s |  |
| 19 | db:gen-home-feed | ok | 1s |  |
| 20 | home:health | ok | 188ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 21 | db:check-generated | ok | 1s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 22 | db:check-cloud | ok | 2s |  |

## Findings
- db:check-generated exited 1: it found something — read logs/pipeline/20261130T054422Z-3fb4/021-db_check-generated.log

## Timings vs median
Sum of step durations: 1h 53m 35s over 22 step(s).
No step ran more than 1.5× its median.

## Publish decision
**GO**
Published in this run: exit 0 (ok) · publish report `state/pipeline/runs/20261130T073804Z-1513/report.md`

## Next commands
```bash
pnpm run pipeline:report --session 20261130T054422Z-3fb4
```
