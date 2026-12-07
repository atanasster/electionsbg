# Repair packet — update-persons › db:load:person-search:pg
Session `20261207T231436Z-6b75`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-persons`
- Step: `db:load:person-search:pg` (phase derive)
- Command: `pnpm run db:load:person-search:pg`
- Result: error, exit 1, after 1m 04s
- Class: `db-local-down` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:load:person-search:pg
```

## 3. Evidence
First error line: `at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)`
Line the classifier matched: `Error: Connection terminated unexpectedly`
Log `logs/pipeline/20261207T231436Z-6b75/015-db_load_person-search_pg.log` — showing lines 1–32 of 32; the first error line is line 21.
```
    1  # step     db:load:person-search:pg
    2  # command  pnpm run db:load:person-search:pg
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-07T23:52:35.823Z
    7  
    8  23:52:36.116 ! $ tsx scripts/db/load_person_search_pg.ts
    9  23:53:39.975 ! node:events:497
   10  23:53:39.976 !       throw er; // Unhandled 'error' event
   11  23:53:39.976 !       ^
   12  23:53:39.976 ! 
   13  23:53:39.976 ! Error: Connection terminated unexpectedly
   14  23:53:39.976 !     at Connection.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:199:73)
   15  23:53:39.976 !     at Object.onceWrapper (node:events:633:28)
   16  23:53:39.976 !     at Connection.emit (node:events:519:28)
   17  23:53:39.976 !     at Socket.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/connection.js:63:12)
   18  23:53:39.976 !     at Socket.emit (node:events:519:28)
   19  23:53:39.976 !     at TCP.<anonymous> (node:net:347:12)
   20  23:53:39.976 ! Emitted 'error' event on Client instance at:
   21  23:53:39.976 !     at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)
   22  23:53:39.976 !     at Connection.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:217:16)
   23  23:53:39.976 !     at Object.onceWrapper (node:events:633:28)
   24  23:53:39.976 !     at Connection.emit (node:events:519:28)
   25  23:53:39.976 !     at Socket.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/connection.js:63:12)
   26  23:53:39.976 !     at Socket.emit (node:events:519:28)
   27  23:53:39.976 !     at TCP.<anonymous> (node:net:347:12)
   28  23:53:39.976 ! 
   29  23:53:39.976 ! Node.js v22.23.4
   30  23:53:39.991 ! [ELIFECYCLE] Command failed with exit code 1.
   31  
   32  # ended    2026-12-07T23:53:40.021Z · error · exit 1 · 64179 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/db/load_person_search_pg.ts`
- Local imports: `scripts/db/lib/pg.ts`
- Tests: `scripts/db/lib/pg.test.ts`

## 6. What changed
Recent commits touching that code:
```
233646e386 2026-12-02 lock-hygiene T3: bounded lock waits for exec/execEach on the serving database
e70d035a25 2026-12-02 lock-hygiene T1a: catalog-guarded DDL helpers (210) + per-process bootstrap in exec/execEach
1592a49200 2026-10-31 chore: move from npm to pnpm 12.16.1
b7c32578d1 2026-09-12 docs: consolidate completed implementation plans
295e39fa8c 2026-09-02 person_search: rank tier N by company count, not an always-zero money term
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
- 2026-11-23T23:55 ok 17s (20261123T232336Z-09f2)
- 2026-11-26T20:26 ok 21s (20261126T194848Z-0f39)
- 2026-11-26T20:36 ok 20s (20261126T194848Z-0f39)
- 2026-12-02T08:12 ok 24s (20261202T073531Z-651e)
- 2026-12-03T06:22 ok 16s (20261203T054116Z-5bd4)

## 7. Guidance
- Classifier hint (db-local-down): Local Postgres is down — `pnpm run db:pg:up`. The step is pinned to the local database, so this dropped connection was the docker Postgres (restarted, OOM-killed, or its container removed) — `docker ps -a | grep electionsbg-pg`.
- The runbook for this handler: .claude/skills/update-persons/SKILL.md (troubleshooting section).

## 8. State left behind
- Marker state/ingest/update-persons.json was NOT stamped — the handler re-queues on the next run.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run db:load:person-search:pg` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-persons` finishes with the handler ok and its marker stamped.
