# Repair packet — cloud › db:load:tender-dossier:pg:cloud --incremental
Session `20261217T132419Z-c943`. Read top to bottom; everything needed to reproduce and fix this failure is here.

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
First error line: `slice 10/11 — 23,815 procedure(s) published`
Log `logs/pipeline/20261217T132419Z-c943/028-db_load_tender-dossier_pg_cloud_--incremental.log` — showing lines 1–27 of 27; the first error line is line 24.
```
    1  # step     db:load:tender-dossier:pg:cloud --incremental
    2  # command  pnpm run db:load:tender-dossier:pg:cloud --incremental
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   cloud
    5  # timeout  90 min
    6  # started  2026-12-17T13:24:19.121Z
    7  
    8  13:24:19.388 ! $ DATABASE_URL=postgres://postgres@127.0.0.1:5434/electionsbg pnpm run db:load:tender-dossier:pg --incremental
    9  13:24:19.426 ! $ NODE_OPTIONS=--max-old-space-size=4096 tsx scripts/db/load_tender_dossier_pg.ts --incremental
   10  13:24:19.627 ! (node:71407) ExperimentalWarning: SQLite is an experimental feature and might change at any time
   11  13:24:19.627 ! (Use `node --trace-warnings ...` to show where the warning was created)
   12  13:24:20.071 ! (node:71407) DeprecationWarning: pgpass support is deprecated and will be removed in pg@9.0. You can provide an async function as the password property to the Client/Pool constructor that returns a password instead. Within this function you can call the pgpass module in your own code.
   13  13:24:27.352   → capture covers 137,892 procedure(s) (137,892 tenderId(s))
   14  13:24:40.509   → --incremental: 1,339 tender(s) written since 2026-12-17T09:01:52.616Z
   15  13:24:46.935     slice 1/11 — 1 procedure(s) published
   16  13:33:22.774     slice 2/11 — 2,552 procedure(s) published
   17  13:33:29.260     slice 3/11 — 2,553 procedure(s) published
   18  13:39:23.251     slice 4/11 — 4,218 procedure(s) published
   19  13:39:30.216     slice 5/11 — 4,219 procedure(s) published
   20  13:39:37.321     slice 6/11 — 4,220 procedure(s) published
   21  13:58:42.585     slice 7/11 — 8,883 procedure(s) published
   22  14:18:30.233     slice 8/11 — 13,850 procedure(s) published
   23  14:37:38.938     slice 9/11 — 18,825 procedure(s) published
   24  14:52:13.061     slice 10/11 — 23,815 procedure(s) published
   25  14:54:19.156 # TIMEOUT after 90 min — SIGTERM to the process group
   26  
   27  # ended    2026-12-17T14:54:19.300Z · timeout · exit signal SIGTERM · 5400176 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
_(the command names no script file; start from the command above)_

## 6. What changed
Recent commits touching that code:
_(none found)_
This step's last outcomes in earlier sessions:
- 2026-12-12T01:38 ok 6m 01s (20261212T010656Z-3ea9)
- 2026-12-14T04:45 ok 5m 26s (20261214T043946Z-ba34)
- 2026-12-15T02:40 ok 5m 49s (20261215T021332Z-18b8)
- 2026-12-17T10:00 skipped 0ms (20261217T095330Z-2faa)
- 2026-12-17T11:52 error 1h 30m 00s (20261217T100043Z-b877)

## 7. Guidance
- Classifier hint (timeout): The step exceeded its timeout and was killed — check whether it hung (no output for a long stretch) or is just slower than its budget.

## 8. State left behind
- state/upload/pending.json is left on disk — the publish is NOT complete.
- Steps after db:load:tender-dossier:pg:cloud --incremental in this publish were not run.
- Every :cloud loader is idempotent: re-running this one after the fix is safe.

## 9. Done means
- `pnpm run db:load:tender-dossier:pg:cloud --incremental` exits 0.
- Then: `pnpm run pipeline:publish --yes --start-at "db:load:tender-dossier:pg:cloud --incremental"` finishes with exit 0 and clears the manifest.
