# Pipeline ingest run — 20261202T073531Z-651e
Started 2026-12-02T07:42:55.539Z · ended 2026-12-02T12:18:04.860Z · git 25fc5972bc → c7cb42a71e

## Verdict
**DEGRADED** (exit 0) — 18 unit(s): 16 ok · 0 partial · 0 failed · 0 blocked · 1 needs operator · 1 skipped

## Failures
_(none)_

## Needs operator
- **eop_dossier** (bootstrap): No marker yet. Run it (`pnpm run pipeline:ingest --only eop_dossier --bootstrap run`) or seed it without running (`--bootstrap seed`). Then: `pnpm run pipeline:ack eop_dossier bootstrap`

## Needs agent
- **update-rollcall** (pin-rollcall-counts): Update the four pinned counts in scripts/db/tests/rollcall.data.test.ts from the loader output. Runbook: `.claude/skills/update-rollcall/SKILL.md (Step 5c)`
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — ok
Summary: 11 changed, 1 first-run, 99 skipped, 33 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 7m 19s |  |

### update-rollcall — ok · marker stamped
Sources: `parliament_votes`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | rollcall:scrape | ok | 5m 35s |  |
| 3 | parliament:bills | ok | 5m 00s |  |
| 4 | db:load:rollcall:pg | ok | 18s |  |
| 5 | db:load:rollcall-derived:pg | ok | 1m 22s |  |
Files changed: `data/parliament/votes/derived/attendance.json`, `data/parliament/votes/derived/cohesion.json`, `data/parliament/votes/derived/dissents.json`, `data/parliament/votes/derived/embedding.json`, `data/parliament/votes/derived/hub_feed/44.json`, `data/parliament/votes/derived/hub_feed/45.json`, `data/parliament/votes/derived/hub_feed/46.json`, `data/parliament/votes/derived/hub_feed/47.json`, `data/parliament/votes/derived/hub_feed/48.json`, `data/parliament/votes/derived/hub_feed/49.json`, `data/parliament/votes/derived/hub_feed/50.json`, `data/parliament/votes/derived/hub_feed/51.json`, `data/parliament/votes/derived/hub_feed/52.json`, `data/parliament/votes/derived/hub_stats.json`, `data/parliament/votes/derived/important_votes/44.json`, `data/parliament/votes/derived/important_votes/45.json`, `data/parliament/votes/derived/important_votes/46.json`, `data/parliament/votes/derived/important_votes/47.json`, `data/parliament/votes/derived/important_votes/48.json`, `data/parliament/votes/derived/important_votes/49.json` … +32

### tr-daily-refresh — ok · marker stamped
Sources: `egov_commerce`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts | ok | 4m 13s |  |
| 7 | tr:daily-refresh › db:pg:up | ok | 748ms |  |
| 8 | tr:daily-refresh › db:load:tr:pg | ok | 3m 19s |  |
| 9 | tr:daily-refresh › db:load:cr-founding:pg | ok | 576ms |  |
| 10 | tr:daily-refresh › db:load:cr-nkid:pg | ok | 315ms |  |
| 11 | tr:daily-refresh › db:load:graph:pg | ok | 14s |  |
| 12 | tr:daily-refresh › db:load:tr-company-place:pg | ok | 10s |  |
| 13 | tr:daily-refresh › db:load:tr-announced-acts:pg | ok | 5s |  |
| 14 | db:load:company-founded:pg | ok | 578ms |  |

### update-persons — ok · marker stamped
Sources: `comdos_ds`
Summary: 21 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | comdos:crawl --refresh | ok | 2m 34s |  |
| 16 | comdos:parse | ok | 3s |  |
| 17 | db:load:place-dim:pg | ok | 620ms |  |
| 18 | db:load:judicial-bodies:pg | ok | 376ms |  |
| 19 | db:load:declarations:pg | ok | 15s |  |
| 20 | db:load:employer-links:pg | ok | 12s |  |
| 21 | db:load:tr-name-fold-people:pg | ok | 2s |  |
| 22 | db:load:ds:pg | ok | 2s |  |
| 23 | db:resolve:persons | ok | 2m 43s |  |
| 24 | db:load:declarations:pg --resolve | ok | 1m 09s |  |
| 25 | db:load:company-politicians:pg | ok | 55s |  |
| 26 | db:load:person-elections:pg | ok | 45s |  |
| 27 | db:load:official-candidate-links:pg | ok | 2s |  |
| 28 | db:load:council:pg | ok | 4s |  |
| 29 | db:load:persons-browse:pg | ok | 17s |  |
| 30 | db:load:person-search:pg | ok | 24s |  |
| 31 | db:load:graph:pg | ok | 13s |  |
| 32 | db:load:agri-hub-stats:pg | ok | 21s |  |
| 33 | db:load:tr-company-place:pg | ok | 15s |  |
| 34 | data:local-person-refresh | ok | 38s |  |
| 35 | test:person | ok | 36s |  |
Files changed: `data/comdos/decisions.json`, `data/comdos/persons.jsonl`

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`

### eop_dossier — needs-operator
Why: no marker yet — choose run or seed
Sources: `eop_procurement`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 36 | zdoi:fetch --refresh | ok | 1h 34m 14s |  |
| 37 | db:load:zdoi:pg | ok | 40s |  |
| 38 | zdoi.data.test | ok | 25s |  |

### update-macro — ok · marker stamped
Sources: `eurostat`
Summary: 6 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 39 | fetch_eurostat | ok | 20s |  |
| 40 | fetch_cofog | ok | 7s |  |
| 41 | fetch_eu_peers | ok | 16s |  |
| 42 | fetch_food_pli | ok | 4s |  |
| 43 | admin:build-context | ok | 428ms |  |
| 44 | social:poverty_impact | ok | 724ms |  |
Files changed: `data/administration/context.json`, `data/cofog.json`, `data/macro.json`, `data/macro_peers.json`, `data/social/poverty_impact.json`

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`, `ncipd_flu_weekly`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 45 | vaccines:snapshot --only his | ok | 4s |  |
| 46 | vaccines:snapshot --only infoapp | ok | 3s |  |
| 47 | vaccines:snapshot --only ncipd | ok | 2s |  |
| 48 | db:load:vaccines:pg | ok | 1s |  |
Files changed: `data/health/vaccines/flu_weeks.jsonl`, `data/health/vaccines/his_daily.jsonl`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 49 | prices | ok | 8m 22s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### post:funds-political-links — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 50 | funds:political-links | ok | 11s |  |
Files changed: `data/funds/derived/political_links.json`

### post:declarations-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 51 | db:gen-declarations-hub-stats | ok | 2s |  |
Files changed: `data/governance/declarations_hub_stats.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 52 | myarea:alerts | ok | 21s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 53 | data:map | ok | 5s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 54 | db:gen-governance-hub-stats | ok | 581ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 55 | db:gen-home-hub-stats | ok | 447ms |  |
| 56 | db:gen-home-flyover | ok | 7s |  |
| 57 | db:gen-home-price-events | ok | 2s |  |
| 58 | db:gen-home-feed | ok | 1s |  |
| 59 | home:health | ok | 430ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/hub_stats.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 60 | db:check-generated | ok | 1s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 61 | db:check-cloud | ok | 2s |  |

## Findings
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261202T073531Z-651e/060-db_check-generated.log

## Timings vs median
Sum of step durations: 2h 24m 36s over 61 step(s).
- slower than usual: update-rollcall › rollcall:scrape 5m 35s vs median 2m 20s
- slower than usual: update-persons › db:load:tr-company-place:pg 15s vs median 10s

## Publish decision
**GO**
Published in this run: exit 0 (ok) · publish report `state/pipeline/runs/20261202T100017Z-6a2c/report.md`

## Next commands
```bash
pnpm run pipeline:report --session 20261202T073531Z-651e
```
