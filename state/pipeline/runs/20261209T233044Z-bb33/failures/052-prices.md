# Repair packet — update-prices › prices
Session `20261209T233044Z-bb33`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-prices`
- Step: `prices` (phase ingest)
- Command: `pnpm run prices`
- Result: error, exit 1, after 767ms
- Class: `db-local-down` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run prices
```

## 3. Evidence
First error line: `code: 'ECONNREFUSED',`
Line the classifier matched: `Error: connect ECONNREFUSED 127.0.0.1:5433`
Log `logs/pipeline/20261209T233044Z-bb33/052-prices.log` — showing lines 1–39 of 39; the first error line is line 30.
```
    1  # step     prices
    2  # command  pnpm run prices
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  90 min
    6  # started  2026-12-10T00:22:20.005Z
    7  
    8  00:22:20.305 ! $ NODE_OPTIONS=--max-old-space-size=6144 tsx ./scripts/prices/ingest.ts
    9  00:22:20.763 ! AggregateError [ECONNREFUSED]: 
   10  00:22:20.763 !     at /Users/atanasster/data-bg/node_modules/pg-pool/index.js:45:11
   11  00:22:20.763 !     at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
   12  00:22:20.763 !     at async <anonymous> (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:221:22)
   13  00:22:20.763 !     at async execEach (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:357:3)
   14  00:22:20.763 !     at async main (/Users/atanasster/data-bg/scripts/prices/ingest.ts:82:3) {
   15  00:22:20.763 !   code: 'ECONNREFUSED',
   16  00:22:20.763 !   [errors]: [
   17  00:22:20.763 !     Error: connect ECONNREFUSED ::1:5433
   18  00:22:20.763 !         at createConnectionError (node:net:1679:14)
   19  00:22:20.763 !         at afterConnectMultiple (node:net:1709:16) {
   20  00:22:20.763 !       errno: -61,
   21  00:22:20.763 !       code: 'ECONNREFUSED',
   22  00:22:20.763 !       syscall: 'connect',
   23  00:22:20.763 !       address: '::1',
   24  00:22:20.763 !       port: 5433
   25  00:22:20.763 !     },
   26  00:22:20.763 !     Error: connect ECONNREFUSED 127.0.0.1:5433
   27  00:22:20.763 !         at createConnectionError (node:net:1679:14)
   28  00:22:20.763 !         at afterConnectMultiple (node:net:1709:16) {
   29  00:22:20.763 !       errno: -61,
   30  00:22:20.763 !       code: 'ECONNREFUSED',
   31  00:22:20.763 !       syscall: 'connect',
   32  00:22:20.763 !       address: '127.0.0.1',
   33  00:22:20.763 !       port: 5433
   34  00:22:20.763 !     }
   35  00:22:20.763 !   ]
   36  00:22:20.763 ! }
   37  00:22:20.770 ! [ELIFECYCLE] Command failed with exit code 1.
   38  
   39  # ended    2026-12-10T00:22:20.772Z · error · exit 1 · 767 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/prices/ingest.ts`
- Local imports: `scripts/db/lib/pg.ts`, `scripts/lib/data-changes.ts`, `scripts/prices/build_payloads.ts`, `scripts/prices/build_product_days.ts`, `scripts/prices/export_slugs.ts`, `scripts/prices/lib/fetch.ts`, `scripts/prices/load_day.ts`, `scripts/prices/rebuild_catalog.ts`, `scripts/prices/seed_dict.ts`
- Tests: `scripts/db/lib/pg.test.ts`, `scripts/lib/data-changes.test.ts`, `scripts/prices/load_day.test.ts`

## 6. What changed
Recent commits touching that code:
```
30cb75f471 2026-12-08 nightly B2: incremental price_product_days build
233646e386 2026-12-02 lock-hygiene T3: bounded lock waits for exec/execEach on the serving database
e70d035a25 2026-12-02 lock-hygiene T1a: catalog-guarded DDL helpers (210) + per-process bootstrap in exec/execEach
1592a49200 2026-10-31 chore: move from npm to pnpm 12.16.1
46abd19e7b 2026-10-24 prices: raw ZIPs move to the Storage drive; drop the Coldline archive path
```
Watcher state of the source(s) that triggered this run:
- `kzp_prices`: latest 2026-12-09 · 14 days advertised
```json
{
  "latest": "2026-12-09",
  "dates": [
    "2026-11-26",
    "2026-11-27",
    "2026-11-28",
    "2026-11-29",
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
    "2026-12-07",
    "2026-12-08",
    "2026-12-09"
  ]
}
```
This step's last outcomes in earlier sessions:
- 2026-12-02T09:59 ok 8m 22s (20261202T073531Z-651e)
- 2026-12-03T08:14 ok 6m 00s (20261203T054116Z-5bd4)
- 2026-12-05T02:53 ok 13m 37s (20261205T001136Z-1efe)
- 2026-12-07T07:25 ok 40m 53s (20261207T031416Z-a00e)
- 2026-12-08T14:19 ok 1h 20m 59s (20261208T123620Z-f537)

## 7. Guidance
- Classifier hint (db-local-down): Local Postgres is down — `pnpm run db:pg:up`.
- The runbook for this handler: .claude/skills/update-prices/SKILL.md (troubleshooting section).

## 8. State left behind
- Marker state/ingest/update-prices.json was NOT stamped — the handler re-queues on the next run.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run prices` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-prices` finishes with the handler ok and its marker stamped.
