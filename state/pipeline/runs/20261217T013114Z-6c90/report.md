# Pipeline ingest run — 20261217T013114Z-6c90
Started 2026-12-17T01:31:39.978Z · ended 2026-12-17T04:57:57.890Z · git b3b6373b75 → f6616418ff

## Verdict
**DEGRADED** (exit 4) — 20 unit(s): 16 ok · 0 partial · 0 failed · 2 blocked · 0 needs operator · 2 skipped

**Performance regression:** 2 step(s) ran 4× or more over their median:
- update-funds › funds:parity: 8m 07s vs median 1m 15s (6×)
- update-funds › funds:interreg-auto: 55m 00s vs median 13m 22s (4×)

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, cprs_register, ted_bg, adfi_inspections. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run cprs:ingest --apply --refresh → pnpm run db:load:cprs:pg → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg → pnpm run adfi:ingest --apply → pnpm run db:load:adfi:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`
- **update-budget** (run-runbook): Run update-budget for policy_baseline_local. Planned steps: pnpm exec tsx scripts/budget/run_consumption_coicop.ts → pnpm exec tsx scripts/budget/run_policy_baseline.ts → pnpm run db:load:budget:pg → pnpm run db:load:budget-muni:pg → pnpm run db:load:budget-hub:pg → pnpm run db:load:budget-named:pg → pnpm run budget:dv-decrees → pnpm run db:load:budget-decrees:pg. Runbook: `.claude/skills/update-budget/SKILL.md`

## What ran
### watcher — ok
Summary: 1 changed, 141 skipped, 2 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 12s |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `cprs_register`, `ted_bg`, `adfi_inspections`

### kzk_appeals — ok · marker stamped
Sources: `kzk_appeals`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | kzk_appeals | ok | 1m 48s |  |
| 3 | kzk:gates | ok | 20s |  |
| 4 | kzk:summary | ok | 1s |  |
Files changed: `data/procurement/derived/kzk_appeals_summary.json`

### kzk_decisions — ok · marker stamped
Sources: `kzk_decisions`
Summary: 5 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | kzk:decisions | ok | 50s |  |
| 6 | db:load:kzk-decisions:pg | ok | 2s |  |
| 7 | kzk:rejoin | ok | 1m 38s |  |
| 8 | kzk:gates | ok | 22s |  |
| 9 | kzk:summary | ok | 1s |  |
Files changed: `data/procurement/derived/kzk_appeals_summary.json`, `data/procurement/derived/kzk_baselines.json`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-funds — ok · marker stamped
Sources: `isun_eu_funds`, `isun_eu_funds_projects`, `keep_eu_interreg`, `isun_clean_delivery`
Summary: 17 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 10 | funds:ingest | ok | 1m 21s |  |
| 11 | funds:ingest-projects | ok | 4m 19s |  |
| 12 | build_geo_pins | ok | 3s |  |
| 13 | db:load:funds:pg | ok | 1m 45s |  |
| 14 | db:load:grant-links:pg | ok | 5s |  |
| 15 | db:load:funds-fit:pg | ok | 2s |  |
| 16 | funds:parity | ok | 8m 07s |  |
| 17 | funds:interreg-auto | ok | 55m 00s |  |
| 18 | db:load:place-dim:pg | ok | 1s |  |
| 19 | db:load:interreg:pg | ok | 11s |  |
| 20 | funds:clean-delivery | ok | 1m 17s |  |
| 21 | db:load:clean-delivery:pg | ok | 2s |  |
| 22 | db:load:persons-browse:pg | ok | 1m 02s |  |
| 23 | db:load:person-search:pg | ok | 49s |  |
| 24 | db:load:graph:pg | ok | 40s |  |
| 25 | db:load:agri-hub-stats:pg | ok | 46s |  |
| 26 | db:load:tr-company-place:pg | ok | 28s |  |
Files changed: `data/funds/beneficiaries/0.json`, `data/funds/beneficiaries/1.json`, `data/funds/beneficiaries/2.json`, `data/funds/beneficiaries/3.json`, `data/funds/beneficiaries/4.json`, `data/funds/beneficiaries/5.json`, `data/funds/beneficiaries/6.json`, `data/funds/beneficiaries/7.json`, `data/funds/beneficiaries/8.json`, `data/funds/beneficiaries/9.json`, `data/funds/beneficiaries/_x.json`, `data/funds/clean_delivery.json`, `data/funds/derived/absorption.json`, `data/funds/derived/integrity.json`, `data/funds/derived/mp_connected.json`, `data/funds/derived/political_links.json`, `data/funds/derived/sankey.json`, `data/funds/index.json`, `data/funds/interreg/index.json`, `data/funds/interreg/operations.json` … +132

### update-budget — skipped
Why: delegated to the update-budget runbook (not yet a script)
Sources: `policy_baseline_local`

### update-administration — blocked
Why: runs after update-budget, which is delegated to an agent
Sources: `iisda_services`

### post:procurement-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 27 | db:gen-hub-stats | ok | 29s |  |
Files changed: `data/procurement/derived/hub_stats.json`

### post:roads-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 28 | db:gen-roads-hub-stats | ok | 2s |  |
Files changed: `data/roads/derived/hub_stats.json`

### post:water-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 29 | db:gen-water-flood | ok | 8s |  |
| 30 | db:gen-water-hub-stats | ok | 3s |  |
Files changed: `data/water/derived/hub_stats.json`

### post:transport-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 31 | db:gen-transport-hub-stats | ok | 2s |  |
Files changed: `data/transport/derived/hub_stats.json`

### post:edu-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 32 | db:gen-edu-hub-stats | ok | 2s |  |
Files changed: `data/education/derived/hub_stats.json`

### post:health-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 33 | db:gen-health-hub-stats | ok | 2s |  |
Files changed: `data/health/derived/hub_stats.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 34 | myarea:alerts | ok | 29s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 35 | data:map | ok | 7s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 36 | db:gen-governance-hub-stats | ok | 1s |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 37 | db:gen-home-hub-stats | ok | 711ms |  |
| 38 | db:gen-home-flyover | ok | 16s |  |
| 39 | db:gen-home-price-events | ok | 20s |  |
| 40 | db:gen-home-feed | ok | 2s |  |
| 41 | home:health | ok | 497ms |  |

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 42 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 43 | db:check-cloud | ok | 4s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- preflight docker-vm: Docker VM 11.6 GB; 17 other container(s) use 5532 MB (agentgarm-hhs-rig-clickhouse 1241 MB, agentgarm-ci-local-full-central-19572-clickhouse 1201 MB, ravno120-extract-worker-qa 1170 MB, ravno120-extract-worker-qa-s5 462 MB); local Postgres crash-reset 0× in 24 h — other projects hold over 40% of the VM's memory; stop what is idle before a heavy run
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261217T013114Z-6c90/042-db_check-generated.log

## Timings vs median
Sum of step durations: 1h 23m 20s over 43 step(s).
- slower than usual: kzk_appeals › kzk_appeals 1m 48s vs median 36s
- slower than usual: kzk_decisions › kzk:decisions 50s vs median 13s
- slower than usual: kzk_decisions › kzk:rejoin 1m 38s vs median 42s
- slower than usual: kzk_decisions › kzk:gates 22s vs median 14s
- slower than usual: update-funds › funds:ingest 1m 21s vs median 20s
- slower than usual: update-funds › funds:ingest-projects 4m 19s vs median 1m 22s
- slower than usual: update-funds › db:load:funds:pg 1m 45s vs median 34s
- slower than usual: update-funds › funds:parity 8m 07s vs median 1m 15s
- slower than usual: update-funds › funds:interreg-auto 55m 00s vs median 13m 22s
- slower than usual: update-funds › db:load:interreg:pg 11s vs median 6s
- slower than usual: update-funds › funds:clean-delivery 1m 17s vs median 14s
- slower than usual: update-funds › db:load:persons-browse:pg 1m 02s vs median 15s
- slower than usual: update-funds › db:load:person-search:pg 49s vs median 20s
- slower than usual: update-funds › db:load:graph:pg 40s vs median 12s
- slower than usual: update-funds › db:load:agri-hub-stats:pg 46s vs median 19s
- slower than usual: update-funds › db:load:tr-company-place:pg 28s vs median 10s
- slower than usual: post:procurement-hub-stats › db:gen-hub-stats 29s vs median 16s
- slower than usual: post:home › db:gen-home-flyover 16s vs median 10s

## Publish decision
**GO**
Published in this run: exit 1 (FAILED — the manifest is left pending) · publish report `state/pipeline/runs/20261217T025455Z-b60a/report.md`

## Next commands
```bash
# the publish failed — read state/pipeline/runs/20261217T025455Z-b60a/report.md, fix, then resume: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261217T013114Z-6c90
```
