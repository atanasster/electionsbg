# Pipeline ingest run — 20261205T001136Z-1efe
Started 2026-12-05T00:22:15.608Z · ended 2026-12-05T04:21:04.696Z · git 7f1f3ae507 → 4c1c0eac7b

## Verdict
**DEGRADED** (exit 0) — 20 unit(s): 17 ok · 0 partial · 0 failed · 1 blocked · 0 needs operator · 2 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
- **update-rollcall** (pin-rollcall-counts): Update the four pinned counts in scripts/db/tests/rollcall.data.test.ts from the loader output. Runbook: `.claude/skills/update-rollcall/SKILL.md (Step 5c)`
- **update-procurement** (run-runbook): Run update-procurement for egov_procurement, eop_procurement, ted_bg. Planned steps: pnpm run procurement:ingest-legacy --discover → pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`
- **update-budget** (run-runbook): Run update-budget for egov_budget_execution, eurostat_policy. Planned steps: pnpm run budget:ingest → pnpm exec tsx scripts/budget/__write_fy2026_frame.ts → pnpm exec tsx scripts/budget/run_consumption_coicop.ts → pnpm exec tsx scripts/budget/run_policy_baseline.ts → pnpm run db:load:budget:pg → pnpm run db:load:budget-muni:pg → pnpm run db:load:budget-hub:pg → pnpm run db:load:budget-named:pg → pnpm run budget:dv-decrees → pnpm run db:load:budget-decrees:pg. Runbook: `.claude/skills/update-budget/SKILL.md`

## What ran
### watcher — ok
Summary: 19 changed, 77 skipped, 48 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 10m 32s |  |

### update-rollcall — ok · marker stamped
Sources: `parliament_votes`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | rollcall:scrape | ok | 5m 47s |  |
| 3 | parliament:bills | ok | 6m 51s |  |
| 4 | db:load:rollcall:pg | ok | 1m 07s |  |
| 5 | db:load:rollcall-derived:pg | ok | 4m 33s |  |
Files changed: `data/parliament/bills/ns52.json`, `data/parliament/votes/derived/attendance.json`, `data/parliament/votes/derived/cohesion.json`, `data/parliament/votes/derived/dissents.json`, `data/parliament/votes/derived/embedding.json`, `data/parliament/votes/derived/hub_feed/44.json`, `data/parliament/votes/derived/hub_feed/45.json`, `data/parliament/votes/derived/hub_feed/46.json`, `data/parliament/votes/derived/hub_feed/47.json`, `data/parliament/votes/derived/hub_feed/48.json`, `data/parliament/votes/derived/hub_feed/49.json`, `data/parliament/votes/derived/hub_feed/50.json`, `data/parliament/votes/derived/hub_feed/51.json`, `data/parliament/votes/derived/hub_feed/52.json`, `data/parliament/votes/derived/hub_stats.json`, `data/parliament/votes/derived/important_votes/44.json`, `data/parliament/votes/derived/important_votes/45.json`, `data/parliament/votes/derived/important_votes/46.json`, `data/parliament/votes/derived/important_votes/47.json`, `data/parliament/votes/derived/important_votes/48.json` … +37

### tr-daily-refresh — ok · marker stamped
Sources: `egov_commerce`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts | ok | 9m 57s |  |
| 7 | tr:daily-refresh › db:pg:up | ok | 778ms |  |
| 8 | tr:daily-refresh › db:load:tr:pg | ok | 4m 21s |  |
| 9 | tr:daily-refresh › db:load:cr-founding:pg | ok | 579ms |  |
| 10 | tr:daily-refresh › db:load:cr-nkid:pg | ok | 613ms |  |
| 11 | tr:daily-refresh › db:load:graph:pg | ok | 18s |  |
| 12 | tr:daily-refresh › db:load:tr-company-place:pg | ok | 12s |  |
| 13 | tr:daily-refresh › db:load:tr-announced-acts:pg | ok | 3s |  |
| 14 | db:load:company-founded:pg | ok | 717ms |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `egov_procurement`, `eop_procurement`, `ted_bg`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | zdoi:fetch --refresh | ok | 1h 39m 17s |  |
| 16 | db:load:zdoi:pg | ok | 59s |  |
| 17 | zdoi.data.test | ok | 17s |  |

### update-budget — skipped
Why: delegated to the update-budget runbook (not yet a script)
Sources: `egov_budget_execution`, `eurostat_policy`

### update-macro — ok · marker stamped
Sources: `eurostat`
Summary: 6 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 18 | fetch_eurostat | ok | 15s |  |
| 19 | fetch_cofog | ok | 4s |  |
| 20 | fetch_eu_peers | ok | 12s |  |
| 21 | fetch_food_pli | ok | 2s |  |
| 22 | admin:build-context | ok | 660ms |  |
| 23 | social:poverty_impact | ok | 991ms |  |
Files changed: `data/administration/context.json`, `data/cofog.json`, `data/macro.json`, `data/macro_peers.json`, `data/social/poverty_impact.json`

### update-regional — ok · marker stamped
Sources: `nsi_regional`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 24 | regional:eurostat | ok | 19s |  |
| 25 | regional:az | ok | 797ms |  |
| 26 | regional:nsi | ok | 6s |  |
Files changed: `data/regional.json`

### update-nzok — ok · marker stamped
Sources: `nzok_hospital_bmp`, `nzok_drug_quarterly`, `nzok_drug_unit_prices`, `mh_eeof_quarterly`, `nzok_activities`
Summary: 11 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 27 | data:nzok --hospitals | ok | 6s |  |
| 28 | db:load:nzok-hospital:pg | ok | 14s |  |
| 29 | db:load:nzok-hospital-map:pg | ok | 1s |  |
| 30 | data:nzok --drugs | ok | 15s |  |
| 31 | db:load:nzok-drug-quarterly:pg | ok | 1s |  |
| 32 | data:nzok --drug-prices | ok | 33s |  |
| 33 | db:load:nzok-drug-prices:pg | ok | 1s |  |
| 34 | data:nzok --eeof | ok | 5s |  |
| 35 | db:load:nzok-financials:pg | ok | 1s |  |
| 36 | data:nzok --activities | ok | 30s |  |
| 37 | db:load:nzok-activities:pg | ok | 15s |  |
Files changed: `data/budget/nzok/activities_overview.json`, `data/budget/nzok/drug_quarterly.json`, `data/budget/nzok/drug_reimbursement.json`, `data/budget/nzok/hospital_payments.json`, `data/budget/nzok/hospital_reimbursement_by_eik.json`

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`, `ial_shortage_list`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 38 | vaccines:snapshot --only his | ok | 5s |  |
| 39 | vaccines:snapshot --only infoapp | ok | 4s |  |
| 40 | vaccines:snapshot --only sespa | ok | 4s |  |
| 41 | db:load:vaccines:pg | ok | 3s |  |
Files changed: `data/health/vaccines/his_daily.jsonl`, `data/health/vaccines/shortage_weeks.jsonl`

### update-financing — ok · marker stamped
Sources: `smetna_palata`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 42 | financing:scrape_index | ok | 2s |  |
Files changed: `data/financing/index.json`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 43 | prices | ok | 13m 37s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### post:health-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 44 | db:gen-health-hub-stats | ok | 11s |  |
Files changed: `data/health/derived/hub_stats.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 45 | myarea:alerts | ok | 15s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 46 | data:map | ok | 5s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 47 | db:gen-governance-hub-stats | ok | 624ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 48 | db:gen-home-hub-stats | ok | 211ms |  |
| 49 | db:gen-home-flyover | ok | 8s |  |
| 50 | db:gen-home-price-events | ok | 13s |  |
| 51 | db:gen-home-feed | ok | 1s |  |
| 52 | home:health | ok | 220ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 53 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 54 | db:check-cloud | ok | 2s |  |

## Findings
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261205T001136Z-1efe/053-db_check-generated.log

## Timings vs median
Sum of step durations: 2h 42m 15s over 54 step(s).
- slower than usual: watcher › watch 10m 32s vs median 6m 39s
- slower than usual: update-rollcall › rollcall:scrape 5m 47s vs median 2m 21s
- slower than usual: update-rollcall › parliament:bills 6m 51s vs median 4m 25s
- slower than usual: update-rollcall › db:load:rollcall:pg 1m 07s vs median 19s
- slower than usual: update-rollcall › db:load:rollcall-derived:pg 4m 33s vs median 1m 36s
- slower than usual: update-nzok › data:nzok --drug-prices 33s vs median 19s
- slower than usual: update-prices › prices 13m 37s vs median 8m 06s

## Publish decision
**GO**
Published in this run: exit 0 (ok) · publish report `state/pipeline/runs/20261205T025408Z-a8a7/report.md`

## Next commands
```bash
pnpm run pipeline:report --session 20261205T001136Z-1efe
```
