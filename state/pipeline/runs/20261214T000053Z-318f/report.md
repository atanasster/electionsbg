# Pipeline ingest run — 20261214T000053Z-318f
Started 2026-12-14T00:03:50.387Z · ended 2026-12-14T01:31:56.991Z · git fb98cb2bbc → 47453397e9

## Verdict
**DEGRADED** (exit 0) — 12 unit(s): 8 ok · 1 partial · 0 failed · 2 blocked · 0 needs operator · 1 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — partial
Why: standing problem(s): minfin_mreports failing 4 runs in a row; iaos_air_quality failing 3 runs in a row
Summary: 1 blocked, 6 changed, 6 error, 95 skipped, 36 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 2m 43s |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`

### eop_dossier — blocked
Why: egress:bg: exit IP country US; КЗК, АСП and ГИТ answer only a Bulgarian exit — and no BG proxy answered (CLAUDE.md, "Bulgarian egress via the Mac mini")
Sources: `eop_procurement`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | zdoi:fetch --refresh | ok | 5m 38s |  |
| 3 | db:load:zdoi:pg | ok | 50s |  |
| 4 | zdoi.data.test | ok | 29s |  |

### update-vaccines — blocked
Why: egress:bg: exit IP country US; КЗК, АСП and ГИТ answer only a Bulgarian exit — and no BG proxy answered (CLAUDE.md, "Bulgarian egress via the Mac mini")
Sources: `his_immunizations_daily`, `ncipd_flu_weekly`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | prices | ok | 4m 21s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | myarea:alerts | ok | 47s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 7 | data:map | ok | 6s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 8 | db:gen-governance-hub-stats | ok | 673ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 9 | db:gen-home-hub-stats | ok | 447ms |  |
| 10 | db:gen-home-flyover | ok | 14s |  |
| 11 | db:gen-home-price-events | ok | 19s |  |
| 12 | db:gen-home-feed | ok | 1s |  |
| 13 | home:health | ok | 437ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | db:check-cloud | ok | 3s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- preflight docker-vm: Docker VM 11.6 GB; 6 other container(s) use 5782 MB (agentgarm-ci-local-central-walk-45141 5153 MB, ravno120-postgres-1 214 MB, ravno120-extract-worker-1 204 MB, ai_finance_postgres 89 MB); local Postgres crash-reset 0× in 24 h — other projects hold over 40% of the VM's memory; stop what is idle before a heavy run
- watcher: egov_commerce errored (2 run(s) in a row): HTTP 403 Forbidden
- watcher: mon_ri_register errored (2 run(s) in a row): POST getResourceData → 403 Forbidden
- watcher: minfin_mreports errored (4 run(s) in a row): The operation was aborted due to timeout
- watcher: indicators_mon_dzi errored (2 run(s) in a row): HTTP 403 Forbidden
- watcher: indicators_mon_nvo errored (2 run(s) in a row): HTTP 403 Forbidden
- watcher: iaos_air_quality errored (3 run(s) in a row): HTTP 403 Forbidden
- watcher: 1 source(s) not probed from exit US: ial_shortage_list
- watcher STANDING: minfin_mreports failing 4 runs in a row
- watcher STANDING: iaos_air_quality failing 3 runs in a row
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261214T000053Z-318f/014-db_check-generated.log

## Timings vs median
Sum of step durations: 15m 35s over 15 step(s).
- slower than usual: post:myarea-alerts › myarea:alerts 47s vs median 25s

## Publish decision
**GO**
Published in this run: exit 0 (ok) · publish report `state/pipeline/runs/20261214T001645Z-a91b/report.md`

## Next commands
```bash
pnpm run pipeline:report --session 20261214T000053Z-318f
```
