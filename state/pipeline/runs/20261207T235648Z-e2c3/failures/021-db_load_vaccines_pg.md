# Repair packet — update-vaccines › db:load:vaccines:pg
Session `20261207T235648Z-e2c3`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-vaccines`
- Step: `db:load:vaccines:pg` (phase derive)
- Command: `pnpm run db:load:vaccines:pg`
- Result: error, exit 1, after 778ms
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:load:vaccines:pg
```

## 3. Evidence
First error line: `the database system is in recovery mode`
Log `logs/pipeline/20261207T235648Z-e2c3/021-db_load_vaccines_pg.log` — showing lines 1–19 of 19; the first error line is line 16.
```
    1  # step     db:load:vaccines:pg
    2  # command  pnpm run db:load:vaccines:pg
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # egress   via BG proxy mac:8118
    7  # started  2026-12-07T23:59:40.013Z
    8  
    9  23:59:40.315 ! $ tsx scripts/db/load_vaccines_pg.ts
   10  23:59:40.363 ! (node:51177) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   11  23:59:40.363 ! (Use `node --trace-warnings ...` to show where the warning was created)
   12  23:59:40.455 ! (node:51179) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   13  23:59:40.455 ! (Use `node --trace-warnings ...` to show where the warning was created)
   14  23:59:40.549 ! (node:51179) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   15  23:59:40.549 ! (Use `node --trace-warnings ...` to show where the warning was created)
   16  23:59:40.776 ! the database system is in recovery mode
   17  23:59:40.788 ! [ELIFECYCLE] Command failed with exit code 1.
   18  
   19  # ended    2026-12-07T23:59:40.791Z · error · exit 1 · 778 ms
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
- 2026-12-02T09:51 ok 1s (20261202T073531Z-651e)
- 2026-12-03T08:07 ok 1s (20261203T054116Z-5bd4)
- 2026-12-05T02:39 ok 3s (20261205T001136Z-1efe)
- 2026-12-07T06:44 ok 4s (20261207T031416Z-a00e)
- 2026-12-07T23:53 error 1s (20261207T231436Z-6b75)

## 7. Guidance
- Classifier hint (unknown): Exit 1 with no recognisable error — read the full log.

## 8. State left behind
- Marker state/ingest/update-vaccines.json was NOT stamped — the handler re-queues on the next run.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run db:load:vaccines:pg` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-vaccines` finishes with the handler ok and its marker stamped.
