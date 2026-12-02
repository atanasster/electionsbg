# Pipeline ingest run — 20261202T073505Z-295e
Started 2026-12-02T07:35:05.096Z · ended 2026-12-02T07:35:08.822Z · git c22b127ac8 → c22b127ac8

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
pnpm run pipeline:report --session 20261202T073505Z-295e
```
