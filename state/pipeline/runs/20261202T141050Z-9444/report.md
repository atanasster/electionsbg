# Pipeline ingest run — 20261202T141050Z-9444
Started 2026-12-02T14:10:52.743Z · ended 2026-12-02T14:10:53.412Z · git 949581b232 → d216b32f7c

## Verdict
**CLEAN** (exit 0) — 1 unit(s): 0 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 1 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### eop_dossier — skipped · marker stamped
Why: bootstrap: marker seeded without running
Sources: `eop_procurement`

## Findings
- unrouted watcher sources: tender_document_route

## Timings vs median
Sum of step durations: 0ms over 0 step(s).
No step ran more than 1.5× its median.

## Publish decision
_(not applicable to this run)_

## Next commands
```bash
pnpm run pipeline:report --session 20261202T141050Z-9444
```
