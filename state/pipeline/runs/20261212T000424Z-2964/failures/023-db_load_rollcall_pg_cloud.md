# Repair packet — cloud › db:load:rollcall:pg:cloud
Session `20261212T000424Z-2964`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `cloud`
- Step: `db:load:rollcall:pg:cloud` (phase publish)
- Command: `pnpm run db:load:rollcall:pg:cloud`
- Result: error, exit 1, after 32s
- Class: `proxy-down` (retryable: no)

## 2. Reproduce
```bash
nc -z 127.0.0.1 5434 && pnpm run db:load:rollcall:pg:cloud
```

## 3. Evidence
First error line: `Error: read ECONNRESET`
Log `logs/pipeline/20261212T000424Z-2964/023-db_load_rollcall_pg_cloud.log` — showing lines 1–23 of 23; the first error line is line 10.
```
    1  # step     db:load:rollcall:pg:cloud
    2  # command  pnpm run db:load:rollcall:pg:cloud
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   cloud
    5  # timeout  90 min
    6  # started  2026-12-12T00:08:20.478Z
    7  
    8  00:08:20.786 ! $ DATABASE_URL=postgres://postgres@127.0.0.1:5434/electionsbg pnpm run db:load:rollcall:pg
    9  00:08:20.834 ! $ tsx scripts/db/load_rollcall_pg.ts
   10  00:08:52.440 ! Error: read ECONNRESET
   11  00:08:52.440 !     at /Users/atanasster/data-bg/node_modules/pg-pool/index.js:45:11
   12  00:08:52.440 !     at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
   13  00:08:52.440 !     at async <anonymous> (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:221:22)
   14  00:08:52.440 !     at async exec (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:327:3)
   15  00:08:52.440 !     at async run (/Users/atanasster/data-bg/scripts/db/load_rollcall_pg.ts:468:3) {
   16  00:08:52.440 !   errno: -54,
   17  00:08:52.440 !   code: 'ECONNRESET',
   18  00:08:52.440 !   syscall: 'read'
   19  00:08:52.440 ! }
   20  00:08:52.461 ! [ELIFECYCLE] Command failed with exit code 1.
   21  00:08:52.463 ! [ELIFECYCLE] Command failed with exit code 1.
   22  
   23  # ended    2026-12-12T00:08:52.466Z · error · exit 1 · 31987 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
_(the command names no script file; start from the command above)_

## 6. What changed
Recent commits touching that code:
_(none found)_
This step's last outcomes in earlier sessions:
- 2026-12-02T10:49 ok 8m 32s (20261202T100017Z-6a2c)
- 2026-12-03T12:35 ok 13m 23s (20261203T095741Z-7061)
- 2026-12-05T03:11 ok 8m 58s (20261205T025408Z-a8a7)
- 2026-12-10T03:03 ok 1m 34s (20261210T022306Z-e78e)
- 2026-12-11T00:22 ok 1m 27s (20261211T001512Z-1c02)

## 7. Guidance
- Classifier hint (proxy-down): The Cloud SQL proxy dropped — `nc -z 127.0.0.1 5434`, then `pnpm run db:proxy:cloud`; nothing committed, re-run the step.

## 8. State left behind
- state/upload/pending.json is left on disk — the publish is NOT complete.
- Steps after db:load:rollcall:pg:cloud in this publish were not run.
- Every :cloud loader is idempotent: re-running this one after the fix is safe.

## 9. Done means
- `pnpm run db:load:rollcall:pg:cloud` exits 0.
- Then: `pnpm run pipeline:publish --yes --start-at "db:load:rollcall:pg:cloud"` finishes with exit 0 and clears the manifest.
