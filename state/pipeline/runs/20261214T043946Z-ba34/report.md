# Pipeline publish run — 20261214T043946Z-ba34
Started 2026-12-14T04:39:46.028Z · ended 2026-12-14T05:46:06.608Z · git 7c9c121051 → 7c9c121051

## Verdict
**CLEAN** (exit 0) — 3 unit(s): 3 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 1 step(s) ran 4× or more over their median:
- cloud › db:load:subcontractors:pg:cloud: 59m 11s vs median 2m 44s (22×)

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
| 1 | bucket:sync:paths:dry | ok | 3s |  |
| 2 | bucket:sync:paths data_map.json | ok | 3s |  |
| 3 | bucket:sync:paths home | ok | 4s |  |
| 4 | bucket:sync:paths governance/hub_stats.json | ok | 3s |  |
| 5 | bucket:gz | ok | 4s |  |

### cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 6 | db:load:place-dim:pg:cloud | ok | 5s |  |
| 7 | db:load:tender-dossier:pg:cloud --incremental | ok | 5m 26s |  |
| 8 | db:load:subcontractors:pg:cloud | ok | 59m 11s |  |
| 9 | db:load:vaccines:pg:cloud | ok | 25s |  |
| 10 | myarea:alerts:cloud | ok | 53s |  |

### verify — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 11 | db:check-generated | ok | 2s |  |
| 12 | db:check-cloud | ok | 3s |  |

## Findings
- manifest cloud order differs from CLOUD_ORDER — reordered: manifest pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run myarea:alerts:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud; run as pnpm run db:load:place-dim:pg:cloud → pnpm run db:load:tender-dossier:pg:cloud --incremental → pnpm run db:load:subcontractors:pg:cloud → pnpm run db:load:vaccines:pg:cloud → pnpm run myarea:alerts:cloud

## Timings vs median
Sum of step durations: 1h 06m 21s over 12 step(s).
- slower than usual: cloud › db:load:subcontractors:pg:cloud 59m 11s vs median 2m 44s
- slower than usual: cloud › myarea:alerts:cloud 53s vs median 32s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:report --session 20261214T043946Z-ba34
```
