# Repair packet — post:governance-hub-stats › db:gen-governance-hub-stats
Session `20261207T231436Z-6b75`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `post:governance-hub-stats`
- Step: `db:gen-governance-hub-stats` (phase derive)
- Command: `pnpm run db:gen-governance-hub-stats`
- Result: error, exit 1, after 1s
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:gen-governance-hub-stats
```

## 3. Evidence
First error line: `error: the database system is not yet accepting connections`
Log `logs/pipeline/20261207T231436Z-6b75/026-db_gen-governance-hub-stats.log` — showing lines 1–35 of 35; the first error line is line 9.
```
    1  # step     db:gen-governance-hub-stats
    2  # command  pnpm run db:gen-governance-hub-stats
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-07T23:54:06.801Z
    7  
    8  23:54:07.177 ! $ tsx scripts/db/gen_governance/hub_stats.ts
    9  23:54:07.782 ! error: the database system is not yet accepting connections
   10  23:54:07.782 !     at /Users/atanasster/data-bg/node_modules/pg-pool/index.js:45:11
   11  23:54:07.782 !     at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
   12  23:54:07.782 !     at async allRows (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:412:21)
   13  23:54:07.782 !     at async missingFunctions (/Users/atanasster/data-bg/scripts/db/gen_procurement/preflight.ts:47:17)
   14  23:54:07.782 !     at async run (/Users/atanasster/data-bg/scripts/db/gen_governance/hub_stats.ts:208:21) {
   15  23:54:07.782 !   length: 175,
   16  23:54:07.782 !   severity: 'FATAL',
   17  23:54:07.782 !   code: '57P03',
   18  23:54:07.782 !   detail: 'Consistent recovery state has not been yet reached.',
   19  23:54:07.782 !   hint: undefined,
   20  23:54:07.782 !   position: undefined,
   21  23:54:07.782 !   internalPosition: undefined,
   22  23:54:07.782 !   internalQuery: undefined,
   23  23:54:07.782 !   where: undefined,
   24  23:54:07.782 !   schema: undefined,
   25  23:54:07.782 !   table: undefined,
   26  23:54:07.782 !   column: undefined,
   27  23:54:07.782 !   dataType: undefined,
   28  23:54:07.782 !   constraint: undefined,
   29  23:54:07.782 !   file: 'postmaster.c',
   30  23:54:07.782 !   line: '2362',
   31  23:54:07.782 !   routine: 'ProcessStartupPacket'
   32  23:54:07.782 ! }
   33  23:54:07.812 ! [ELIFECYCLE] Command failed with exit code 1.
   34  
   35  # ended    2026-12-07T23:54:07.825Z · error · exit 1 · 1024 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/db/gen_governance/hub_stats.ts`
- Local imports: `scripts/db/gen_procurement/preflight.ts`, `scripts/db/lib/pg.ts`
- Tests: `scripts/db/lib/pg.test.ts`

## 6. What changed
Recent commits touching that code:
```
233646e386 2026-12-02 lock-hygiene T3: bounded lock waits for exec/execEach on the serving database
e70d035a25 2026-12-02 lock-hygiene T1a: catalog-guarded DDL helpers (210) + per-process bootstrap in exec/execEach
1592a49200 2026-10-31 chore: move from npm to pnpm 12.16.1
b7c32578d1 2026-09-12 docs: consolidate completed implementation plans
9c2525f328 2026-08-25 gen_governance: prettier reflow of the pick block
```
This step's last outcomes in earlier sessions:
- 2026-12-03T08:41 ok 590ms (20261203T054116Z-5bd4)
- 2026-12-03T09:56 ok 556ms (20261203T092235Z-81c0)
- 2026-12-05T02:53 ok 624ms (20261205T001136Z-1efe)
- 2026-12-05T06:10 ok 864ms (20261205T054848Z-bd9e)
- 2026-12-07T07:26 ok 3s (20261207T031416Z-a00e)

## 7. Guidance
- Classifier hint (unknown): Exit 1 with no recognisable error — read the full log.

## 8. State left behind
- Post-step post:governance-hub-stats did not complete; the publish is held.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run db:gen-governance-hub-stats` exits 0 when re-run.
- Then the next `pnpm run pipeline:ingest` runs this post-step ok.
