# Pipeline ingest run — 20261213T231418Z-5521
Started 2026-12-13T23:14:18.575Z · ended 2026-12-13T23:14:23.609Z · git 3e60b54352 → 3e60b54352

## Verdict
**FAILED** (exit 3) — 1 unit(s): 0 ok · 0 partial · 1 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
- **preflight** — failed: refused to start: pg-local: nothing listens on 127.0.0.1:5433 — start it with `pnpm run db:pg:up`

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### preflight — failed
Why: refused to start: pg-local: nothing listens on 127.0.0.1:5433 — start it with `pnpm run db:pg:up`

## Findings
- previous run 20261205T233139Z-2363 died without a report during ingest (step 7 db:load:vaccines:pg); last sign of life 2026-12-06T00:57:33.644Z — its live log is logs/pipeline/20261205T233139Z-2363/run.log, and its markers were not stamped for the unfinished work, so this run re-queues it
- preflight started local Postgres (error); it was down at the start of the run
- preflight refused: pg-local: nothing listens on 127.0.0.1:5433 — start it with `pnpm run db:pg:up`

## Timings vs median
Sum of step durations: 0ms over 0 step(s).
No step ran more than 1.5× its median.

## Publish decision
_(not applicable to this run)_

## Next commands
```bash
# preflight: refused to start: pg-local: nothing listens on 127.0.0.1:5433 — start it with `pnpm run db:pg:up`
pnpm run pipeline:report --session 20261213T231418Z-5521
```
