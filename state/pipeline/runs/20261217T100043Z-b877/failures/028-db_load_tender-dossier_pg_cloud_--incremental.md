# Repair packet — cloud › db:load:tender-dossier:pg:cloud --incremental
Session `20261217T100043Z-b877`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `cloud`
- Step: `db:load:tender-dossier:pg:cloud --incremental` (phase publish)
- Command: `pnpm run db:load:tender-dossier:pg:cloud --incremental`
- Result: timeout, exit signal, after 1h 30m 00s
- Class: `timeout` (retryable: no)

## 2. Reproduce
```bash
nc -z 127.0.0.1 5434 && pnpm run db:load:tender-dossier:pg:cloud --incremental
```

## 3. Evidence
First error line: `slice 7/11 — 16,897 procedure(s) published`
Log `logs/pipeline/20261217T100043Z-b877/028-db_load_tender-dossier_pg_cloud_--incremental.log` — showing lines 1–24 of 24; the first error line is line 21.
```
    1  # step     db:load:tender-dossier:pg:cloud --incremental
    2  # command  pnpm run db:load:tender-dossier:pg:cloud --incremental
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   cloud
    5  # timeout  90 min
    6  # started  2026-12-17T10:22:09.026Z
    7  
    8  10:22:09.373 ! $ DATABASE_URL=postgres://postgres@127.0.0.1:5434/electionsbg pnpm run db:load:tender-dossier:pg --incremental
    9  10:22:09.459 ! $ NODE_OPTIONS=--max-old-space-size=4096 tsx scripts/db/load_tender_dossier_pg.ts --incremental
   10  10:22:11.133 ! (node:92427) ExperimentalWarning: SQLite is an experimental feature and might change at any time
   11  10:22:11.133 ! (Use `node --trace-warnings ...` to show where the warning was created)
   12  10:22:11.803 ! (node:92427) DeprecationWarning: pgpass support is deprecated and will be removed in pg@9.0. You can provide an async function as the password property to the Client/Pool constructor that returns a password instead. Within this function you can call the pgpass module in your own code.
   13  10:22:19.909   → capture covers 137,892 procedure(s) (137,892 tenderId(s))
   14  10:22:40.538   → --incremental: 6,241 tender(s) written since 2026-12-11T02:02:46.002Z
   15  10:22:47.040     slice 1/11 — 1 procedure(s) published
   16  10:22:53.519     slice 2/11 — 2 procedure(s) published
   17  10:39:08.687     slice 3/11 — 3,692 procedure(s) published
   18  10:56:30.663     slice 4/11 — 7,582 procedure(s) published
   19  10:56:38.765     slice 5/11 — 7,583 procedure(s) published
   20  11:21:34.648     slice 6/11 — 11,910 procedure(s) published
   21  11:33:39.597     slice 7/11 — 16,897 procedure(s) published
   22  11:52:09.060 # TIMEOUT after 90 min — SIGTERM to the process group
   23  
   24  # ended    2026-12-17T11:52:09.273Z · timeout · exit signal SIGTERM · 5400245 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
_(the command names no script file; start from the command above)_

## 6. What changed
Recent commits touching that code:
_(none found)_
This step's last outcomes in earlier sessions:
- 2026-12-11T03:13 ok 31m 35s (20261211T021838Z-b1e7)
- 2026-12-12T01:38 ok 6m 01s (20261212T010656Z-3ea9)
- 2026-12-14T04:45 ok 5m 26s (20261214T043946Z-ba34)
- 2026-12-15T02:40 ok 5m 49s (20261215T021332Z-18b8)
- 2026-12-17T10:00 skipped 0ms (20261217T095330Z-2faa)

## 7. Guidance
- Classifier hint (timeout): The step exceeded its timeout and was killed — check whether it hung (no output for a long stretch) or is just slower than its budget.

## 8. State left behind
- state/upload/pending.json is left on disk — the publish is NOT complete.
- Steps after db:load:tender-dossier:pg:cloud --incremental in this publish were not run.
- Every :cloud loader is idempotent: re-running this one after the fix is safe.

## 9. Done means
- `pnpm run db:load:tender-dossier:pg:cloud --incremental` exits 0.
- Then: `pnpm run pipeline:publish --yes --start-at "db:load:tender-dossier:pg:cloud --incremental"` finishes with exit 0 and clears the manifest.
