# Repair packet — cloud › db:load:pg:cloud
Session `20261217T095330Z-2faa`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `cloud`
- Step: `db:load:pg:cloud` (phase publish)
- Command: `pnpm run db:load:pg:cloud`
- Result: error, exit 1, after 4m 54s
- Class: `lock-timeout` (retryable: yes)

## 2. Reproduce
```bash
nc -z 127.0.0.1 5434 && pnpm run db:load:pg:cloud
```

## 3. Evidence
First error line: `severity: 'ERROR',`
Line the classifier matched: `code: '55P03',`
Log `logs/pipeline/20261217T095330Z-2faa/026-db_load_pg_cloud.log` — showing lines 1–49 of 49; the first error line is line 29.
```
    1  # step     db:load:pg:cloud
    2  # command  pnpm run db:load:pg:cloud
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   cloud
    5  # timeout  90 min
    6  # started  2026-12-17T09:55:10.486Z
    7  
    8  09:55:10.787 ! $ DATABASE_URL=postgres://postgres@127.0.0.1:5434/electionsbg pnpm run db:load:pg
    9  09:55:10.912 ! $ NODE_OPTIONS=--max-old-space-size=4096 tsx scripts/db/load_pg.ts
   10  09:55:11.975 ! (node:50445) DeprecationWarning: pgpass support is deprecated and will be removed in pg@9.0. You can provide an async function as the password property to the Client/Pool constructor that returns a password instead. Within this function you can call the pgpass module in your own code.
   11  09:55:11.975 ! (Use `node --trace-deprecation ...` to show where the warning was created)
   12  09:55:53.475   [contracts] scoped load: 24 changed month(s) (2011-08, 2012-06, 2012-08, 2012-10, 2013-05, 2015-01, 2015-09, 2017-08, 2019-05, 2022-05, 2022-07, 2022-12, 2023-12, 2024-07, 2025-04, 2025-08, 2025-09, 2025-10, 2025-12, 2026-01, 2026-02, 2026-10, 2026-11, 2026-12), 78,711 of 430,751 rows staged
   13  09:58:37.905   resolved unp for 0 ocds contracts
   14  09:58:57.458   lot names recovered for 84644 contracts
   15  09:58:58.838 ! lock wait (55P03) on ANALYZE contracts, contractor_search, awarder_search, retry 1/5 in 2s
   16  09:59:02.067 ! lock wait (55P03) on ANALYZE contracts, contractor_search, awarder_search, retry 2/5 in 4s
   17  09:59:07.199 ! lock wait (55P03) on ANALYZE contracts, contractor_search, awarder_search, retry 3/5 in 8s
   18  09:59:16.332 ! lock wait (55P03) on ANALYZE contracts, contractor_search, awarder_search, retry 4/5 in 16s
   19  09:59:33.464 ! lock wait (55P03) on ANALYZE contracts, contractor_search, awarder_search, retry 5/5 in 30s
   20  10:00:04.632 ! error: canceling statement due to lock timeout
   21  10:00:04.632 !     at /Users/atanasster/data-bg/node_modules/pg/lib/client.js:652:17
   22  10:00:04.632 !     at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
   23  10:00:04.632 !     at async runWithLockBudget (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:295:7)
   24  10:00:04.632 !     at async <anonymous> (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:332:5)
   25  10:00:04.632 !     at async withClient (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:459:17)
   26  10:00:04.632 !     at async exec (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:329:3)
   27  10:00:04.632 !     at async loadPg (/Users/atanasster/data-bg/scripts/db/load_pg.ts:618:3) {
   28  10:00:04.632 !   length: 104,
   29  10:00:04.633 !   severity: 'ERROR',
   30  10:00:04.633 !   code: '55P03',
   31  10:00:04.633 !   detail: undefined,
   32  10:00:04.633 !   hint: undefined,
   33  10:00:04.633 !   position: undefined,
   34  10:00:04.633 !   internalPosition: undefined,
   35  10:00:04.633 !   internalQuery: undefined,
   36  10:00:04.633 !   where: undefined,
   37  10:00:04.633 !   schema: undefined,
   38  10:00:04.633 !   table: undefined,
   39  10:00:04.633 !   column: undefined,
   40  10:00:04.633 !   dataType: undefined,
   41  10:00:04.633 !   constraint: undefined,
   42  10:00:04.633 !   file: 'postgres.c',
   43  10:00:04.633 !   line: '3433',
   44  10:00:04.633 !   routine: 'ProcessInterrupts'
   45  10:00:04.633 ! }
   46  10:00:04.731 ! [ELIFECYCLE] Command failed with exit code 1.
   47  10:00:04.734 ! [ELIFECYCLE] Command failed with exit code 1.
   48  
   49  # ended    2026-12-17T10:00:04.739Z · error · exit 1 · 294251 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
_(the command names no script file; start from the command above)_

## 6. What changed
Recent commits touching that code:
_(none found)_
This step's last outcomes in earlier sessions:
- 2026-12-12T01:24 ok 16m 09s (20261212T010656Z-3ea9)
- 2026-12-13T01:58 ok 11m 46s (20261213T014524Z-6b21)
- 2026-12-14T03:01 ok 17m 32s (20261214T024313Z-847c)
- 2026-12-14T03:22 skipped 0ms (20261214T032212Z-b1cc)
- 2026-12-15T02:26 ok 12m 29s (20261215T021332Z-18b8)

## 7. Guidance
- Classifier hint (lock-timeout): A reader or another loader held the lock — retry off-peak; see CLAUDE.md on stage-merge reloads.

## 8. State left behind
- state/upload/pending.json is left on disk — the publish is NOT complete.
- Steps after db:load:pg:cloud in this publish were not run.
- Every :cloud loader is idempotent: re-running this one after the fix is safe.

## 9. Done means
- `pnpm run db:load:pg:cloud` exits 0.
- Then: `pnpm run pipeline:publish --yes --start-at "db:load:pg:cloud"` finishes with exit 0 and clears the manifest.
