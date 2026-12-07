# Repair packet — post:myarea-alerts › myarea:alerts
Session `20261207T235648Z-e2c3`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `post:myarea-alerts`
- Step: `myarea:alerts` (phase derive)
- Command: `pnpm run myarea:alerts`
- Result: error, exit 1, after 1s
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run myarea:alerts
```

## 3. Evidence
First error line: `` Error: [alerts] municipal awarders: Postgres unavailable — refusing to rewrite every alerts file without procurement data. Run `pnpm run db:pg:up` (and db:load:awarder-seats:pg), or set ALERTS_ALLOW_EMPTY=1 to accept empty alerts. Cause: the database system is in recovery mode ``
Log `logs/pipeline/20261207T235648Z-e2c3/022-myarea_alerts.log` — showing lines 1–15 of 15; the first error line is line 9.
```
    1  # step     myarea:alerts
    2  # command  pnpm run myarea:alerts
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-07T23:59:40.843Z
    7  
    8  23:59:40.915 ! $ tsx ./scripts/myarea/build_alerts.ts
    9  23:59:41.867 ! Error: [alerts] municipal awarders: Postgres unavailable — refusing to rewrite every alerts file without procurement data. Run `pnpm run db:pg:up` (and db:load:awarder-seats:pg), or set ALERTS_ALLOW_EMPTY=1 to accept empty alerts. Cause: the database system is in recovery mode
   10  23:59:41.867 !     at readMunicipalAwardersByEkatte (/Users/atanasster/data-bg/scripts/db/lib/muni_awarders.ts:82:11)
   11  23:59:41.867 !     at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
   12  23:59:41.867 !     at async main (/Users/atanasster/data-bg/scripts/myarea/build_alerts.ts:772:32)
   13  23:59:41.875 ! [ELIFECYCLE] Command failed with exit code 1.
   14  
   15  # ended    2026-12-07T23:59:41.879Z · error · exit 1 · 1035 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/myarea/build_alerts.ts`
- Local imports: `scripts/db/lib/council_alerts.ts`, `scripts/db/lib/interreg_alerts.ts`, `scripts/db/lib/muni_awarders.ts`, `scripts/db/lib/opencalls_alerts.ts`, `scripts/db/lib/pg.ts`, `src/lib/obshtinaPlace.ts`
- Tests: `scripts/myarea/build_alerts.test.ts`, `scripts/db/lib/pg.test.ts`, `src/lib/obshtinaPlace.test.ts`

## 6. What changed
Recent commits touching that code:
```
233646e386 2026-12-02 lock-hygiene T3: bounded lock waits for exec/execEach on the serving database
e70d035a25 2026-12-02 lock-hygiene T1a: catalog-guarded DDL helpers (210) + per-process bootstrap in exec/execEach
1592a49200 2026-10-31 chore: move from npm to pnpm 12.16.1
b7c32578d1 2026-09-12 docs: consolidate completed implementation plans
8ef4e80cda 2026-09-01 home dashboard phase 0: contracts, alert-kind registry, baselines
```
This step's last outcomes in earlier sessions:
- 2026-12-03T09:56 ok 15s (20261203T092235Z-81c0)
- 2026-12-05T02:53 ok 15s (20261205T001136Z-1efe)
- 2026-12-05T06:10 ok 26s (20261205T054848Z-bd9e)
- 2026-12-07T07:26 ok 1m 04s (20261207T031416Z-a00e)
- 2026-12-07T23:53 error 972ms (20261207T231436Z-6b75)

## 7. Guidance
- Classifier hint (unknown): Exit 1 with no recognisable error — read the full log.

## 8. State left behind
- Post-step post:myarea-alerts did not complete; the publish is held.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run myarea:alerts` exits 0 when re-run.
- Then the next `pnpm run pipeline:ingest` runs this post-step ok.
