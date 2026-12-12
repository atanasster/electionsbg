# Pipeline ingest run — 20261212T005203Z-9e51
Started 2026-12-12T00:52:13.527Z · ended 2026-12-12T00:52:13.603Z · git 443ca04ae0 → 443ca04ae0

## Verdict
**DEGRADED** (exit 0) — 1 unit(s): 0 ok · 0 partial · 0 failed · 1 blocked · 0 needs operator · 0 skipped

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### eop_dossier — blocked
Why: egress:bg: exit IP country US; КЗК, АСП and ГИТ answer only a Bulgarian exit — and no BG proxy answered (CLAUDE.md, "Bulgarian egress via the Mac mini")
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
pnpm run pipeline:report --session 20261212T005203Z-9e51
```
