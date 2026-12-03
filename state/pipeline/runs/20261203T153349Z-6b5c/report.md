# Pipeline publish run — 20261203T153349Z-6b5c
Started 2026-12-03T15:33:49.164Z · ended 2026-12-03T15:39:41.655Z · git b36cb043f9 → b36cb043f9

## Verdict
**CLEAN** (exit 0) — 2 unit(s): 2 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### bucket — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | bucket:sync:paths:dry | ok | 10s |  |
| 2 | bucket:sync:paths polls | ok | 7s |  |
| 3 | bucket:sync:paths financing | ok | 6s |  |
| 4 | bucket:gz | ok | 5m 26s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | db:check-generated | ok | 4s |  |

## Findings
_(none)_

## Timings vs median
Sum of step durations: 5m 52s over 5 step(s).
- slower than usual: bucket › bucket:gz 5m 26s vs median 2m 44s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261203T153349Z-6b5c
```
