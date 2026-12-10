# Repair packet — update-vaccines › db:load:vaccines:pg
Session `20261209T233044Z-bb33`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-vaccines`
- Step: `db:load:vaccines:pg` (phase derive)
- Command: `pnpm run db:load:vaccines:pg`
- Result: error, exit 1, after 3m 06s
- Class: `upstream-down` (retryable: yes)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:load:vaccines:pg
```

## 3. Evidence
First error line: `read ECONNRESET`
Log `logs/pipeline/20261209T233044Z-bb33/049-db_load_vaccines_pg.log` — showing lines 1–19 of 19; the first error line is line 16.
```
    1  # step     db:load:vaccines:pg
    2  # command  pnpm run db:load:vaccines:pg
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # egress   via BG proxy mac:8118
    7  # started  2026-12-10T00:18:55.033Z
    8  
    9  00:18:55.321 ! $ tsx scripts/db/load_vaccines_pg.ts
   10  00:18:55.360 ! (node:62728) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   11  00:18:55.360 ! (Use `node --trace-warnings ...` to show where the warning was created)
   12  00:18:55.430 ! (node:62729) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   13  00:18:55.430 ! (Use `node --trace-warnings ...` to show where the warning was created)
   14  00:18:55.543 ! (node:62729) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   15  00:18:55.543 ! (Use `node --trace-warnings ...` to show where the warning was created)
   16  00:22:00.609 ! read ECONNRESET
   17  00:22:00.618 ! [ELIFECYCLE] Command failed with exit code 1.
   18  
   19  # ended    2026-12-10T00:22:00.621Z · error · exit 1 · 185587 ms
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
014c13c858 2026-12-08 nightly B3/B5 fix: scope the changelog first-seen probe on scoped TR and tenders loads
233646e386 2026-12-02 lock-hygiene T3: bounded lock waits for exec/execEach on the serving database
e70d035a25 2026-12-02 lock-hygiene T1a: catalog-guarded DDL helpers (210) + per-process bootstrap in exec/execEach
d9207beb9f 2026-11-28 docs: remove completed and stale plans and research notes; strip links to them
cfdcce46c3 2026-11-28 vaccines: НЗИС info-app parser for the Bulgarian-language sheet
```
Watcher state of the source(s) that triggered this run:
- `his_immunizations_daily`: 2026: 1,501,375 immunizations, flu 433,883 (as of 2026-12-09T06:12:00)
```json
{
  "year": 2026,
  "total": 1501375,
  "flu": 433883,
  "updatedAt": "2026-12-09T06:12:00"
}
```
- `his_immunization_app`: 113,456 cells to 2026-12, 11,223,821 immunizations
```json
{
  "maxPeriod": "2026-12",
  "rows": 113456,
  "total": 11223821
}
```
- `ncipd_flu_weekly`: week 49 (2026-11-30): 3,887 cases, 111.85 per 10,000
```json
{
  "isoWeek": 49,
  "weekStart": "2026-11-30",
  "cases": 3887
}
```
This step's last outcomes in earlier sessions:
- 2026-12-07T06:44 ok 4s (20261207T031416Z-a00e)
- 2026-12-07T23:53 error 1s (20261207T231436Z-6b75)
- 2026-12-07T23:59 error 778ms (20261207T235648Z-e2c3)
- 2026-12-08T04:53 error 40s (20261208T020441Z-a8c7)
- 2026-12-08T12:58 ok 7s (20261208T123620Z-f537)

## 7. Guidance
- Classifier hint (upstream-down): The upstream is down or flaky — one retry later; persistent failure means a moved endpoint.

## 8. State left behind
- Marker state/ingest/update-vaccines.json was NOT stamped — the handler re-queues on the next run.
- Files this run wrote under the handler's outputs, left UNCOMMITTED: data/health/vaccines/flu_weeks.jsonl, data/health/vaccines/his_daily.jsonl. Inspect them before re-running; `git checkout -- <path>` restores the committed copy.

## 9. Done means
- `pnpm run db:load:vaccines:pg` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-vaccines` finishes with the handler ok and its marker stamped.
