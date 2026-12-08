# Repair packet — update-vaccines › db:load:vaccines:pg
Session `20261208T020441Z-a8c7`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-vaccines`
- Step: `db:load:vaccines:pg` (phase derive)
- Command: `pnpm run db:load:vaccines:pg`
- Result: error, exit 1, after 40s
- Class: `db-local-down` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:load:vaccines:pg
```

## 3. Evidence
First error line: `at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)`
Line the classifier matched: `Error: Connection terminated unexpectedly`
Log `logs/pipeline/20261208T020441Z-a8c7/025-db_load_vaccines_pg.log` — showing lines 1–40 of 40; the first error line is line 29.
```
    1  # step     db:load:vaccines:pg
    2  # command  pnpm run db:load:vaccines:pg
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # egress   via BG proxy mac:8118
    7  # started  2026-12-08T04:52:42.116Z
    8  
    9  04:52:42.408 ! $ tsx scripts/db/load_vaccines_pg.ts
   10  04:52:42.453 ! (node:44367) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   11  04:52:42.453 ! (Use `node --trace-warnings ...` to show where the warning was created)
   12  04:52:42.525 ! (node:44368) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   13  04:52:42.525 ! (Use `node --trace-warnings ...` to show where the warning was created)
   14  04:52:42.593 ! (node:44368) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   15  04:52:42.593 ! (Use `node --trace-warnings ...` to show where the warning was created)
   16  04:53:10.502     reconciled against the report page: 2025 · no captured page (unchecked): 2021, 2022, 2023, 2024
   17  04:53:21.875 ! node:events:497
   18  04:53:21.876 !       throw er; // Unhandled 'error' event
   19  04:53:21.876 !       ^
   20  04:53:21.876 ! 
   21  04:53:21.876 ! Error: Connection terminated unexpectedly
   22  04:53:21.876 !     at Connection.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:199:73)
   23  04:53:21.876 !     at Object.onceWrapper (node:events:633:28)
   24  04:53:21.877 !     at Connection.emit (node:events:519:28)
   25  04:53:21.877 !     at Socket.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/connection.js:63:12)
   26  04:53:21.877 !     at Socket.emit (node:events:519:28)
   27  04:53:21.877 !     at TCP.<anonymous> (node:net:347:12)
   28  04:53:21.877 ! Emitted 'error' event on Client instance at:
   29  04:53:21.877 !     at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)
   30  04:53:21.877 !     at Connection.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:217:16)
   31  04:53:21.877 !     at Object.onceWrapper (node:events:633:28)
   32  04:53:21.877 !     at Connection.emit (node:events:519:28)
   33  04:53:21.877 !     at Socket.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/connection.js:63:12)
   34  04:53:21.877 !     at Socket.emit (node:events:519:28)
   35  04:53:21.877 !     at TCP.<anonymous> (node:net:347:12)
   36  04:53:21.877 ! 
   37  04:53:21.877 ! Node.js v22.23.4
   38  04:53:21.897 ! [ELIFECYCLE] Command failed with exit code 1.
   39  
   40  # ended    2026-12-08T04:53:21.902Z · error · exit 1 · 39785 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/db/load_vaccines_pg.ts`
- Local imports: `scripts/db/lib/copy.ts`, `scripts/db/lib/ingest_changelog.ts`, `scripts/db/lib/pg.ts`, `scripts/db/lib/stage_merge.ts`, `scripts/health/vaccines/his_infoapp.ts`, `scripts/health/vaccines/snapshot.ts`, `scripts/health/vaccines/sources.ts`, `scripts/health/vaccines/vaccine_dim.ts`
- Tests: `scripts/db/load_vaccines_pg.test.ts`, `scripts/db/lib/copy.test.ts`, `scripts/db/lib/pg.test.ts`, `scripts/health/vaccines/his_infoapp.test.ts`, `scripts/health/vaccines/snapshot.test.ts`, `scripts/health/vaccines/sources.test.ts`

## 6. What changed
Recent commits touching that code:
```
233646e386 2026-12-02 lock-hygiene T3: bounded lock waits for exec/execEach on the serving database
e70d035a25 2026-12-02 lock-hygiene T1a: catalog-guarded DDL helpers (210) + per-process bootstrap in exec/execEach
d9207beb9f 2026-11-28 docs: remove completed and stale plans and research notes; strip links to them
cfdcce46c3 2026-11-28 vaccines: НЗИС info-app parser for the Bulgarian-language sheet
9b303ef995 2026-11-23 vaccines T3: migration 206 + db:load:vaccines:pg (vaccine dim, monthly/daily НЗИС, СЕСПА shortage, НЦЗПБ flu weeks, Eurostat trade/coverage, curated plan)
```
Watcher state of the source(s) that triggered this run:
- `his_immunizations_daily`: 2026: 1,487,049 immunizations, flu 426,322 (as of 2026-12-07T06:11:00)
```json
{
  "year": 2026,
  "total": 1487049,
  "flu": 426322,
  "updatedAt": "2026-12-07T06:11:00"
}
```
This step's last outcomes in earlier sessions:
- 2026-12-03T08:07 ok 1s (20261203T054116Z-5bd4)
- 2026-12-05T02:39 ok 3s (20261205T001136Z-1efe)
- 2026-12-07T06:44 ok 4s (20261207T031416Z-a00e)
- 2026-12-07T23:53 error 1s (20261207T231436Z-6b75)
- 2026-12-07T23:59 error 778ms (20261207T235648Z-e2c3)

## 7. Guidance
- Classifier hint (db-local-down): Local Postgres is down — `pnpm run db:pg:up`. The step is pinned to the local database, so this dropped connection was the docker Postgres (restarted, OOM-killed, or its container removed) — `docker ps -a | grep electionsbg-pg`.

## 8. State left behind
- Marker state/ingest/update-vaccines.json was NOT stamped — the handler re-queues on the next run.
- Files this run wrote under the handler's outputs, left UNCOMMITTED: data/health/vaccines/his_daily.jsonl. Inspect them before re-running; `git checkout -- <path>` restores the committed copy.

## 9. Done means
- `pnpm run db:load:vaccines:pg` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-vaccines` finishes with the handler ok and its marker stamped.
