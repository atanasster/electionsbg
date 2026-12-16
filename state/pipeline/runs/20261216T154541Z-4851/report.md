# Pipeline ingest run — 20261216T154541Z-4851
Started 2026-12-16T15:50:43.592Z · ended 2026-12-16T17:12:21.708Z · git 35b07c90b5 → 017d801667

## Verdict
**FAILED** (exit 1) — 24 unit(s): 17 ok · 0 partial · 2 failed · 3 blocked · 0 needs operator · 2 skipped

**Performance regression:** 3 step(s) ran 4× or more over their median:
- update-funds › funds:ingest-projects: 5m 13s vs median 1m 17s (4×)
- update-funds › funds:interreg-auto: 26m 25s vs median 20s (81×)
- update-macro › fetch_eurostat: 5m 29s vs median 18s (19×)
Several unrelated steps regressed together — suspect the machine, not the loaders: check the Docker VM disk/memory (`docker stats`, `docker system df`), local Postgres crash-resets (`docker logs electionsbg-pg | grep 'exit code'`) and whether pgdata is on the external drive.

## Failures
- **kzk_appeals › kzk_appeals** — error, exit 1 after 18s; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `page.waitForTimeout: Target page, context or browser has been closed`
  Repair packet: `state/pipeline/runs/20261216T154541Z-4851/failures/011-kzk_appeals.md` · log `logs/pipeline/20261216T154541Z-4851/011-kzk_appeals.log`
- **update-funds › db:load:place-dim:pg** — error, exit 1 after 16s; class `upstream-down`. The upstream is down or flaky — one retry later; persistent failure means a moved endpoint.
  First error: `Error: read ECONNRESET`
  Repair packet: `state/pipeline/runs/20261216T154541Z-4851/failures/022-db_load_place-dim_pg.md` · log `logs/pipeline/20261216T154541Z-4851/022-db_load_place-dim_pg.log`
- **update-funds › db:load:place-dim:pg › via BG proxy** — error, exit 1 after 817ms; class `db-local-down`. Local Postgres is down — `pnpm run db:pg:up`.
  First error: `code: 'ECONNREFUSED',`
  Repair packet: `state/pipeline/runs/20261216T154541Z-4851/failures/023-db_load_place-dim_pg_via_BG_proxy.md` · log `logs/pipeline/20261216T154541Z-4851/023-db_load_place-dim_pg_via_BG_proxy.log`

## Needs operator
_(none)_

## Needs agent
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, cprs_register, ted_bg, adfi_inspections. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run cprs:ingest --apply --refresh → pnpm run db:load:cprs:pg → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg → pnpm run adfi:ingest --apply → pnpm run db:load:adfi:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`
- **update-budget** (run-runbook): Run update-budget for policy_baseline_local. Planned steps: pnpm exec tsx scripts/budget/run_consumption_coicop.ts → pnpm exec tsx scripts/budget/run_policy_baseline.ts → pnpm run db:load:budget:pg → pnpm run db:load:budget-muni:pg → pnpm run db:load:budget-hub:pg → pnpm run db:load:budget-named:pg → pnpm run budget:dv-decrees → pnpm run db:load:budget-decrees:pg. Runbook: `.claude/skills/update-budget/SKILL.md`

## What ran
### watcher — ok
Summary: 23 changed, 64 skipped, 57 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 4m 49s |  |

### tr-daily-refresh — ok · marker stamped
Sources: `egov_commerce`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts | ok | 55s |  |
| 3 | tr:daily-refresh › db:pg:up | ok | 1s |  |
| 4 | tr:daily-refresh › db:load:tr:pg | ok | 1m 37s |  |
| 5 | tr:daily-refresh › db:load:cr-founding:pg | ok | 942ms |  |
| 6 | tr:daily-refresh › db:load:cr-nkid:pg | ok | 940ms |  |
| 7 | tr:daily-refresh › db:load:graph:pg | ok | 18s |  |
| 8 | tr:daily-refresh › db:load:tr-company-place:pg | ok | 16s |  |
| 9 | tr:daily-refresh › db:load:tr-announced-acts:pg | ok | 5s |  |
| 10 | db:load:company-founded:pg | ok | 927ms |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `cprs_register`, `ted_bg`, `adfi_inspections`

### kzk_appeals — failed · marker NOT stamped
Why: kzk_appeals failed
Sources: `kzk_appeals`

| # | step | status | time | note |
|---|---|---|---|---|
| 11 | kzk_appeals | error | 18s | page.waitForTimeout: Target page, context or browser has been closed |
| 12 | kzk:gates | skipped | 0ms | not run: kzk_appeals failed |
| 13 | kzk:summary | skipped | 0ms | not run: kzk_appeals failed |

### kzk_decisions — blocked
Why: runs after kzk_appeals, which did not complete in this run (failed)
Sources: `kzk_decisions`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-funds — failed · marker NOT stamped
Why: db:load:place-dim:pg failed
Sources: `isun_eu_funds`, `isun_eu_funds_projects`, `keep_eu_interreg`, `isun_clean_delivery`

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | funds:ingest | ok | 52s |  |
| 15 | funds:ingest-projects | ok | 5m 13s |  |
| 16 | build_geo_pins | ok | 4s |  |
| 17 | db:load:funds:pg | ok | 1m 09s |  |
| 18 | db:load:grant-links:pg | ok | 4s |  |
| 19 | db:load:funds-fit:pg | ok | 2s |  |
| 20 | funds:parity | ok | 2m 06s |  |
| 21 | funds:interreg-auto | ok | 26m 25s |  |
| 22 | db:load:place-dim:pg | error | 16s | Error: read ECONNRESET |
| 23 | db:load:place-dim:pg › via BG proxy | error | 817ms | code: 'ECONNREFUSED', |
| 24 | db:load:interreg:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 25 | funds:clean-delivery | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 26 | db:load:clean-delivery:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 27 | db:load:persons-browse:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 28 | db:load:person-search:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 29 | db:load:graph:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 30 | db:load:agri-hub-stats:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
| 31 | db:load:tr-company-place:pg | skipped | 0ms | not run: db:load:place-dim:pg failed |
Files changed: `data/funds/beneficiaries/0.json`, `data/funds/beneficiaries/1.json`, `data/funds/beneficiaries/2.json`, `data/funds/beneficiaries/3.json`, `data/funds/beneficiaries/4.json`, `data/funds/beneficiaries/5.json`, `data/funds/beneficiaries/6.json`, `data/funds/beneficiaries/7.json`, `data/funds/beneficiaries/8.json`, `data/funds/beneficiaries/9.json`, `data/funds/beneficiaries/_x.json`, `data/funds/derived/absorption.json`, `data/funds/derived/integrity.json`, `data/funds/derived/mp_connected.json`, `data/funds/derived/political_links.json`, `data/funds/derived/sankey.json`, `data/funds/index.json`, `data/funds/projects/changes/BGS01.json`, `data/funds/projects/changes/BGS04.json`, `data/funds/projects/changes/BGS06.json` … +225

### update-open-calls — ok · marker stamped
Sources: `isun_procedures`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 32 | opencalls:isun | ok | 1m 18s |  |
| 33 | opencalls:az | ok | 27s |  |
| 34 | db:load:open-calls:pg | ok | 764ms |  |
| 35 | open_calls.data.test | ok | 10s |  |
Files changed: `data/opencalls/az.json`, `data/opencalls/isun.json`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 36 | zdoi:fetch --refresh | ok | 8m 59s |  |
| 37 | db:load:zdoi:pg | ok | 1m 18s |  |
| 38 | zdoi.data.test | ok | 15s |  |

### update-budget — skipped
Why: delegated to the update-budget runbook (not yet a script)
Sources: `policy_baseline_local`

### update-macro — ok · marker stamped
Sources: `eurostat`
Summary: 6 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 39 | fetch_eurostat | ok | 5m 29s |  |
| 40 | fetch_cofog | ok | 8s |  |
| 41 | fetch_eu_peers | ok | 1m 48s |  |
| 42 | fetch_food_pli | ok | 3s |  |
| 43 | admin:build-context | ok | 728ms |  |
| 44 | social:poverty_impact | ok | 1s |  |
Files changed: `data/administration/context.json`, `data/cofog.json`, `data/macro.json`, `data/macro_peers.json`, `data/social/poverty_impact.json`

### update-administration — blocked
Why: runs after update-budget, which is delegated to an agent
Sources: `iisda_services`

### update-noi — ok · marker stamped
Sources: `nssi_yearbook`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 45 | noi:write_pensions | ok | 17s |  |
| 46 | noi:pensioners-by-tp | ok | 2s |  |
| 47 | noi:pensioners-by-tp › via BG proxy | ok | 4s |  |
Warning (noi:pensioners-by-tp): failed direct (unknown: Error: POST listDatasets → 403 Forbidden); succeeded via BG proxy mac:8118

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 48 | vaccines:snapshot --only his | ok | 4s |  |
| 49 | vaccines:snapshot --only infoapp | ok | 6s |  |
| 50 | db:load:vaccines:pg | ok | 4s |  |
Files changed: `data/health/vaccines/his_daily.jsonl`

### update-financing — ok · marker stamped
Sources: `smetna_palata`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 51 | financing:scrape_index | ok | 2s |  |
Files changed: `data/financing/index.json`

### update-grao — ok · marker stamped
Sources: `grao`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 52 | grao:fetch | ok | 5s |  |
Files changed: `data/grao/BGS01.json`, `data/grao/BGS04.json`, `data/grao/BGS06.json`, `data/grao/BGS08.json`, `data/grao/BGS09.json`, `data/grao/BGS12.json`, `data/grao/BGS13.json`, `data/grao/BGS15.json`, `data/grao/BGS17.json`, `data/grao/BGS18.json`, `data/grao/BGS21.json`, `data/grao/BGS23.json`, `data/grao/BGS27.json`, `data/grao/BLG01.json`, `data/grao/BLG02.json`, `data/grao/BLG03.json`, `data/grao/BLG11.json`, `data/grao/BLG13.json`, `data/grao/BLG28.json`, `data/grao/BLG33.json` … +253

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 53 | prices | ok | 7m 00s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### update-council-minutes — ok · marker stamped
Sources: `council_minutes`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 54 | council:scrape | ok | 10m 52s |  |
| 55 | db:load:council:pg | ok | 7s |  |
| 56 | council:index_corpus.test | ok | 13s |  |
Files changed: `data/council/index.json`, `state/ingest/council_BGS01.json`, `state/ingest/council_DOB28.json`, `state/ingest/council_GAB05.json`, `state/ingest/council_HKV09.json`, `state/ingest/council_PDV01.json`, `state/ingest/council_PER32.json`, `state/ingest/council_PVN01.json`, `state/ingest/council_RAZ26.json`, `state/ingest/council_RSE01.json`, `state/ingest/council_SLV01.json`, `state/ingest/council_SOF.json`, `state/ingest/council_SZR01.json`, `state/ingest/council_VAR01.json`, `state/ingest/council_VTR01.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 57 | myarea:alerts | ok | 1m 28s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 58 | data:map | ok | 13s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 59 | db:gen-governance-hub-stats | ok | 913ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 60 | db:gen-home-hub-stats | ok | 556ms |  |
| 61 | db:gen-home-flyover | ok | 16s |  |
| 62 | db:gen-home-price-events | ok | 22s |  |
| 63 | db:gen-home-feed | ok | 2s |  |
| 64 | home:health | ok | 808ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/hub_stats.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 65 | db:check-generated | ok | 6s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 66 | db:check-cloud | ok | 4s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- unrouted watcher sources: tender_document_route
- update-funds › db:load:place-dim:pg › via BG proxy failed with db-local-down, but the environment answered again right after — a transient blip; later handlers ran (re-run update-funds)
- db:check-generated exited 1: it found something — read logs/pipeline/20261216T154541Z-4851/065-db_check-generated.log
- left uncommitted (written by a failed handler or post-step): data/funds/beneficiaries/0.json, data/funds/beneficiaries/1.json, data/funds/beneficiaries/2.json, data/funds/beneficiaries/3.json, data/funds/beneficiaries/4.json, data/funds/beneficiaries/5.json, data/funds/beneficiaries/6.json, data/funds/beneficiaries/7.json, data/funds/beneficiaries/8.json, data/funds/beneficiaries/9.json, data/funds/beneficiaries/_x.json, data/funds/derived/absorption.json, data/funds/derived/integrity.json, data/funds/derived/mp_connected.json, data/funds/derived/political_links.json, data/funds/derived/sankey.json, data/funds/index.json, data/funds/projects/changes/BGS01.json, data/funds/projects/changes/BGS04.json, data/funds/projects/changes/BGS06.json, data/funds/projects/changes/BGS08.json, data/funds/projects/changes/BGS09.json, data/funds/projects/changes/BGS12.json, data/funds/projects/changes/BGS13.json, data/funds/projects/changes/BGS15.json, data/funds/projects/changes/BGS17.json, data/funds/projects/changes/BGS21.json, data/funds/projects/changes/BGS23.json, data/funds/projects/changes/BLG01.json, data/funds/projects/changes/BLG03.json … +215

## Timings vs median
Sum of step durations: 1h 26m 01s over 56 step(s).
- slower than usual: tr-daily-refresh › tr:daily-refresh › db:load:tr-company-place:pg 16s vs median 11s
- slower than usual: update-funds › funds:ingest 52s vs median 19s
- slower than usual: update-funds › funds:ingest-projects 5m 13s vs median 1m 17s
- slower than usual: update-funds › db:load:funds:pg 1m 09s vs median 34s
- slower than usual: update-funds › funds:parity 2m 06s vs median 1m 13s
- slower than usual: update-funds › funds:interreg-auto 26m 25s vs median 20s
- slower than usual: update-zdoi › db:load:zdoi:pg 1m 18s vs median 48s
- slower than usual: update-macro › fetch_eurostat 5m 29s vs median 18s
- slower than usual: update-macro › fetch_eu_peers 1m 48s vs median 14s
- slower than usual: update-noi › noi:write_pensions 17s vs median 6s
- slower than usual: post:myarea-alerts › myarea:alerts 1m 28s vs median 27s
- slower than usual: post:data-map › data:map 13s vs median 6s
- slower than usual: post:home › db:gen-home-flyover 16s vs median 10s

## Publish decision
**HELD**
- held: kzk_appeals: kzk_appeals failed
- held: update-funds: db:load:place-dim:pg failed

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261216T154541Z-4851/failures/011-kzk_appeals.md
# fix, then re-run: see state/pipeline/runs/20261216T154541Z-4851/failures/022-db_load_place-dim_pg.md
# fix, then re-run: see state/pipeline/runs/20261216T154541Z-4851/failures/023-db_load_place-dim_pg_via_BG_proxy.md
# publish held — fix the failures above, then: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261216T154541Z-4851
```
