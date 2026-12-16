# Repair packet — kzk_appeals › kzk_appeals
Session `20261216T154541Z-4851`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `kzk_appeals`
- Step: `kzk_appeals` (phase ingest)
- Command: `pnpm exec tsx scripts/procurement/kzk_appeals.ts --year 2026 --apply`
- Result: error, exit 1, after 18s
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm exec tsx scripts/procurement/kzk_appeals.ts --year 2026 --apply
```

## 3. Evidence
First error line: `page.waitForTimeout: Target page, context or browser has been closed`
Log `logs/pipeline/20261216T154541Z-4851/011-kzk_appeals.log` — showing lines 1–31 of 31; the first error line is line 20.
```
    1  # step     kzk_appeals
    2  # command  pnpm exec tsx scripts/procurement/kzk_appeals.ts --year 2026 --apply
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  60 min
    6  # egress   via BG proxy mac:8118
    7  # started  2026-12-16T15:53:59.266Z
    8  
    9  15:53:59.686 ! (node:94820) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   10  15:53:59.686 ! (Use `node --trace-warnings ...` to show where the warning was created)
   11  15:53:59.851 ! (node:94855) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   12  15:53:59.851 ! (Use `node --trace-warnings ...` to show where the warning was created)
   13  15:54:00.023 ! (node:94855) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   14  15:54:00.023 ! (Use `node --trace-warnings ...` to show where the warning was created)
   15  15:54:00.298 !   … kzk: incremental mode — 8426 complaint(s) already in the target DB; will stop at the first fully-known page (pass --full to force a complete crawl)
   16  15:54:17.082 ! node:internal/process/promises:394
   17  15:54:17.083 !     triggerUncaughtException(err, true /* fromPromise */);
   18  15:54:17.083 !     ^
   19  15:54:17.083 ! 
   20  15:54:17.083 ! page.waitForTimeout: Target page, context or browser has been closed
   21  15:54:17.083 !     at crawlYear (/Users/atanasster/data-bg/scripts/procurement/kzk_appeals.ts:259:18)
   22  15:54:17.083 !     at async Object.handler (/Users/atanasster/data-bg/scripts/procurement/kzk_appeals.ts:982:24)
   23  15:54:17.083 !     at async Object.run (/Users/atanasster/data-bg/node_modules/cmd-ts/src/command.ts:186:24)
   24  15:54:17.083 !     at async runSafely (/Users/atanasster/data-bg/node_modules/cmd-ts/src/runner.ts:46:20)
   25  15:54:17.083 !     at async run (/Users/atanasster/data-bg/node_modules/cmd-ts/src/runner.ts:27:18) {
   26  15:54:17.083 !   log: []
   27  15:54:17.083 ! }
   28  15:54:17.083 ! 
   29  15:54:17.083 ! Node.js v22.23.4
   30  
   31  # ended    2026-12-16T15:54:17.134Z · error · exit 1 · 17855 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/procurement/kzk_appeals.ts`
- Local imports: `scripts/lib/atomic_write.ts`, `scripts/lib/bg_egress.ts`
- Tests: `scripts/lib/bg_egress.test.ts`

## 6. What changed
Recent commits touching that code:
```
37b749a41c 2026-11-22 pipeline: route the Playwright crawlers through the BG proxy too — bgPlaywrightProxy() on all nine data launches, pnpm run bg -- <cmd> for a manual proxied run
ac20799bae 2026-11-22 pipeline: fall back to the home Mac mini BG proxy when a fetch fails from abroad
1592a49200 2026-10-31 chore: move from npm to pnpm 12.16.1
022dca33bc 2026-08-09 lint: format
b1ace9e724 2026-08-07 Interreg T0.2: a keep.eu crawl that survives being left alone for two hours
```
Watcher state of the source(s) that triggered this run:
- `kzk_appeals`: 1339 complaints this year, newest 300701601 (hash 9b68a4269f0d3181)
```json
{
  "total": 1339,
  "newest": "300701601"
}
```
This step's last outcomes in earlier sessions:
- 2026-11-13T06:17 ok 25s (20261113T061351Z-5c11)
- 2026-11-19T23:14 ok 38s (20261119T224050Z-906c)
- 2026-11-26T20:28 ok 36s (20261126T194848Z-0f39)
- 2026-12-03T06:15 ok 24s (20261203T054116Z-5bd4)
- 2026-12-09T23:53 ok 41s (20261209T233044Z-bb33)

## 7. Guidance
- Classifier hint (unknown): Exit 1 with no recognisable error — read the full log.
- The runbook for this handler: .claude/skills/update-kzk-appeals/SKILL.md (troubleshooting section).
Rules a fix must NOT break:
- Never lower the kzk_baselines ratchet.
- Never overwrite a hand-seeded outcome (decision_act_no IS NULL).

## 8. State left behind
- Marker state/ingest/kzk_appeals.json was NOT stamped — the handler re-queues on the next run.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm exec tsx scripts/procurement/kzk_appeals.ts --year 2026 --apply` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only kzk_appeals` finishes with the handler ok and its marker stamped.
