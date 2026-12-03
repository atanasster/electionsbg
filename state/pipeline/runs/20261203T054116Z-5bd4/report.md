# Pipeline ingest run — 20261203T054116Z-5bd4
Started 2026-12-03T05:56:54.736Z · ended 2026-12-03T08:41:32.191Z · git 96c496aceb → 12e56d1dfe

## Verdict
**FAILED** (exit 1) — 30 unit(s): 24 ok · 0 partial · 1 failed · 1 blocked · 0 needs operator · 4 skipped

## Failures
- **update-financing › financing:scrape_index** — error, exit 1 after 3s; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `Error: Годишни финансови отчети (https://www.bulnao.government.bg/bg/kontrol-partii/otcheti-na-partii/): parsed only 0 year(s), expected at least 10. The upstream page structure likely changed — open the URL in a browser and update the parser in scripts/financing/scrape_index.ts. Refusing to overwrite data/financing/index.json with a near-empty result.`
  Repair packet: `state/pipeline/runs/20261203T054116Z-5bd4/failures/045-financing_scrape_index.md` · log `logs/pipeline/20261203T054116Z-5bd4/045-financing_scrape_index.log`

## Needs operator
- **update-polls** (polls-accept-inbox): Review data/polls/_inbox drafts with no built extractor and `pnpm run polls:accept <id>` the ones the evidence supports. Then: `pnpm run pipeline:ack update-polls polls-accept-inbox`
- **update-budget** (investment-annex-pdf): Fetch the Приложение III PDF, add it to the SOURCES maps and run scripts/budget/investment_program/__write_program.ts. Then: `pnpm run pipeline:ack update-budget investment-annex-pdf`
- **update-budget** (capital-programmes): Download each changed município's capital programme and run its scripts/budget/capital_programs/<muni>.ts parser (OCR pre-step for scan sources), then scripts/budget/capital_programs/__shrink_for_tile.ts. Then: `pnpm run pipeline:ack update-budget capital-programmes`
- **fiscal_council_bg** (fiscal_council_bg-manual): The triage found an opinion that costs a simulator lever (or could not evidence its answer). Read state/fiscal_council/triage.json, update the simulator and docs/budget_simulator_grounding.md if warranted, then pnpm run fiscal-council:triage --resolve <slug> --note "…". Then: `pnpm run pipeline:ack fiscal_council_bg fiscal_council_bg-manual`
- **update-culture** (ncf-grant-results-url): Results on konkursi.ncf.bg are ingested automatically. Only if the post links a класиране PDF instead, add it to NCF_RESULTS in scripts/culture/ncf_grants.ts and re-run pnpm run culture:ncf-grants. Then: `pnpm run pipeline:ack update-culture ncf-grant-results-url`

## Needs agent
- **update-rollcall** (pin-rollcall-counts): Update the four pinned counts in scripts/db/tests/rollcall.data.test.ts from the loader output. Runbook: `.claude/skills/update-rollcall/SKILL.md (Step 5c)`
- **update-polls** (run-runbook): Run update-polls for polls_alpha_research. Planned steps: pnpm exec tsx scripts/polls/backlog.ts → pnpm run polls:fetch → pnpm run polls:extract → pnpm run polls:review --prepare → pnpm run polls:crosscheck → pnpm run polls:analyze → pnpm run polls:analyze --race presidential → pnpm run polls:presidential:coverage. Runbook: `.claude/skills/update-polls/SKILL.md`
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg, adfi_inspections. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg → pnpm run adfi:ingest --apply → pnpm run db:load:adfi:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`
- **update-budget** (run-runbook): Run update-budget for ministry_execution_reports, dv_investment_annex, ipop_mrrb, capital_programs. Planned steps: pnpm run budget:ingest → pnpm run ipop:fetch → pnpm exec tsx scripts/budget/ipop/ingest.ts --year 2026 → pnpm run db:load:budget:pg → pnpm run db:load:budget-muni:pg → pnpm run db:load:budget-hub:pg → pnpm run db:load:budget-named:pg → pnpm run budget:dv-decrees → pnpm run db:load:budget-decrees:pg. Runbook: `.claude/skills/update-budget/SKILL.md`
- **update-culture** (run-runbook): Run update-culture for ncf_grant_results. Planned steps: pnpm run culture:ncf-grants → pnpm exec vitest run scripts/culture/ncf_konkursi.test.ts. Runbook: `.claude/skills/update-culture/SKILL.md`

## What ran
### watcher — ok
Summary: 24 changed, 61 skipped, 59 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 15m 32s |  |

### update-rollcall — ok · marker stamped
Sources: `parliament_votes`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | rollcall:scrape | ok | 5m 32s |  |
| 3 | parliament:bills | ok | 5m 01s |  |
| 4 | db:load:rollcall:pg | ok | 15s |  |
| 5 | db:load:rollcall-derived:pg | ok | 53s |  |
Files changed: `data/parliament/votes/derived/attendance.json`, `data/parliament/votes/derived/cohesion.json`, `data/parliament/votes/derived/dissents.json`, `data/parliament/votes/derived/embedding.json`, `data/parliament/votes/derived/hub_feed/44.json`, `data/parliament/votes/derived/hub_feed/45.json`, `data/parliament/votes/derived/hub_feed/46.json`, `data/parliament/votes/derived/hub_feed/47.json`, `data/parliament/votes/derived/hub_feed/48.json`, `data/parliament/votes/derived/hub_feed/49.json`, `data/parliament/votes/derived/hub_feed/50.json`, `data/parliament/votes/derived/hub_feed/51.json`, `data/parliament/votes/derived/hub_feed/52.json`, `data/parliament/votes/derived/hub_stats.json`, `data/parliament/votes/derived/important_votes/44.json`, `data/parliament/votes/derived/important_votes/45.json`, `data/parliament/votes/derived/important_votes/46.json`, `data/parliament/votes/derived/important_votes/47.json`, `data/parliament/votes/derived/important_votes/48.json`, `data/parliament/votes/derived/important_votes/49.json` … +34

### update-polls — skipped
Why: delegated to the update-polls runbook (not yet a script)
Sources: `polls_alpha_research`

### tr-daily-refresh — ok · marker stamped
Sources: `egov_commerce`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts | ok | 3m 22s |  |
| 7 | tr:daily-refresh › db:pg:up | ok | 595ms |  |
| 8 | tr:daily-refresh › db:load:tr:pg | ok | 2m 22s |  |
| 9 | tr:daily-refresh › db:load:cr-founding:pg | ok | 547ms |  |
| 10 | tr:daily-refresh › db:load:cr-nkid:pg | ok | 300ms |  |
| 11 | tr:daily-refresh › db:load:graph:pg | ok | 10s |  |
| 12 | tr:daily-refresh › db:load:tr-company-place:pg | ok | 7s |  |
| 13 | tr:daily-refresh › db:load:tr-announced-acts:pg | ok | 1s |  |
| 14 | db:load:company-founded:pg | ok | 485ms |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`, `adfi_inspections`

### kzk_appeals — ok · marker stamped
Sources: `kzk_appeals`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | kzk_appeals | ok | 24s |  |
| 16 | kzk:gates | ok | 22s |  |
| 17 | kzk:summary | ok | 582ms |  |
Files changed: `data/procurement/derived/kzk_appeals_summary.json`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-funds — ok · marker stamped
Sources: `isun_eu_funds`, `isun_eu_funds_projects`, `isun_clean_delivery`
Summary: 14 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 18 | funds:ingest | ok | 58s |  |
| 19 | funds:ingest-projects | ok | 3m 17s |  |
| 20 | build_geo_pins | ok | 1s |  |
| 21 | db:load:funds:pg | ok | 17s |  |
| 22 | db:load:grant-links:pg | ok | 1s |  |
| 23 | db:load:funds-fit:pg | ok | 1s |  |
| 24 | funds:parity | ok | 47s |  |
| 25 | funds:clean-delivery | ok | 52s |  |
| 26 | db:load:clean-delivery:pg | ok | 1s |  |
| 27 | db:load:persons-browse:pg | ok | 12s |  |
| 28 | db:load:person-search:pg | ok | 16s |  |
| 29 | db:load:graph:pg | ok | 10s |  |
| 30 | db:load:agri-hub-stats:pg | ok | 17s |  |
| 31 | db:load:tr-company-place:pg | ok | 7s |  |
Files changed: `data/funds/beneficiaries/0.json`, `data/funds/beneficiaries/1.json`, `data/funds/beneficiaries/2.json`, `data/funds/beneficiaries/3.json`, `data/funds/beneficiaries/4.json`, `data/funds/beneficiaries/5.json`, `data/funds/beneficiaries/6.json`, `data/funds/beneficiaries/7.json`, `data/funds/beneficiaries/8.json`, `data/funds/beneficiaries/9.json`, `data/funds/beneficiaries/_x.json`, `data/funds/clean_delivery.json`, `data/funds/derived/absorption.json`, `data/funds/derived/integrity.json`, `data/funds/derived/mp_connected.json`, `data/funds/derived/political_links.json`, `data/funds/derived/sankey.json`, `data/funds/index.json`, `data/funds/projects/changes/BGS01.json`, `data/funds/projects/changes/BGS04.json` … +211

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 32 | zdoi:fetch --refresh | ok | 1h 43m 11s |  |
| 33 | db:load:zdoi:pg | ok | 39s |  |
| 34 | zdoi.data.test | ok | 25s |  |

### update-budget — skipped
Why: delegated to the update-budget runbook (not yet a script)
Sources: `ministry_execution_reports`, `dv_investment_annex`, `ipop_mrrb`, `capital_programs`

### update-macro — ok · marker stamped
Sources: `eurostat`
Summary: 6 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 35 | fetch_eurostat | ok | 19s |  |
| 36 | fetch_cofog | ok | 3s |  |
| 37 | fetch_eu_peers | ok | 9s |  |
| 38 | fetch_food_pli | ok | 2s |  |
| 39 | admin:build-context | ok | 433ms |  |
| 40 | social:poverty_impact | ok | 730ms |  |
Files changed: `data/administration/context.json`, `data/cofog.json`, `data/macro.json`, `data/macro_peers.json`, `data/social/poverty_impact.json`

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 41 | vaccines:snapshot --only his | ok | 4s |  |
| 42 | vaccines:snapshot --only infoapp | ok | 3s |  |
| 43 | db:load:vaccines:pg | ok | 1s |  |
Files changed: `data/health/vaccines/his_daily.jsonl`

### fiscal_council_bg — ok · marker stamped
Sources: `fiscal_council_bg`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 44 | fiscal-council:triage | ok | 1m 10s |  |
Files changed: `state/fiscal_council/triage.json`

### update-financing — failed · marker NOT stamped
Why: financing:scrape_index failed
Sources: `smetna_palata`

| # | step | status | time | note |
|---|---|---|---|---|
| 45 | financing:scrape_index | error | 3s | Error: Годишни финансови отчети (https://www.bulnao.government.bg/bg/kontrol-partii/otcheti-na-partii/): parsed only 0 year(s), expected at least 10. The upstre |

### update-culture — skipped
Why: delegated to the update-culture runbook (not yet a script)
Sources: `ncf_grant_results`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 46 | prices | ok | 6m 00s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### update-council-minutes — ok · marker stamped
Sources: `council_minutes`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 47 | council:scrape | ok | 24m 50s |  |
| 48 | db:load:council:pg | ok | 3s |  |
| 49 | council:index_corpus.test | ok | 22s |  |
Files changed: `data/council/HKV09/2026/HKV09-2026-prot42-r911.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r912.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r913.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r915.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r916.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r917.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r918.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r919.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r920.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r921.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r922.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r923.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r924.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r925.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r927.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r929.json`, `data/council/HKV09/2026/HKV09-2026-prot42-r931.json`, `data/council/PDV01/2026/PDV01-2026-prot19-r442.json`, `data/council/PDV01/2026/PDV01-2026-prot19-r443.json`, `data/council/PDV01/2026/PDV01-2026-prot19-r444.json` … +96

### eurostat_tourism — ok · marker stamped
Sources: `eurostat_tourism`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 50 | eurostat_tourism | ok | 4s |  |
Files changed: `data/tourism/visitors.json`

### post:procurement-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 51 | db:gen-hub-stats | ok | 16s |  |
Files changed: `data/procurement/derived/hub_stats.json`

### post:roads-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 52 | db:gen-roads-hub-stats | ok | 1s |  |
Files changed: `data/roads/derived/hub_stats.json`

### post:water-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 53 | db:gen-water-flood | ok | 5s |  |
| 54 | db:gen-water-hub-stats | ok | 1s |  |

### post:transport-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 55 | db:gen-transport-hub-stats | ok | 1s |  |
Files changed: `data/transport/derived/hub_stats.json`

### post:edu-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 56 | db:gen-edu-hub-stats | ok | 1s |  |
Files changed: `data/education/derived/hub_stats.json`

### post:health-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 57 | db:gen-health-hub-stats | ok | 940ms |  |
Files changed: `data/health/derived/hub_stats.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 58 | myarea:alerts | ok | 13s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 59 | data:map | ok | 4s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 60 | db:gen-governance-hub-stats | ok | 590ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 61 | db:gen-home-hub-stats | ok | 446ms |  |
| 62 | db:gen-home-flyover | ok | 6s |  |
| 63 | db:gen-home-price-events | ok | 10s |  |
| 64 | db:gen-home-feed | ok | 1s |  |
| 65 | home:health | ok | 458ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/hub_stats.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 66 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 67 | db:check-cloud | ok | 2s |  |

## Findings
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261203T054116Z-5bd4/066-db_check-generated.log
- db:check-cloud exited 1: it found something — read logs/pipeline/20261203T054116Z-5bd4/067-db_check-cloud.log

## Timings vs median
Sum of step durations: 3h 00m 01s over 67 step(s).
- slower than usual: watcher › watch 15m 32s vs median 6m 35s
- slower than usual: update-rollcall › rollcall:scrape 5m 32s vs median 2m 20s
- slower than usual: kzk_appeals › kzk:gates 22s vs median 11s
- slower than usual: update-funds › funds:ingest 58s vs median 18s
- slower than usual: update-funds › funds:ingest-projects 3m 17s vs median 1m 16s
- slower than usual: update-funds › funds:clean-delivery 52s vs median 13s
- slower than usual: fiscal_council_bg › fiscal-council:triage 1m 10s vs median 8s
- slower than usual: update-council-minutes › council:scrape 24m 50s vs median 10m 45s
- slower than usual: update-council-minutes › council:index_corpus.test 22s vs median 12s

## Publish decision
**HELD**
- held: update-financing: financing:scrape_index failed

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261203T054116Z-5bd4/failures/045-financing_scrape_index.md
# publish held — fix the failures above, then: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261203T054116Z-5bd4
```
