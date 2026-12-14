# Repair packet — cloud › db:load:transport-project-map:pg:cloud
Session `20261214T024313Z-847c`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `cloud`
- Step: `db:load:transport-project-map:pg:cloud` (phase publish)
- Command: `pnpm run db:load:transport-project-map:pg:cloud`
- Result: error, exit 1, after 31s
- Class: `proxy-down` (retryable: no)

## 2. Reproduce
```bash
nc -z 127.0.0.1 5434 && pnpm run db:load:transport-project-map:pg:cloud
```

## 3. Evidence
First error line: `Error: read ECONNRESET`
Log `logs/pipeline/20261214T024313Z-847c/028-db_load_transport-project-map_pg_cloud.log` — showing lines 1–23 of 23; the first error line is line 10.
```
    1  # step     db:load:transport-project-map:pg:cloud
    2  # command  pnpm run db:load:transport-project-map:pg:cloud
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   cloud
    5  # timeout  90 min
    6  # started  2026-12-14T03:21:13.432Z
    7  
    8  03:21:13.803 ! $ DATABASE_URL=postgres://postgres@127.0.0.1:5434/electionsbg pnpm run db:load:transport-project-map:pg
    9  03:21:13.887 ! $ tsx scripts/db/load_transport_project_map_pg.ts
   10  03:21:44.405 ! Error: read ECONNRESET
   11  03:21:44.405 !     at /Users/atanasster/data-bg/node_modules/pg-pool/index.js:45:11
   12  03:21:44.405 !     at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
   13  03:21:44.405 !     at async <anonymous> (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:221:22)
   14  03:21:44.405 !     at async exec (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:327:3)
   15  03:21:44.405 !     at async run (/Users/atanasster/data-bg/scripts/db/load_transport_project_map_pg.ts:104:3) {
   16  03:21:44.405 !   errno: -54,
   17  03:21:44.405 !   code: 'ECONNRESET',
   18  03:21:44.405 !   syscall: 'read'
   19  03:21:44.405 ! }
   20  03:21:44.432 ! [ELIFECYCLE] Command failed with exit code 1.
   21  03:21:44.435 ! [ELIFECYCLE] Command failed with exit code 1.
   22  
   23  # ended    2026-12-14T03:21:44.441Z · error · exit 1 · 31007 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
_(the command names no script file; start from the command above)_

## 6. What changed
Recent commits touching that code:
_(none found)_
This step's last outcomes in earlier sessions:
- 2026-12-09T00:16 ok 6s (20261208T234041Z-64fb)
- 2026-12-10T02:50 ok 6s (20261210T022306Z-e78e)
- 2026-12-11T04:20 ok 6s (20261211T021838Z-b1e7)
- 2026-12-12T01:49 ok 6s (20261212T010656Z-3ea9)
- 2026-12-13T02:15 ok 15s (20261213T014524Z-6b21)

## 7. Guidance
- Classifier hint (proxy-down): The Cloud SQL proxy dropped — `nc -z 127.0.0.1 5434`, then `pnpm run db:proxy:cloud`; nothing committed, re-run the step.

## 8. State left behind
- state/upload/pending.json is left on disk — the publish is NOT complete.
- Steps after db:load:transport-project-map:pg:cloud in this publish were not run.
- Every :cloud loader is idempotent: re-running this one after the fix is safe.

## 9. Done means
- `pnpm run db:load:transport-project-map:pg:cloud` exits 0.
- Then: `pnpm run pipeline:publish --yes --start-at "db:load:transport-project-map:pg:cloud"` finishes with exit 0 and clears the manifest.
