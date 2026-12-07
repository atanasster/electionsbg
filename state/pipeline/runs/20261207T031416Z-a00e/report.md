# Pipeline ingest run — 20261207T031416Z-a00e
Started 2026-12-07T03:21:45.360Z · ended 2026-12-07T07:28:51.253Z · git ad80091e61 → af1332bb84

## Verdict
**FAILED** (exit 1) — 19 unit(s): 12 ok · 0 partial · 1 failed · 3 blocked · 0 needs operator · 3 skipped

## Failures
- **post:home › home:health** — error, exit 1 after 462ms; class `unknown`. Exit 1 with no recognisable error — read the full log.
  First error: `home: stale — opencalls: last moved 2026-10-21, 46d behind, ceiling 45d`
  Repair packet: `state/pipeline/runs/20261207T031416Z-a00e/failures/033-home_health.md` · log `logs/pipeline/20261207T031416Z-a00e/033-home_health.log`

## Needs operator
- **update-polls** (polls-accept-inbox): Review data/polls/_inbox drafts with no built extractor and `pnpm run polls:accept <id>` the ones the evidence supports. Then: `pnpm run pipeline:ack update-polls polls-accept-inbox`
  Research first: For each new draft: read the agency's own post (the primary source). Accept it when it is an electoral poll whose shares, fieldwork, sample and method you completed verbatim from that post (`polls:accept <id>`, methodology bg/en filled; the AI-review step in update-polls first). A post that is not an electoral-intention survey (savings, pensions, attitudes with no vote question) is EXCLUDED with `polls:exclude --agency <A> --pub <id> --race <r> --reason …`. Search the press (news.google / mediapool / dnevnik / bTV) for a second report of the same numbers; a disagreement on any share, an unreadable chart-only value or an ambiguous base/genre is left for the operator. Older historical-backfill drafts are not part of this item.
- **update-polls** (polls-press-verify): Resolve the real article URL, capture it with `polls:fetch --url`, and lock only when a second independent outlet agrees. Then: `pnpm run pipeline:ack update-polls polls-press-verify`
  Research first: Resolve the article on the outlet itself, then search for a SECOND independent outlet reporting the same agency, fieldwork and figures. Two independent captures agreeing on every figure: capture both (`polls:fetch --url`), accept with `--locked-by third_party_consensus`, ack. One outlet only, or any figure differs: leave for the operator.
- **update-judiciary** (ivss-diff-review): Read the diff of the integrity lists and spot-check the top bank_cash_lv values against the source PDFs before publishing. Then: `pnpm run pipeline:ack update-judiciary ivss-diff-review`

## Needs agent
- **update-polls** (run-runbook): Run update-polls for polls_press. Planned steps: pnpm exec tsx scripts/polls/backlog.ts → pnpm run polls:fetch → pnpm run polls:extract → pnpm run polls:review --prepare → pnpm run polls:crosscheck → pnpm run polls:analyze → pnpm run polls:analyze --race presidential → pnpm run polls:presidential:coverage. Runbook: `.claude/skills/update-polls/SKILL.md`
- **update-judiciary** (run-runbook): Run update-judiciary for ivss_declarations. Planned steps: pnpm exec tsx scripts/judiciary/__write_declarations.ts → pnpm exec tsx scripts/judiciary/__write_magistrate_holdings.ts → pnpm run db:load:judiciary-payloads:pg → pnpm run db:load:court-load:pg → pnpm run db:load:magistrates:pg → pnpm run db:load:magistrate-filing-assets:pg → pnpm run db:load:judicial-bodies:pg. Runbook: `.claude/skills/update-judiciary/SKILL.md`
- **update-procurement** (run-runbook): Run update-procurement for eop_procurement, ted_bg. Planned steps: pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply → pnpm run procurement:ingest → pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply → pnpm exec tsx scripts/procurement/eop_field_map.ts --apply → pnpm exec tsx scripts/procurement/by_id_shards.ts → pnpm exec tsx scripts/procurement/ingest_anexi.ts → pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply → pnpm run proc:backfill-unp:apply → pnpm run proc:reconcile:apply → pnpm exec tsx scripts/procurement/rebuild_from_cache.ts → pnpm exec tsx scripts/procurement/contract_index.ts → pnpm exec tsx scripts/procurement/rebuild_derived.ts → pnpm run db:refresh → pnpm run ted:ingest --apply → pnpm run db:load:ted:pg. Runbook: `.claude/skills/update-procurement/SKILL.md`

## What ran
### watcher — ok
Summary: 12 changed, 1 error, 89 skipped, 42 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 7m 20s |  |

### update-polls — skipped
Why: delegated to the update-polls runbook (not yet a script)
Sources: `polls_press`

### tr-daily-refresh — ok · marker stamped
Sources: `egov_commerce`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts | ok | 39m 52s |  |
| 3 | tr:daily-refresh › db:pg:up | ok | 482ms |  |
| 4 | tr:daily-refresh › db:load:tr:pg | ok | 32m 47s |  |
| 5 | tr:daily-refresh › db:load:cr-founding:pg | ok | 763ms |  |
| 6 | tr:daily-refresh › db:load:cr-nkid:pg | ok | 1s |  |
| 7 | tr:daily-refresh › db:load:graph:pg | ok | 5m 15s |  |
| 8 | tr:daily-refresh › db:load:tr-company-place:pg | ok | 39s |  |
| 9 | tr:daily-refresh › db:load:tr-announced-acts:pg | ok | 1m 04s |  |
| 10 | db:load:company-founded:pg | ok | 3s |  |

### update-judiciary — skipped
Why: delegated to the update-judiciary runbook (not yet a script)
Sources: `ivss_declarations`

### update-persons — blocked
Why: runs after update-judiciary, which is delegated to an agent
Sources: `ivss_declarations`

### update-procurement — skipped
Why: delegated to the update-procurement runbook (not yet a script)
Sources: `eop_procurement`, `ted_bg`

### eop_dossier — blocked
Why: runs after update-procurement, which is delegated to an agent
Sources: `eop_procurement`

### update-zdoi — ok · marker stamped
Sources: `zdoi_pitay`
Summary: 3 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 11 | zdoi:fetch --refresh | ok | 1h 41m 59s |  |
| 12 | db:load:zdoi:pg | ok | 1m 30s |  |
| 13 | zdoi.data.test | ok | 14s |  |

### update-macro — ok · marker stamped
Sources: `eurostat`
Summary: 6 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | fetch_eurostat | ok | 3m 58s |  |
| 15 | fetch_cofog | ok | 13s |  |
| 16 | fetch_eu_peers | ok | 14m 21s |  |
| 17 | fetch_food_pli | ok | 2s |  |
| 18 | admin:build-context | ok | 469ms |  |
| 19 | social:poverty_impact | ok | 897ms |  |
Files changed: `data/administration/context.json`, `data/cofog.json`, `data/macro.json`, `data/macro_peers.json`, `data/social/poverty_impact.json`

### update-vaccines — ok · marker stamped
Sources: `his_immunizations_daily`, `his_immunization_app`, `ncipd_flu_weekly`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 20 | vaccines:snapshot --only his | ok | 4s |  |
| 21 | vaccines:snapshot --only infoapp | ok | 5s |  |
| 22 | vaccines:snapshot --only ncipd | ok | 3s |  |
| 23 | db:load:vaccines:pg | ok | 4s |  |
Files changed: `data/health/vaccines/flu_weeks.jsonl`, `data/health/vaccines/his_daily.jsonl`

### update-energy — ok · marker stamped
Sources: `ember_generation`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 24 | energy:generation | ok | 3s |  |
Files changed: `data/energy/generation.json`

### update-prices — ok · marker stamped
Sources: `kzp_prices`
Summary: 1 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 25 | prices | ok | 40m 53s |  |
Files changed: `data/data-changes.json`, `data/prices/product_slugs.json`

### update-council-minutes — blocked
Why: runs after update-persons, which is blocked
Sources: `council_minutes`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 26 | myarea:alerts | ok | 1m 04s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 27 | data:map | ok | 31s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 28 | db:gen-governance-hub-stats | ok | 3s |  |
Files changed: `data/governance/hub_stats.json`

### post:home — failed
Why: home:health failed

| # | step | status | time | note |
|---|---|---|---|---|
| 29 | db:gen-home-hub-stats | ok | 454ms |  |
| 30 | db:gen-home-flyover | ok | 1m 19s |  |
| 31 | db:gen-home-price-events | ok | 44s |  |
| 32 | db:gen-home-feed | ok | 1s |  |
| 33 | home:health | error | 462ms | home: stale — opencalls: last moved 2026-10-21, 46d behind, ceiling 45d |
Files changed: `data/home/feed.json`, `data/home/flyover.json`, `data/home/price_events.json`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 34 | db:check-generated | ok | 3s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 35 | db:check-cloud | ok | 2s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- watcher: isun_procedures errored (1 run(s) in a row): fetch failed (retried: via BG proxy: fetch failed)
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261207T031416Z-a00e/034-db_check-generated.log
- post-step(s) owed to the next run: home (state/pipeline/owed_post_steps.json)
- left uncommitted (written by a failed handler or post-step): data/home/feed.json, data/home/flyover.json, data/home/price_events.json

## Timings vs median
Sum of step durations: 4h 14m 23s over 35 step(s).
- slower than usual: tr-daily-refresh › tr:daily-refresh › tsx ./scripts/declarations/tr/daily_refresh.ts 39m 52s vs median 7m 32s
- slower than usual: tr-daily-refresh › tr:daily-refresh › db:load:tr:pg 32m 47s vs median 3m 11s
- slower than usual: tr-daily-refresh › tr:daily-refresh › db:load:graph:pg 5m 15s vs median 18s
- slower than usual: tr-daily-refresh › tr:daily-refresh › db:load:tr-company-place:pg 39s vs median 11s
- slower than usual: update-zdoi › db:load:zdoi:pg 1m 30s vs median 41s
- slower than usual: update-macro › fetch_eurostat 3m 58s vs median 17s
- slower than usual: update-macro › fetch_eu_peers 14m 21s vs median 13s
- slower than usual: update-prices › prices 40m 53s vs median 8m 13s
- slower than usual: post:myarea-alerts › myarea:alerts 1m 04s vs median 17s
- slower than usual: post:data-map › data:map 31s vs median 6s
- slower than usual: post:home › db:gen-home-flyover 1m 19s vs median 7s

## Publish decision
**HELD**
- held: post-step home: home:health failed

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261207T031416Z-a00e/failures/033-home_health.md
# publish held — fix the failures above, then: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261207T031416Z-a00e
```
