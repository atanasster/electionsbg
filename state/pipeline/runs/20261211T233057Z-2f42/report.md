# Pipeline ingest run — 20261211T233057Z-2f42
Started 2026-12-11T23:33:46.615Z · ended 2026-12-12T00:08:58.353Z · git bb3291e99d → 595166c539

## Verdict
**DEGRADED** (exit 4) — 17 unit(s): 14 ok · 0 partial · 0 failed · 1 blocked · 0 needs operator · 2 skipped

## Failures
_(none)_

## Needs operator
- **update-social** (social-curated-drift): The verifier flagged a curated figure: read the source PDF and edit data/social/*.json (or fix the regex on a ⚠). Then: `pnpm run pipeline:ack update-social social-curated-drift`

## Needs agent
- **update-rollcall** (pin-rollcall-counts): Update the four pinned counts in scripts/db/tests/rollcall.data.test.ts from the loader output. Runbook: `.claude/skills/update-rollcall/SKILL.md (Step 5c)`
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh. Runbook: `.claude/skills/update-procurement/SKILL.md`
- **update-social** (run-runbook): Run update-social for asp_benefits. Planned steps: pnpm exec tsx scripts/social/fetch_asp_benefits.ts. Runbook: `.claude/skills/update-social/SKILL.md`

## What ran
### watcher — ok
Summary: 11 changed, 1 error, 87 skipped, 45 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 2m 40s |  |

### update-rollcall — ok · marker stamped
Sources: `parliament_votes`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | rollcall:scrape | ok | 6m 55s |  |
| 3 | parliament:bills | ok | 5m 15s |  |
| 4 | db:load:rollcall:pg | ok | 23s |  |
| 5 | db:load:rollcall-derived:pg | ok | 58s |  |
Files changed: `data/parliament/votes/derived/attendance.json`, `data/parliament/votes/derived/cohesion.json`, `data/parliament/votes/derived/dissents.json`, `data/parliament/votes/derived/embedding.json`, `data/parliament/votes/derived/hub_feed/44.json`, `data/parliament/votes/derived/hub_feed/45.json`, `data/parliament/votes/derived/hub_feed/46.json`, `data/parliament/votes/derived/hub_feed/47.json`, `data/parliament/votes/derived/hub_feed/48.json`, `data/parliament/votes/derived/hub_feed/49.json`, `data/parliament/votes/derived/hub_feed/50.json`, `data/parliament/votes/derived/hub_feed/51.json`, `data/parliament/votes/derived/hub_feed/52.json`, `data/parliament/votes/derived/hub_stats.json`, `data/parliament/votes/derived/important_votes/44.json`, `data/parliament/votes/derived/important_votes/45.json`, `data/parliament/votes/derived/important_votes/46.json`, `data/parliament/votes/derived/important_votes/47.json`, `data/parliament/votes/derived/important_votes/48.json`, `data/parliament/votes/derived/important_votes/49.json` … +40

### tr-daily-refresh — ok · marker stamped
Sources: `egov_commerce`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts | ok | 55s |  |
| 7 | tr:daily-refresh › db:pg:up | ok | 986ms |  |
| 8 | tr:daily-refresh › db:load:tr:pg | ok | 1m 10s |  |
| 9 | tr:daily-refresh › db:load:cr-founding:pg | ok | 519ms |  |
| 10 | tr:daily-refresh › db:load:cr-nkid:pg | ok | 581ms |  |
| 11 | tr:daily-refresh › db:load:graph:pg | ok | 14s |  |
| 12 | tr:daily-refresh › db:load:tr-company-place:pg | ok | 10s |  |
| 13 | tr:daily-refresh › db:load:tr-announced-acts:pg | ok | 3s |  |
| 14 | db:load:company-founded:pg | ok | 1s |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-open-calls — ok · marker stamped
Sources: `isun_procedures`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | opencalls:isun | ok | 1m 15s |  |
| 16 | opencalls:az | ok | 24s |  |
| 17 | db:load:open-calls:pg | ok | 688ms |  |
| 18 | open_calls.data.test | ok | 22s |  |
Files changed: `data/opencalls/az.json`, `data/opencalls/isun.json`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 19 | zdoi:fetch --refresh | ok | 6m 03s |  |
| 20 | db:load:zdoi:pg | ok | 39s |  |
| 21 | zdoi.data.test | ok | 25s |  |

### update-macro — ok · marker stamped
Sources: `eurostat`
Summary: 6 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 22 | fetch_eurostat | ok | 13s |  |
| 23 | fetch_cofog | ok | 5s |  |
| 24 | fetch_eu_peers | ok | 26s |  |
| 25 | fetch_food_pli | ok | 2s |  |
| 26 | admin:build-context | ok | 482ms |  |
| 27 | social:poverty_impact | ok | 851ms |  |
Files changed: `data/administration/context.json`, `data/cofog.json`, `data/macro.json`, `data/macro_peers.json`, `data/social/poverty_impact.json`

### update-social — skipped
Why: delegated to the update-social runbook (not yet a script)
Sources: `asp_benefits`

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`, `ncipd_flu_weekly`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 28 | vaccines:snapshot --only his | ok | 4s |  |
| 29 | vaccines:snapshot --only infoapp | ok | 13s |  |
| 30 | vaccines:snapshot --only ncipd | ok | 3s |  |
| 31 | db:load:vaccines:pg | ok | 2s |  |
Files changed: `data/health/vaccines/flu_weeks.jsonl`, `data/health/vaccines/his_daily.jsonl`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 32 | prices | ok | 3m 11s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 33 | myarea:alerts | ok | 28s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 34 | data:map | ok | 5s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 35 | db:gen-governance-hub-stats | ok | 683ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 36 | db:gen-home-hub-stats | ok | 193ms |  |
| 37 | db:gen-home-flyover | ok | 6s |  |
| 38 | db:gen-home-price-events | ok | 13s |  |
| 39 | db:gen-home-feed | ok | 1s |  |
| 40 | home:health | ok | 474ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 41 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 42 | db:check-cloud | ok | 2s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- watcher: minfin_mreports errored (1 run(s) in a row): The operation was aborted due to timeout (retried: via BG proxy: The operation was aborted due to timeout)
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261211T233057Z-2f42/041-db_check-generated.log

## Timings vs median
Sum of step durations: 33m 14s over 42 step(s).
- slower than usual: update-rollcall › rollcall:scrape 6m 55s vs median 2m 37s
- slower than usual: update-macro › fetch_eu_peers 26s vs median 14s

## Publish decision
**GO**
Published in this run: exit 1 (FAILED — the manifest is left pending) · publish report `state/pipeline/runs/20261212T000424Z-2964/report.md`

## Next commands
```bash
# the publish failed — read state/pipeline/runs/20261212T000424Z-2964/report.md, fix, then resume: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261211T233057Z-2f42
```
