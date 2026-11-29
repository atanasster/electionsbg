# Pipeline ingest run — 20261129T054406Z-df6f
Started 2026-11-29T05:50:48.988Z · ended 2026-11-29T08:04:25.295Z · git b23c0b83f9 → a03f60d9e4

## Verdict
**DEGRADED** (exit 0) — 14 unit(s): 12 ok · 0 partial · 0 failed · 1 blocked · 0 needs operator · 1 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — ok
Summary: 7 changed, 97 skipped, 39 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 6m 39s |  |

### tr-daily-refresh — ok · marker stamped
Sources: `egov_commerce`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts | ok | 3m 13s |  |
| 3 | tr:daily-refresh › db:pg:up | ok | 566ms |  |
| 4 | tr:daily-refresh › db:load:tr:pg | ok | 3m 03s |  |
| 5 | tr:daily-refresh › db:load:cr-founding:pg | ok | 529ms |  |
| 6 | tr:daily-refresh › db:load:cr-nkid:pg | ok | 307ms |  |
| 7 | tr:daily-refresh › db:load:graph:pg | ok | 11s |  |
| 8 | tr:daily-refresh › db:load:tr-company-place:pg | ok | 7s |  |
| 9 | tr:daily-refresh › db:load:tr-announced-acts:pg | ok | 2s |  |
| 10 | db:load:company-founded:pg | ok | 539ms |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 11 | zdoi:fetch --refresh | ok | 1h 31m 01s |  |
| 12 | db:load:zdoi:pg | ok | 42s |  |
| 13 | zdoi.data.test | ok | 25s |  |

### update-macro — ok · marker stamped
Sources: `eurostat`
Summary: 6 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | fetch_eurostat | ok | 11s |  |
| 15 | fetch_cofog | ok | 4s |  |
| 16 | fetch_eu_peers | ok | 11s |  |
| 17 | fetch_food_pli | ok | 4s |  |
| 18 | admin:build-context | ok | 456ms |  |
| 19 | social:poverty_impact | ok | 2s |  |
Files changed: `data/administration/context.json`, `data/cofog.json`, `data/macro.json`, `data/macro_peers.json`, `data/social/poverty_impact.json`

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 20 | vaccines:snapshot --only his | ok | 3s |  |
| 21 | vaccines:snapshot --only infoapp | ok | 5s |  |
| 22 | db:load:vaccines:pg | ok | 2s |  |
Files changed: `data/health/vaccines/his_daily.jsonl`

### update-prices — blocked
Why: drive:prices: raw_data/prices → /Volumes/Storage/data-bg/raw_data/prices: the link's target is not reachable — mount the external drive
Sources: `kzp_prices`

### post:price-hub-payloads — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 23 | prices:payloads | ok | 52s |  |

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 24 | myarea:alerts | ok | 18s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 25 | data:map | ok | 5s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 26 | db:gen-governance-hub-stats | ok | 607ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 27 | db:gen-home-hub-stats | ok | 195ms |  |
| 28 | db:gen-home-flyover | ok | 7s |  |
| 29 | db:gen-home-price-events | ok | 3s |  |
| 30 | db:gen-home-feed | ok | 1s |  |
| 31 | home:health | ok | 226ms |  |

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 32 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 33 | db:check-cloud | ok | 2s |  |

## Findings
- db:check-generated exited 1: it found something — read logs/pipeline/20261129T054406Z-df6f/032-db_check-generated.log

## Timings vs median
Sum of step durations: 1h 47m 37s over 33 step(s).
- slower than usual: watcher › watch 6m 39s vs median 3m 17s

## Publish decision
**GO**
Published in this run: exit 0 (ok) · publish report `state/pipeline/runs/20261129T073150Z-4602/report.md`

## Next commands
```bash
pnpm run pipeline:report --session 20261129T054406Z-df6f
```
