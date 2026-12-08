# Pipeline ingest run — 20261208T123620Z-f537
Started 2026-12-08T12:39:27.500Z · ended 2026-12-08T14:34:35.899Z · git f0891e214d → 94b6f31d75

## Verdict
**FAILED** (exit 1) — 14 unit(s): 11 ok · 0 partial · 1 failed · 1 blocked · 0 needs operator · 1 skipped

**Performance regression:** 4 step(s) ran 4× or more over their median:
- update-open-calls › opencalls:interreg: 6m 05s vs median 19s (19×)
- update-prices › prices: 1h 20m 59s vs median 8m 20s (10×)
- post:myarea-alerts › myarea:alerts: 4m 26s vs median 18s (14×)
- post:home › db:gen-home-flyover: 9m 11s vs median 7s (76×)
Several unrelated steps regressed together — suspect the machine, not the loaders: check the Docker VM disk/memory (`docker stats`, `docker system df`), local Postgres crash-resets (`docker logs electionsbg-pg | grep 'exit code'`) and whether pgdata is on the external drive.

## Failures
- **post:data-map › data:map** — error, exit 1 after 1s; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `Add each to the owning DatasetDef's tables[] in model.ts — or, if it is scratch, ingest plumbing or an operator override, to UNCLAIMED with the reason. A whole corpus with no node is a MISSING DATASET, not an UNCLAIMED entry.`
  Repair packet: `state/pipeline/runs/20261208T123620Z-f537/failures/021-data_map.md` · log `logs/pipeline/20261208T123620Z-f537/021-data_map.log`

## Needs operator
_(none)_

## Needs agent
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — ok
Summary: 8 changed, 100 skipped, 36 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 2m 56s |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-open-calls — ok · marker stamped
Sources: `interreg_calls`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | opencalls:az | ok | 25s |  |
| 3 | opencalls:interreg | ok | 6m 05s |  |
| 4 | db:load:open-calls:pg | ok | 4s |  |
| 5 | open_calls.data.test | ok | 30s |  |
Files changed: `data/opencalls/az.json`, `data/opencalls/interreg.json`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | zdoi:fetch --refresh | ok | 8m 28s |  |
| 7 | db:load:zdoi:pg | ok | 1m 48s |  |
| 8 | zdoi.data.test | ok | 26s |  |

### update-macro — ok · marker stamped
Sources: `eurostat`
Summary: 6 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 9 | fetch_eurostat | ok | 19s |  |
| 10 | fetch_cofog | ok | 7s |  |
| 11 | fetch_eu_peers | ok | 14s |  |
| 12 | fetch_food_pli | ok | 2s |  |
| 13 | admin:build-context | ok | 483ms |  |
| 14 | social:poverty_impact | ok | 778ms |  |
Files changed: `data/administration/context.json`, `data/cofog.json`, `data/macro.json`, `data/macro_peers.json`, `data/social/poverty_impact.json`

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`, `ncipd_flu_weekly`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | vaccines:snapshot --only his | ok | 4s |  |
| 16 | vaccines:snapshot --only infoapp | ok | 11s |  |
| 17 | vaccines:snapshot --only ncipd | ok | 3s |  |
| 18 | db:load:vaccines:pg | ok | 7s |  |
Files changed: `data/health/vaccines/flu_weeks.jsonl`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 19 | prices | ok | 1h 20m 59s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 20 | myarea:alerts | ok | 4m 26s |  |

### post:data-map — failed
Why: data:map failed

| # | step | status | time | note |
|---|---|---|---|---|
| 21 | data:map | error | 1s | Add each to the owning DatasetDef's tables[] in model.ts — or, if it is scratch, ingest plumbing or an operator override, to UNCLAIMED with the reason. A whole  |

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 22 | db:gen-governance-hub-stats | ok | 5s |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 23 | db:gen-home-hub-stats | ok | 472ms |  |
| 24 | db:gen-home-flyover | ok | 9m 11s |  |
| 25 | db:gen-home-price-events | ok | 1m 22s |  |
| 26 | db:gen-home-feed | ok | 1s |  |
| 27 | home:health | ok | 449ms |  |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 28 | db:check-generated | ok | 970ms |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 29 | db:check-cloud | ok | 4s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261208T123620Z-f537/028-db_check-generated.log
- db:check-cloud exited 1: it found something — read logs/pipeline/20261208T123620Z-f537/029-db_check-cloud.log
- post-step(s) owed to the next run: data-map (state/pipeline/owed_post_steps.json)

## Timings vs median
Sum of step durations: 1h 58m 02s over 29 step(s).
- slower than usual: update-open-calls › opencalls:interreg 6m 05s vs median 19s
- slower than usual: update-zdoi › db:load:zdoi:pg 1m 48s vs median 42s
- slower than usual: update-prices › prices 1h 20m 59s vs median 8m 20s
- slower than usual: post:myarea-alerts › myarea:alerts 4m 26s vs median 18s
- slower than usual: post:home › db:gen-home-flyover 9m 11s vs median 7s

## Publish decision
**HELD**
- held: post-step data-map: data:map failed

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261208T123620Z-f537/failures/021-data_map.md
# publish held — fix the failures above, then: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261208T123620Z-f537
```
