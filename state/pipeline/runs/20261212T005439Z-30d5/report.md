# Pipeline ingest run — 20261212T005439Z-30d5
Started 2026-12-12T00:54:45.933Z · ended 2026-12-12T01:00:00.787Z · git d1b511cf0f → 8580490b76

## Verdict
**FAILED** (exit 1) — 7 unit(s): 5 ok · 0 partial · 2 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
- **post:check-generated › db:check-generated** — error, exit 2 after 11s; class `upstream-down`. The upstream is down or flaky — one retry later; persistent failure means a moved endpoint.
  First error: `? parliament/votes/derived/hub_stats.json UNREACHABLE could not reach the bucket: fetch failed`
  Repair packet: `state/pipeline/runs/20261212T005439Z-30d5/failures/013-db_check-generated.md` · log `logs/pipeline/20261212T005439Z-30d5/013-db_check-generated.log`
- **post:check-generated › db:check-generated › via BG proxy** — error, exit 2 after 11s; class `upstream-down`. The upstream is down or flaky — one retry later; persistent failure means a moved endpoint.
  First error: `? parliament/votes/derived/hub_stats.json UNREACHABLE could not reach the bucket: fetch failed`
  Repair packet: `state/pipeline/runs/20261212T005439Z-30d5/failures/014-db_check-generated_via_BG_proxy.md` · log `logs/pipeline/20261212T005439Z-30d5/014-db_check-generated_via_BG_proxy.log`
- **post:check-cloud › db:check-cloud** — error, exit 2 after 21s; class `proxy-down`. The Cloud SQL proxy dropped — `nc -z 127.0.0.1 5434`, then `pnpm run db:proxy:cloud`; nothing committed, re-run the step.
  First error: `` The Cloud SQL proxy is a real failure mode. Check `nc -z 127.0.0.1 5434`; restart with `pnpm run db:proxy:cloud`. ``
  Repair packet: `state/pipeline/runs/20261212T005439Z-30d5/failures/015-db_check-cloud.md` · log `logs/pipeline/20261212T005439Z-30d5/015-db_check-cloud.log`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### eop_dossier — ok · marker stamped
Sources: `eop_procurement`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | ingest_eop_dossier | ok | 11s |  |
| 2 | db:load:tender-dossier:pg | ok | 1m 36s |  |
| 3 | db:load:subcontractors:pg | ok | 23s |  |
| 4 | dossier:gates | ok | 1m 22s |  |

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | myarea:alerts | ok | 23s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | data:map | ok | 5s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 7 | db:gen-governance-hub-stats | ok | 687ms |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 8 | db:gen-home-hub-stats | ok | 468ms |  |
| 9 | db:gen-home-flyover | ok | 7s |  |
| 10 | db:gen-home-price-events | ok | 14s |  |
| 11 | db:gen-home-feed | ok | 1s |  |
| 12 | home:health | ok | 467ms |  |

### post:check-generated — failed
Why: db:check-generated failed

| # | step | status | time | note |
|---|---|---|---|---|
| 13 | db:check-generated | error | 11s | ? parliament/votes/derived/hub_stats.json UNREACHABLE could not reach the bucket: fetch failed |
| 14 | db:check-generated › via BG proxy | error | 11s | ? parliament/votes/derived/hub_stats.json UNREACHABLE could not reach the bucket: fetch failed |

### post:check-cloud — failed
Why: db:check-cloud failed

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | db:check-cloud | error | 21s | The Cloud SQL proxy is a real failure mode. Check `nc -z 127.0.0.1 5434`; restart with `pnpm run db:proxy:cloud`. |

## Findings
- unrouted watcher sources: tender_document_route
- post-step(s) owed to the next run: check-generated, check-cloud (state/pipeline/owed_post_steps.json)

## Timings vs median
Sum of step durations: 5m 08s over 15 step(s).
- slower than usual: eop_dossier › db:load:subcontractors:pg 23s vs median 7s

## Publish decision
**HELD**
- held: post-step check-generated: db:check-generated failed
- held: post-step check-cloud: db:check-cloud failed

## Next commands
```bash
# fix, then re-run: see state/pipeline/runs/20261212T005439Z-30d5/failures/013-db_check-generated.md
# fix, then re-run: see state/pipeline/runs/20261212T005439Z-30d5/failures/014-db_check-generated_via_BG_proxy.md
# fix, then re-run: see state/pipeline/runs/20261212T005439Z-30d5/failures/015-db_check-cloud.md
# publish held — fix the failures above, then: pnpm run pipeline:publish
pnpm run pipeline:report --session 20261212T005439Z-30d5
```
