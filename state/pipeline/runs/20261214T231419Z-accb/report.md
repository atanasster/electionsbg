# Pipeline ingest run — 20261214T231419Z-accb
Started 2026-12-14T23:17:21.139Z · ended 2026-12-15T01:05:48.741Z · git e7c55a5cf8 → fc985d6c50

## Verdict
**DEGRADED** (exit 0) — 13 unit(s): 11 ok · 0 partial · 0 failed · 1 blocked · 0 needs operator · 1 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — ok
Summary: 8 changed, 2 error, 97 skipped, 37 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 2m 52s |  |

### tr-daily-refresh — ok · marker stamped
Sources: `egov_commerce`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts | ok | 55s |  |
| 3 | tr:daily-refresh › db:pg:up | ok | 1s |  |
| 4 | tr:daily-refresh › db:load:tr:pg | ok | 1m 23s |  |
| 5 | tr:daily-refresh › db:load:cr-founding:pg | ok | 586ms |  |
| 6 | tr:daily-refresh › db:load:cr-nkid:pg | ok | 344ms |  |
| 7 | tr:daily-refresh › db:load:graph:pg | ok | 16s |  |
| 8 | tr:daily-refresh › db:load:tr-company-place:pg | ok | 14s |  |
| 9 | tr:daily-refresh › db:load:tr-announced-acts:pg | ok | 3s |  |
| 10 | db:load:company-founded:pg | ok | 894ms |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 11 | zdoi:fetch --refresh | ok | 8m 34s |  |
| 12 | db:load:zdoi:pg | ok | 51s |  |
| 13 | zdoi.data.test | ok | 15s |  |

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`, `ncipd_flu_weekly`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | vaccines:snapshot --only his | ok | 4s |  |
| 15 | vaccines:snapshot --only infoapp | ok | 19s |  |
| 16 | vaccines:snapshot --only ncipd | ok | 3s |  |
| 17 | db:load:vaccines:pg | ok | 2s |  |
Files changed: `data/health/vaccines/flu_weeks.jsonl`, `data/health/vaccines/his_daily.jsonl`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 18 | prices | ok | 5m 50s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 19 | myarea:alerts | ok | 50s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 20 | data:map | ok | 8s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 21 | db:gen-governance-hub-stats | ok | 750ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 22 | db:gen-home-hub-stats | ok | 296ms |  |
| 23 | db:gen-home-flyover | ok | 10s |  |
| 24 | db:gen-home-price-events | ok | 15s |  |
| 25 | db:gen-home-feed | ok | 1s |  |
| 26 | home:health | ok | 455ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 27 | db:check-generated | ok | 1s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 28 | db:check-cloud | ok | 8s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- watcher: cik_results errored (1 run(s) in a row): browserType.launch: Executable doesn't exist at /Users/atanasster/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing ╔════════════════════════════════════════════════════════════╗ ║ Looks like Playwright was just installed or updated. ║ ║ Please run the following command to download new browsers: ║ ║ ║ ║ pnpm exec playwright install ║ ║ ║ ║ <3 Playwright Team ║ ╚════════════════════════════════════════════════════════════╝ (retried: via BG proxy: ╚════════════════════════════════════════════════════════════╝)
- watcher: cik_presidential errored (1 run(s) in a row): browserType.launch: Executable doesn't exist at /Users/atanasster/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing ╔════════════════════════════════════════════════════════════╗ ║ Looks like Playwright was just installed or updated. ║ ║ Please run the following command to download new browsers: ║ ║ ║ ║ pnpm exec playwright install ║ ║ ║ ║ <3 Playwright Team ║ ╚════════════════════════════════════════════════════════════╝ (retried: via BG proxy: ╚════════════════════════════════════════════════════════════╝)
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261214T231419Z-accb/027-db_check-generated.log

## Timings vs median
Sum of step durations: 23m 17s over 28 step(s).
- slower than usual: post:myarea-alerts › myarea:alerts 50s vs median 27s

## Publish decision
**GO**
Published in this run: exit 0 (ok) · publish report `state/pipeline/runs/20261214T233748Z-6782/report.md`

## Next commands
```bash
pnpm run pipeline:report --session 20261214T231419Z-accb
```
