# Repair packet — update-persons › db:load:place-dim:pg
Session `20261207T235648Z-e2c3`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-persons`
- Step: `db:load:place-dim:pg` (phase derive)
- Command: `pnpm run db:load:place-dim:pg`
- Result: error, exit 1, after 2m 32s
- Class: `db-local-down` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:load:place-dim:pg
```

## 3. Evidence
First error line: `at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)`
Line the classifier matched: `Error: Connection terminated unexpectedly`
Log `logs/pipeline/20261207T235648Z-e2c3/001-db_load_place-dim_pg.log` — showing lines 1–32 of 32; the first error line is line 21.
```
    1  # step     db:load:place-dim:pg
    2  # command  pnpm run db:load:place-dim:pg
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-07T23:56:50.664Z
    7  
    8  23:56:50.956 ! $ tsx scripts/db/load_place_dim_pg.ts
    9  23:59:22.802 ! node:events:497
   10  23:59:22.803 !       throw er; // Unhandled 'error' event
   11  23:59:22.805 !       ^
   12  23:59:22.805 ! 
   13  23:59:22.805 ! Error: Connection terminated unexpectedly
   14  23:59:22.805 !     at Connection.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:199:73)
   15  23:59:22.805 !     at Object.onceWrapper (node:events:633:28)
   16  23:59:22.805 !     at Connection.emit (node:events:519:28)
   17  23:59:22.805 !     at Socket.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/connection.js:63:12)
   18  23:59:22.805 !     at Socket.emit (node:events:519:28)
   19  23:59:22.805 !     at TCP.<anonymous> (node:net:347:12)
   20  23:59:22.805 ! Emitted 'error' event on Client instance at:
   21  23:59:22.805 !     at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)
   22  23:59:22.805 !     at Connection.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:217:16)
   23  23:59:22.805 !     at Object.onceWrapper (node:events:633:28)
   24  23:59:22.805 !     at Connection.emit (node:events:519:28)
   25  23:59:22.805 !     at Socket.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/connection.js:63:12)
   26  23:59:22.805 !     at Socket.emit (node:events:519:28)
   27  23:59:22.805 !     at TCP.<anonymous> (node:net:347:12)
   28  23:59:22.805 ! 
   29  23:59:22.805 ! Node.js v22.23.4
   30  23:59:22.830 ! [ELIFECYCLE] Command failed with exit code 1.
   31  
   32  # ended    2026-12-07T23:59:22.853Z · error · exit 1 · 152183 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/db/load_place_dim_pg.ts`
- Local imports: `scripts/db/lib/copy.ts`, `scripts/db/lib/pg.ts`, `scripts/db/lib/scopedMatviews.ts`, `scripts/person/places.ts`, `src/data/parliament/nsFolders.ts`, `src/lib/regionalOblast.ts`
- Tests: `scripts/db/load_place_dim_pg.test.ts`, `scripts/db/lib/copy.test.ts`, `scripts/db/lib/pg.test.ts`, `scripts/person/places.test.ts`, `src/data/parliament/nsFolders.test.ts`

## 6. What changed
Recent commits touching that code:
```
233646e386 2026-12-02 lock-hygiene T3: bounded lock waits for exec/execEach on the serving database
e70d035a25 2026-12-02 lock-hygiene T1a: catalog-guarded DDL helpers (210) + per-process bootstrap in exec/execEach
1592a49200 2026-10-31 chore: move from npm to pnpm 12.16.1
b7c32578d1 2026-09-12 docs: consolidate completed implementation plans
e31d949d2c 2026-08-21 T4a: serve the My-Area tender tile from Postgres, retiring 286 daily-rebuilt shards
```
Watcher state of the source(s) that triggered this run:
- `ivss_declarations`: register years 2017-2026 (290 letter pages) · 4 ИВСС lists, 38 named
```json
{
  "maxYear": 2026,
  "letterLinks": 290,
  "namedRows": 38
}
```
This step's last outcomes in earlier sessions:
- 2026-11-23T02:05 ok 1s (20261123T020043Z-c698)
- 2026-11-23T23:46 ok 582ms (20261123T232336Z-09f2)
- 2026-11-26T20:20 ok 1s (20261126T194848Z-0f39)
- 2026-12-02T08:05 ok 620ms (20261202T073531Z-651e)
- 2026-12-07T23:16 ok 4s (20261207T231436Z-6b75)

## 7. Guidance
- Classifier hint (db-local-down): Local Postgres is down — `pnpm run db:pg:up`. The step is pinned to the local database, so this dropped connection was the docker Postgres (restarted, OOM-killed, or its container removed) — `docker ps -a | grep electionsbg-pg`.
- The runbook for this handler: .claude/skills/update-persons/SKILL.md (troubleshooting section).

## 8. State left behind
- Marker state/ingest/update-persons.json was NOT stamped — the handler re-queues on the next run.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run db:load:place-dim:pg` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-persons` finishes with the handler ok and its marker stamped.
