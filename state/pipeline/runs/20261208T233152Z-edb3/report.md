# Pipeline ingest run — 20261208T233152Z-edb3
Started 2026-12-08T23:32:35.802Z · ended 2026-12-09T01:20:38.823Z · git a047d97368 → 297efb2589

## Verdict
**DEGRADED** (exit 0) — 4 unit(s): 2 ok · 0 partial · 0 failed · 1 blocked · 0 needs operator · 1 skipped

**Performance regression:** 1 step(s) ran 4× or more over their median:
- post:data-map › data:map: 8m 03s vs median 6s (87×)

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — ok
Summary: 1 changed, 141 skipped, 2 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 7s |  |

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | data:map | ok | 8m 03s |  |
Files changed: `data/data_map.json`

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- unrouted watcher sources: tender_document_route
- post-step(s) owed by an earlier run, re-run now: data-map

## Timings vs median
Sum of step durations: 8m 10s over 2 step(s).
- slower than usual: post:data-map › data:map 8m 03s vs median 6s

## Publish decision
**GO**
Published in this run: exit 0 (ok) · publish report `state/pipeline/runs/20261208T234041Z-64fb/report.md`

## Next commands
```bash
pnpm run pipeline:report --session 20261208T233152Z-edb3
```
