# Repair packet — update-zdoi › zdoi:fetch --refresh
Session `20261209T233044Z-bb33`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-zdoi`
- Step: `zdoi:fetch --refresh` (phase ingest)
- Command: `pnpm run zdoi:fetch --refresh`
- Result: error, exit 1, after 6m 18s
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run zdoi:fetch --refresh
```

## 3. Evidence
First error line: `disk I/O error`
Log `logs/pipeline/20261209T233044Z-bb33/041-zdoi_fetch_--refresh.log` — showing lines 1–15 of 15; the first error line is line 12.
```
    1  # step     zdoi:fetch --refresh
    2  # command  pnpm run zdoi:fetch --refresh
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  240 min
    6  # started  2026-12-10T00:12:25.958Z
    7  
    8  00:12:26.255 ! $ tsx scripts/zdoi/fetch_pitay.ts --refresh
    9  00:12:26.488 ! (node:35156) ExperimentalWarning: SQLite is an experimental feature and might change at any time
   10  00:12:26.488 ! (Use `node --trace-warnings ...` to show where the warning was created)
   11  00:12:31.089   pitay: newest id 23344; fetching 330 page(s) in 1..23344 (with refresh)
   12  00:18:44.209 ! disk I/O error
   13  00:18:44.228 ! [ELIFECYCLE] Command failed with exit code 1.
   14  
   15  # ended    2026-12-10T00:18:44.244Z · error · exit 1 · 378274 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/zdoi/fetch_pitay.ts`
- Local imports: `scripts/zdoi/pitay_parse.ts`, `scripts/zdoi/pitay_store.ts`
- Tests: `scripts/zdoi/fetch_pitay.test.ts`, `scripts/zdoi/pitay_parse.test.ts`

## 6. What changed
Recent commits touching that code:
```
6735a8adc8 2026-12-08 nightly: relax pg healthcheck, regression alarm, spread ЗДОИ refresh
031061419c 2026-11-28 docs: remove insait-gap plan and strip links to it
3c2ed49eca 2026-11-24 zdoi: scrub phone numbers that touch a full stop („тел.0888…“, a number ending a sentence) — 36 requests in the full crawl kept one; fold residue re-measured on the full corpus
0028227c83 2026-11-24 insait-gap P2: zdoi_request migration 207 + loader + data gate; requester redaction and contact scrub
cfb0a34805 2026-11-24 insait-gap P2: pitay.government.bg (ЗДОИ) crawler + page parser into a gitignored raw store
```
Watcher state of the source(s) that triggered this run:
- `zdoi_pitay`: newest ЗДОИ application id 23344
```json
{
  "latest": 23344
}
```
This step's last outcomes in earlier sessions:
- 2026-12-03T08:05 ok 1h 43m 11s (20261203T054116Z-5bd4)
- 2026-12-05T02:34 ok 1h 39m 17s (20261205T001136Z-1efe)
- 2026-12-06T00:32 error 52m 20s (20261205T233139Z-2363)
- 2026-12-07T06:23 ok 1h 41m 59s (20261207T031416Z-a00e)
- 2026-12-08T12:55 ok 8m 28s (20261208T123620Z-f537)

## 7. Guidance
- Classifier hint (unknown): Exit 1 with no recognisable error — read the full log.
- The runbook for this handler: .claude/skills/update-zdoi/SKILL.md (troubleshooting section).

## 8. State left behind
- Marker state/ingest/update-zdoi.json was NOT stamped — the handler re-queues on the next run.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run zdoi:fetch --refresh` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-zdoi` finishes with the handler ok and its marker stamped.
