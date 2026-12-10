# Pipeline ingest run — 20261209T233044Z-bb33
Started 2026-12-09T23:35:13.667Z · ended 2026-12-10T00:33:30.180Z · git 3b23c5a924 → 28fbb004f1

## Verdict
**FAILED** (exit 1) — 30 unit(s): 22 ok · 0 partial · 4 failed · 1 blocked · 0 needs operator · 3 skipped

## Failures
- **update-zdoi › zdoi:fetch --refresh** — error, exit 1 after 6m 18s; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `disk I/O error`
  Repair packet: `state/pipeline/runs/20261209T233044Z-bb33/failures/041-zdoi_fetch_--refresh.md` · log `logs/pipeline/20261209T233044Z-bb33/041-zdoi_fetch_--refresh.log`
- **update-noi › noi:write_pensions** — error, exit 1 after 820ms; class `code-bug`. A code error in the script — the stack's first frame under scripts/ is where to look.
  First error: `Error: Cannot find module 'adm-zip'`
  Repair packet: `state/pipeline/runs/20261209T233044Z-bb33/failures/044-noi_write_pensions.md` · log `logs/pipeline/20261209T233044Z-bb33/044-noi_write_pensions.log`
- **update-vaccines › db:load:vaccines:pg** — error, exit 1 after 3m 06s; class `upstream-down`. The upstream is down or flaky — one retry later; persistent failure means a moved endpoint.
  First error: `read ECONNRESET`
  Repair packet: `state/pipeline/runs/20261209T233044Z-bb33/failures/049-db_load_vaccines_pg.md` · log `logs/pipeline/20261209T233044Z-bb33/049-db_load_vaccines_pg.log`
- **update-prices › prices** — error, exit 1 after 767ms; class `db-local-down`. Local Postgres is down — `pnpm run db:pg:up`.
  First error: `code: 'ECONNREFUSED',`
  Repair packet: `state/pipeline/runs/20261209T233044Z-bb33/failures/052-prices.md` · log `logs/pipeline/20261209T233044Z-bb33/052-prices.log`

## Needs operator
- **fiscal_council_bg** (fiscal_council_bg-manual): The triage found an opinion that costs a simulator lever (or could not evidence its answer). Read state/fiscal_council/triage.json, update the simulator and docs/budget_simulator_grounding.md if warranted, then pnpm run fiscal-council:triage --resolve <slug> --note "…". Then: `pnpm run pipeline:ack fiscal_council_bg fiscal_council_bg-manual`
  Research first: Read the opinion (fiscalcouncil.bg) and state/fiscal_council/triage.json. A statistic-only note (monthly deficit, debt print) or an opinion that costs no lever the simulator models → `pnpm run fiscal-council:triage --resolve <slug> --note "<why no lever>"` (that closes it; no ack needed). An opinion that costs a modelled lever (new rate, threshold, measure with a € figure) → leave for the operator.
- **update-culture** (ncf-grant-results-url): Results on konkursi.ncf.bg are ingested automatically. Only if the post links a класиране PDF instead, add it to NCF_RESULTS in scripts/culture/ncf_grants.ts and re-run pnpm run culture:ncf-grants. Then: `pnpm run pipeline:ack update-culture ncf-grant-results-url`
  Research first: Open the NCF post. If it links konkursi.ncf.bg (ingested automatically) or is not a results post (announcement, extension, commission), ack with that note. Only a post that publishes a класиране PDF not on konkursi needs NCF_RESULTS edited — leave that for the operator.

## Needs agent
- **update-rollcall** (pin-rollcall-counts): Update the four pinned counts in scripts/db/tests/rollcall.data.test.ts from the loader output. Runbook: `.claude/skills/update-rollcall/SKILL.md (Step 5c)`
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg, adfi_inspections. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg → pnpm run adfi:ingest --apply → pnpm run db:load:adfi:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`
- **update-budget** (run-runbook): Run update-budget for ipop_mrrb. Planned steps: pnpm run ipop:fetch → pnpm exec tsx scripts/budget/ipop/ingest.ts --year 2026 → pnpm run db:load:budget:pg → pnpm run db:load:budget-muni:pg → pnpm run db:load:budget-hub:pg → pnpm run db:load:budget-named:pg → pnpm run budget:dv-decrees → pnpm run db:load:budget-decrees:pg. Runbook: `.claude/skills/update-budget/SKILL.md`
- **update-culture** (run-runbook): Run update-culture for ncf_grant_results. Planned steps: pnpm run culture:ncf-grants → pnpm exec vitest run scripts/culture/ncf_konkursi.test.ts. Runbook: `.claude/skills/update-culture/SKILL.md`

## What ran
### watcher — ok
Summary: 22 changed, 4 error, 62 skipped, 56 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 4m 17s |  |

### update-rollcall — ok · marker stamped
Sources: `parliament_votes`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | rollcall:scrape | ok | 5m 12s |  |
| 3 | parliament:bills | ok | 5m 09s |  |
| 4 | db:load:rollcall:pg | ok | 21s |  |
| 5 | db:load:rollcall-derived:pg | ok | 1m 04s |  |
Files changed: `data/parliament/bills/ns52.json`, `data/parliament/votes/derived/attendance.json`, `data/parliament/votes/derived/cohesion.json`, `data/parliament/votes/derived/dissents.json`, `data/parliament/votes/derived/embedding.json`, `data/parliament/votes/derived/hub_feed/44.json`, `data/parliament/votes/derived/hub_feed/45.json`, `data/parliament/votes/derived/hub_feed/46.json`, `data/parliament/votes/derived/hub_feed/47.json`, `data/parliament/votes/derived/hub_feed/48.json`, `data/parliament/votes/derived/hub_feed/49.json`, `data/parliament/votes/derived/hub_feed/50.json`, `data/parliament/votes/derived/hub_feed/51.json`, `data/parliament/votes/derived/hub_feed/52.json`, `data/parliament/votes/derived/hub_stats.json`, `data/parliament/votes/derived/important_votes/44.json`, `data/parliament/votes/derived/important_votes/45.json`, `data/parliament/votes/derived/important_votes/46.json`, `data/parliament/votes/derived/important_votes/47.json`, `data/parliament/votes/derived/important_votes/48.json` … +38

### tr-daily-refresh — ok · marker stamped
Sources: `egov_commerce`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts | ok | 54s |  |
| 7 | tr:daily-refresh › db:pg:up | ok | 1s |  |
| 8 | tr:daily-refresh › db:load:tr:pg | ok | 3m 50s |  |
| 9 | tr:daily-refresh › db:load:cr-founding:pg | ok | 653ms |  |
| 10 | tr:daily-refresh › db:load:cr-nkid:pg | ok | 610ms |  |
| 11 | tr:daily-refresh › db:load:graph:pg | ok | 30s |  |
| 12 | tr:daily-refresh › db:load:tr-company-place:pg | ok | 10s |  |
| 13 | tr:daily-refresh › db:load:tr-announced-acts:pg | ok | 5s |  |
| 14 | db:load:company-founded:pg | ok | 888ms |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`, `adfi_inspections`

### kzk_appeals — ok · marker stamped
Sources: `kzk_appeals`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | kzk_appeals | ok | 41s |  |
| 16 | kzk:gates | ok | 41s |  |
| 17 | kzk:summary | ok | 976ms |  |
Files changed: `data/procurement/derived/kzk_appeals_summary.json`

### kzk_decisions — ok · marker stamped
Sources: `kzk_decisions`
Summary: 5 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 18 | kzk:decisions | ok | 23s |  |
| 19 | db:load:kzk-decisions:pg | ok | 1s |  |
| 20 | kzk:rejoin | ok | 50s |  |
| 21 | kzk:gates | ok | 34s |  |
| 22 | kzk:summary | ok | 853ms |  |
Files changed: `data/procurement/derived/kzk_appeals_summary.json`, `data/procurement/derived/kzk_baselines.json`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-funds — ok · marker stamped
Sources: `isun_eu_funds`, `isun_eu_funds_projects`, `isun_clean_delivery`
Summary: 14 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 23 | funds:ingest | ok | 47s |  |
| 24 | funds:ingest-projects | ok | 4m 14s |  |
| 25 | build_geo_pins | ok | 2s |  |
| 26 | db:load:funds:pg | ok | 35s |  |
| 27 | db:load:grant-links:pg | ok | 3s |  |
| 28 | db:load:funds-fit:pg | ok | 2s |  |
| 29 | funds:parity | ok | 1m 13s |  |
| 30 | funds:clean-delivery | ok | 48s |  |
| 31 | db:load:clean-delivery:pg | ok | 1s |  |
| 32 | db:load:persons-browse:pg | ok | 1m 01s |  |
| 33 | db:load:person-search:pg | ok | 38s |  |
| 34 | db:load:graph:pg | ok | 29s |  |
| 35 | db:load:agri-hub-stats:pg | ok | 27s |  |
| 36 | db:load:tr-company-place:pg | ok | 10s |  |
Files changed: `data/funds/beneficiaries/0.json`, `data/funds/beneficiaries/1.json`, `data/funds/beneficiaries/2.json`, `data/funds/beneficiaries/3.json`, `data/funds/beneficiaries/4.json`, `data/funds/beneficiaries/5.json`, `data/funds/beneficiaries/6.json`, `data/funds/beneficiaries/7.json`, `data/funds/beneficiaries/8.json`, `data/funds/beneficiaries/9.json`, `data/funds/beneficiaries/_x.json`, `data/funds/clean_delivery.json`, `data/funds/derived/absorption.json`, `data/funds/derived/integrity.json`, `data/funds/derived/mp_connected.json`, `data/funds/derived/political_links.json`, `data/funds/derived/sankey.json`, `data/funds/index.json`, `data/funds/projects/changes/BGS01.json`, `data/funds/projects/changes/BGS04.json` … +234

### update-open-calls — ok · marker stamped
Sources: `interreg_calls`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 37 | opencalls:az | ok | 23s |  |
| 38 | opencalls:interreg | ok | 5m 20s |  |
| 39 | db:load:open-calls:pg | ok | 912ms |  |
| 40 | open_calls.data.test | ok | 28s |  |
Files changed: `data/opencalls/az.json`, `data/opencalls/interreg.json`

### update-zdoi — failed · marker NOT stamped
Why: zdoi:fetch --refresh failed
Sources: `zdoi_pitay`

| # | step | status | time | note |
|---|---|---|---|---|
| 41 | zdoi:fetch --refresh | error | 6m 18s | disk I/O error |
| 42 | db:load:zdoi:pg | skipped | 0ms | not run: zdoi:fetch --refresh failed |
| 43 | zdoi.data.test | skipped | 0ms | not run: zdoi:fetch --refresh failed |

### update-budget — skipped
Why: delegated to the update-budget runbook (not yet a script)
Sources: `ipop_mrrb`

### update-noi — failed · marker NOT stamped
Why: noi:write_pensions failed
Sources: `nssi_yearbook`

| # | step | status | time | note |
|---|---|---|---|---|
| 44 | noi:write_pensions | error | 820ms | Error: Cannot find module 'adm-zip' |
| 45 | noi:pensioners-by-tp | skipped | 0ms | not run: noi:write_pensions failed |

### update-vaccines — failed · marker NOT stamped
Why: db:load:vaccines:pg failed
Sources: `his_immunizations_daily`, `his_immunization_app`, `ncipd_flu_weekly`

| # | step | status | time | note |
|---|---|---|---|---|
| 46 | vaccines:snapshot --only his | ok | 3s |  |
| 47 | vaccines:snapshot --only infoapp | ok | 4s |  |
| 48 | vaccines:snapshot --only ncipd | ok | 3s |  |
| 49 | db:load:vaccines:pg | error | 3m 06s | read ECONNRESET |
Files changed: `data/health/vaccines/flu_weeks.jsonl`, `data/health/vaccines/his_daily.jsonl`

### fiscal_council_bg — ok · marker stamped
Sources: `fiscal_council_bg`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 50 | fiscal-council:triage | ok | 11s |  |
Files changed: `state/fiscal_council/triage.json`

### update-financing — ok · marker stamped
Sources: `smetna_palata`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 51 | financing:scrape_index | ok | 2s |  |
Files changed: `data/financing/index.json`

### update-culture — skipped
Why: delegated to the update-culture runbook (not yet a script)
Sources: `ncf_grant_results`

### update-prices — failed · marker NOT stamped
Why: prices failed
Sources: `kzp_prices`

| # | step | status | time | note |
|---|---|---|---|---|
| 52 | prices | error | 767ms | code: 'ECONNREFUSED', |

### update-council-minutes — ok · marker stamped
Sources: `council_minutes`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 53 | council:scrape | ok | 8m 48s |  |
| 54 | db:load:council:pg | ok | 4s |  |
| 55 | council:index_corpus.test | ok | 27s |  |
Files changed: `data/council/PER32/2026/PER32-2026-prot12-r1082.json`, `data/council/PER32/2026/PER32-2026-prot12-r1204.json`, `data/council/PER32/2026/PER32-2026-prot12-r1205.json`, `data/council/PER32/2026/PER32-2026-prot12-r1207.json`, `data/council/PER32/2026/PER32-2026-prot12-r1208.json`, `data/council/PER32/2026/PER32-2026-prot12-r1209.json`, `data/council/PER32/2026/PER32-2026-prot12-r1210.json`, `data/council/PER32/2026/PER32-2026-prot12-r1211.json`, `data/council/PER32/2026/PER32-2026-prot12-r1212.json`, `data/council/PER32/2026/PER32-2026-prot12-r1213.json`, `data/council/PER32/2026/PER32-2026-prot12-r1214.json`, `data/council/PER32/2026/PER32-2026-prot12-r1215.json`, `data/council/PER32/2026/PER32-2026-prot12-r1216.json`, `data/council/PER32/2026/PER32-2026-prot12-r1217.json`, `data/council/PER32/2026/PER32-2026-prot12-r1218.json`, `data/council/PER32/2026/PER32-2026-prot12-r1219.json`, `data/council/PER32/2026/PER32-2026-prot12-r1220.json`, `data/council/PER32/2026/PER32-2026-prot12-r1221.json`, `data/council/PER32/2026/PER32-2026-prot12-r1222.json`, `data/council/PER32/2026/PER32-2026-prot12-r1223.json` … +33

### post:procurement-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 56 | db:gen-hub-stats | ok | 27s |  |
Files changed: `data/procurement/derived/hub_stats.json`

### post:roads-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 57 | db:gen-roads-hub-stats | ok | 2s |  |
Files changed: `data/roads/derived/hub_stats.json`

### post:water-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 58 | db:gen-water-flood | ok | 8s |  |
| 59 | db:gen-water-hub-stats | ok | 2s |  |
Files changed: `data/water/derived/hub_stats.json`, `data/water/flood_maintenance.json`

### post:transport-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 60 | db:gen-transport-hub-stats | ok | 2s |  |
Files changed: `data/transport/derived/hub_stats.json`

### post:edu-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 61 | db:gen-edu-hub-stats | ok | 2s |  |
Files changed: `data/education/derived/hub_stats.json`

### post:health-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 62 | db:gen-health-hub-stats | ok | 2s |  |
Files changed: `data/health/derived/hub_stats.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 63 | myarea:alerts | ok | 17s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 64 | data:map | ok | 5s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 65 | db:gen-governance-hub-stats | ok | 599ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 66 | db:gen-home-hub-stats | ok | 207ms |  |
| 67 | db:gen-home-flyover | ok | 9s |  |
| 68 | db:gen-home-price-events | ok | 12s |  |
| 69 | db:gen-home-feed | ok | 1s |  |
| 70 | home:health | ok | 234ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/hub_stats.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 71 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 72 | db:check-cloud | ok | 2s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- watcher: aop_experts errored (1 run(s) in a row): The operation was aborted due to timeout (retried: via BG proxy: The operation was aborted due to timeout)
- watcher: tender_document_route errored (1 run(s) in a row): tender-document route signed nothing for 696186 (502, 502, 502); 1277436 (502, 502, 502) — every tender page's document links are down (retried: via BG proxy: tender-document route signed nothing for 696186 (502, 502, 502); 1277436 (502, 502, 502) — every tender page's document links are down)
- watcher: eurostat errored (1 run(s) in a row): The operation was aborted due to timeout (retried: via BG proxy: The operation was aborted due to timeout)
- watcher: budget_law errored (1 run(s) in a row): The operation was aborted due to timeout (retried: via BG proxy: The operation was aborted due to timeout)
- unrouted watcher sources: tender_document_route
- update-prices › prices failed with db-local-down, but the environment answered again right after — a transient blip; later handlers ran (re-run update-prices)
- db:check-generated exited 1: it found something — read logs/pipeline/20261209T233044Z-bb33/071-db_check-generated.log
- left uncommitted (written by a failed handler or post-step): data/health/vaccines/flu_weeks.jsonl, data/health/vaccines/his_daily.jsonl

## Timings vs median
Sum of step durations: 1h 02m 08s over 69 step(s).
- slower than usual: update-rollcall › rollcall:scrape 5m 12s vs median 2m 24s
- slower than usual: tr-daily-refresh › tr:daily-refresh › db:load:graph:pg 30s vs median 18s
- slower than usual: kzk_appeals › kzk:gates 41s vs median 12s
- slower than usual: kzk_decisions › kzk:decisions 23s vs median 11s
- slower than usual: kzk_decisions › kzk:gates 34s vs median 12s
- slower than usual: update-funds › funds:ingest 47s vs median 19s
- slower than usual: update-funds › funds:ingest-projects 4m 14s vs median 1m 16s
- slower than usual: update-funds › funds:clean-delivery 48s vs median 13s
- slower than usual: update-funds › db:load:persons-browse:pg 1m 01s vs median 15s
- slower than usual: update-funds › db:load:person-search:pg 38s vs median 20s
- slower than usual: update-funds › db:load:graph:pg 29s vs median 12s
- slower than usual: update-open-calls › opencalls:interreg 5m 20s vs median 3m 12s
- slower than usual: update-council-minutes › council:index_corpus.test 27s vs median 18s
- slower than usual: post:procurement-hub-stats › db:gen-hub-stats 27s vs median 16s
- slower than usual: post:home › db:gen-home-price-events 12s vs median 5s

## Publish decision
**HELD**
- held: update-zdoi: zdoi:fetch --refresh failed
- held: update-noi: noi:write_pensions failed
- held: update-vaccines: db:load:vaccines:pg failed
- held: update-prices: prices failed

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261209T233044Z-bb33/failures/041-zdoi_fetch_--refresh.md
# fix, then re-run: see state/pipeline/runs/20261209T233044Z-bb33/failures/044-noi_write_pensions.md
# fix, then re-run: see state/pipeline/runs/20261209T233044Z-bb33/failures/049-db_load_vaccines_pg.md
# fix, then re-run: see state/pipeline/runs/20261209T233044Z-bb33/failures/052-prices.md
# publish held — fix the failures above, then: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261209T233044Z-bb33
```
