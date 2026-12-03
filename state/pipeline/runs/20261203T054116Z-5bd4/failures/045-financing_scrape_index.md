# Repair packet — update-financing › financing:scrape_index
Session `20261203T054116Z-5bd4`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-financing`
- Step: `financing:scrape_index` (phase ingest)
- Command: `pnpm exec tsx scripts/financing/scrape_index.ts`
- Result: error, exit 1, after 3s
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm exec tsx scripts/financing/scrape_index.ts
```

## 3. Evidence
First error line: `Error: Годишни финансови отчети (https://www.bulnao.government.bg/bg/kontrol-partii/otcheti-na-partii/): parsed only 0 year(s), expected at least 10. The upstream page structure likely changed — open the URL in a browser and update the parser in scripts/financing/scrape_index.ts. Refusing to overwrite data/financing/index.json with a near-empty result.`
Log `logs/pipeline/20261203T054116Z-5bd4/045-financing_scrape_index.log` — showing lines 1–24 of 24; the first error line is line 14.
```
    1  # step     financing:scrape_index
    2  # command  pnpm exec tsx scripts/financing/scrape_index.ts
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-03T08:08:54.791Z
    7  
    8  08:08:55.265   → Годишни финансови отчети (https://www.bulnao.government.bg/bg/kontrol-partii/otcheti-na-partii/)
    9  08:08:57.640     parsed 0 year(s) (minimum 10)
   10  08:08:57.642 ! /Users/atanasster/data-bg/scripts/financing/scrape_index.ts:182
   11  08:08:57.642 !     throw new Error(
   12  08:08:57.642 !           ^
   13  08:08:57.642 ! 
   14  08:08:57.642 ! Error: Годишни финансови отчети (https://www.bulnao.government.bg/bg/kontrol-partii/otcheti-na-partii/): parsed only 0 year(s), expected at least 10. The upstream page structure likely changed — open the URL in a browser and update the parser in scripts/financing/scrape_index.ts. Refusing to overwrite data/financing/index.json with a near-empty result.
   15  08:08:57.642 !     at ingestSection (/Users/atanasster/data-bg/scripts/financing/scrape_index.ts:182:11)
   16  08:08:57.642 !     at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
   17  08:08:57.642 !     at async main (/Users/atanasster/data-bg/scripts/financing/scrape_index.ts:202:19)
   18  08:08:57.642 !     at async Object.run (/Users/atanasster/data-bg/node_modules/cmd-ts/src/command.ts:186:24)
   19  08:08:57.642 !     at async runSafely (/Users/atanasster/data-bg/node_modules/cmd-ts/src/runner.ts:46:20)
   20  08:08:57.642 !     at async run (/Users/atanasster/data-bg/node_modules/cmd-ts/src/runner.ts:27:18)
   21  08:08:57.642 ! 
   22  08:08:57.642 ! Node.js v22.23.4
   23  
   24  # ended    2026-12-03T08:08:57.680Z · error · exit 1 · 2886 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/financing/scrape_index.ts`
- Local imports: `scripts/lib/upload.ts`
- Tests: _(none found next to these files)_

## 6. What changed
Recent commits touching that code:
```
ff819a17da 2026-08-21 P1: gzip the roll-call day files and the three big aggregates on the bucket
bb8a2340e9 2026-08-12 step 6: keep the PG load source off the bucket — all three upload paths, not one
be58242302 2026-07-16 upload: gzip-serve tree uploads (cp -Z), not transport-only rsync -J
fc0cd001e3 2026-05-11 data: harden ingest skills to fail loud on upstream restructure
0f9394c3a7 2026-05-11 data: add /update-financing skill + /process-watch-report orchestrator
```
Watcher state of the source(s) that triggered this run:
- `smetna_palata`: index hash 9f967df6a3fbbe29
```json
{
  "bytes": 255205
}
```
This step's last outcomes in earlier sessions:
- 2026-11-01T00:56 ok 694ms (20261031T225018Z-4df0)
- 2026-11-07T03:12 ok 579ms (20261107T024133Z-6aa7)
- 2026-11-13T06:22 ok 1s (20261113T061351Z-5c11)
- 2026-11-19T23:22 ok 883ms (20261119T224050Z-906c)
- 2026-11-26T20:17 ok 2s (20261126T194848Z-0f39)

## 7. Guidance
- Classifier hint (unknown): Exit 1 with no recognisable error — read the full log.
- The runbook for this handler: .claude/skills/update-financing/SKILL.md (troubleshooting section).
Rules a fix must NOT break:
- Never lower minimumYears — a missing year is a parser or register change to fix.

## 8. State left behind
- Marker state/ingest/update-financing.json was NOT stamped — the handler re-queues on the next run.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm exec tsx scripts/financing/scrape_index.ts` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-financing` finishes with the handler ok and its marker stamped.
