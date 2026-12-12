# Pipeline ingest run — 20261212T153959Z-98d2
Started 2026-12-12T15:40:43.959Z · ended 2026-12-12T15:40:49.842Z · git b405c8469d → 638e42fd5d

## Verdict
**DEGRADED** (exit 0) — 4 unit(s): 3 ok · 0 partial · 0 failed · 1 blocked · 0 needs operator · 0 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### watcher — ok
Summary: 1 changed, 3 error, 139 skipped, 1 unchanged

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | watch | ok | 34s |  |

### update-vaccines — blocked
Why: egress:bg: exit IP country US; КЗК, АСП and ГИТ answer only a Bulgarian exit — and no BG proxy answered (CLAUDE.md, "Bulgarian egress via the Mac mini")
Sources: `his_immunizations_daily`

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 2 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 3 | db:check-cloud | ok | 4s |  |

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- watcher: ofac_sanctions errored (1 run(s) in a row): The operation was aborted due to timeout
- watcher: minfin_mreports errored (2 run(s) in a row): The operation was aborted due to timeout
- watcher: iaos_air_quality errored (1 run(s) in a row): HTTP 403 Forbidden
- unrouted watcher sources: tender_document_route
- post-step(s) owed by an earlier run, re-run now: check-generated, check-cloud

## Timings vs median
Sum of step durations: 39s over 3 step(s).
No step ran more than 1.5× its median.

## Publish decision
**GO**
Published in this run: exit 0 (ok)

## Next commands
```bash
pnpm run pipeline:report --session 20261212T153959Z-98d2
```
