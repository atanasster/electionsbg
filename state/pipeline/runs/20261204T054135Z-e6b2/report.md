# Pipeline ingest run — 20261204T054135Z-e6b2
Started 2026-12-04T05:41:35.763Z · ended 2026-12-04T05:41:37.489Z · git e4c6c5713c → e4c6c5713c

## Verdict
**FAILED** (exit 3) — 1 unit(s): 0 ok · 0 partial · 1 failed · 0 blocked · 0 needs operator · 0 skipped

## Failures
- **preflight** — failed: refused to start: disk: repo volume 3.3 GB free (min 10); Docker VM 20.6 GB free (min 8; `docker builder prune -af` frees space)

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### preflight — failed
Why: refused to start: disk: repo volume 3.3 GB free (min 10); Docker VM 20.6 GB free (min 8; `docker builder prune -af` frees space)

## Findings
- preflight refused: disk: repo volume 3.3 GB free (min 10); Docker VM 20.6 GB free (min 8; `docker builder prune -af` frees space)

## Timings vs median
Sum of step durations: 0ms over 0 step(s).
No step ran more than 1.5× its median.

## Publish decision
_(not applicable to this run)_

## Next commands
```bash
# preflight: refused to start: disk: repo volume 3.3 GB free (min 10); Docker VM 20.6 GB free (min 8; `docker builder prune -af` frees space)
pnpm run pipeline:report --session 20261204T054135Z-e6b2
```
