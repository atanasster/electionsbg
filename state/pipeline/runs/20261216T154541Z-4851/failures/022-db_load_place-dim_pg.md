# Repair packet — update-funds › db:load:place-dim:pg
Session `20261216T154541Z-4851`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-funds`
- Step: `db:load:place-dim:pg` (phase derive)
- Command: `pnpm run db:load:place-dim:pg`
- Result: error, exit 1, after 16s
- Class: `upstream-down` (retryable: yes)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:load:place-dim:pg
```

## 3. Evidence
First error line: `Error: read ECONNRESET`
Line the classifier matched: `code: 'ECONNRESET',`
Log `logs/pipeline/20261216T154541Z-4851/022-db_load_place-dim_pg.log` — showing lines 1–21 of 21; the first error line is line 9.
```
    1  # step     db:load:place-dim:pg
    2  # command  pnpm run db:load:place-dim:pg
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-16T16:30:11.446Z
    7  
    8  16:30:11.899 ! $ tsx scripts/db/load_place_dim_pg.ts
    9  16:30:27.481 ! Error: read ECONNRESET
   10  16:30:27.481 !     at /Users/atanasster/data-bg/node_modules/pg-pool/index.js:45:11
   11  16:30:27.481 !     at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
   12  16:30:27.481 !     at async <anonymous> (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:221:22)
   13  16:30:27.481 !     at async exec (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:327:3)
   14  16:30:27.481 !     at async main (/Users/atanasster/data-bg/scripts/db/load_place_dim_pg.ts:328:33) {
   15  16:30:27.481 !   errno: -54,
   16  16:30:27.481 !   code: 'ECONNRESET',
   17  16:30:27.481 !   syscall: 'read'
   18  16:30:27.481 ! }
   19  16:30:27.498 ! [ELIFECYCLE] Command failed with exit code 1.
   20  
   21  # ended    2026-12-16T16:30:27.504Z · error · exit 1 · 16055 ms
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
- `isun_eu_funds`: 53284 beneficiaries · 84937 contracts · €45,961,436,657 contracted
```json
{
  "beneficiaries": 53284,
  "contracts": 84937,
  "contractedEur": 45961436657.354324,
  "paidEur": 20664080566.455738
}
```
- `isun_eu_funds_projects`: 84937 contracts · €45,961,436,657 total · €21,151,358,916 paid
```json
{
  "contracts": 84937,
  "totalEur": 45961436657.35401,
  "paidEur": 21151358916.333794
}
```
- `keep_eu_interreg`: 11/22 programmes · newest import 2027-10-28
```json
{
  "dates": {
    "INTERREG-ROBG-2127": "2027-04-14",
    "INTERREG-GRBG-2127": "2027-02-01",
    "INTERREG-BGTR-2127": "2027-01-21",
    "INTERREG-BGMK-2127": "2027-01-18",
    "INTERREG-BGRS-2127": "2027-10-28",
    "INTERREG-BSB-2127": "2027-04-16",
    "INTERREG-DANUBE-2127": "2026-12-18",
    "INTERREG-EUROMED-2127": "2027-02-22",
    "INTERREG-EUROPE-2127": "2027-03-16",
    "INTERREG-URBACT-2127": "2027-01-25",
    "INTERREG-ESPON-2127": "2027-02-09",
    "INTERREG-ROBG-1420": null,
    "INTERREG-GRBG-1420": null,
    "INTERREG-BGTR-1420": null,
    "INTERREG-BGRS-1420": null,
    "INTERREG-BGMK-1420": null,
    "INTERREG-BSB-1420": null,
    "INTERREG-DANUBE-1420": null,
    "INTERREG-BALKANMED-1420": null,
    "INTERREG-EUROPE-1420": null,
    "INTERREG-URBACT-1420": null,
    "INTERREG-ESPON-1420": null
  }
}
```
- `isun_clean_delivery`: contracts=419 · beneficiaries=1430 page(s) of 25
```json
{
  "contracts": "419",
  "beneficiaries": "1430"
}
```
This step's last outcomes in earlier sessions:
- 2026-11-26T20:20 ok 1s (20261126T194848Z-0f39)
- 2026-12-02T08:05 ok 620ms (20261202T073531Z-651e)
- 2026-12-07T23:16 ok 4s (20261207T231436Z-6b75)
- 2026-12-07T23:59 error 2m 32s (20261207T235648Z-e2c3)
- 2026-12-08T02:04 ok 3s (20261208T020441Z-a8c7)

## 7. Guidance
- Classifier hint (upstream-down): The upstream is down or flaky — one retry later; persistent failure means a moved endpoint.
- The runbook for this handler: .claude/skills/update-funds/SKILL.md (troubleshooting section).

## 8. State left behind
- Marker state/ingest/update-funds.json was NOT stamped — the handler re-queues on the next run.
- Files this run wrote under the handler's outputs, left UNCOMMITTED: data/funds/beneficiaries/0.json, data/funds/beneficiaries/1.json, data/funds/beneficiaries/2.json, data/funds/beneficiaries/3.json, data/funds/beneficiaries/4.json, data/funds/beneficiaries/5.json, data/funds/beneficiaries/6.json, data/funds/beneficiaries/7.json, data/funds/beneficiaries/8.json, data/funds/beneficiaries/9.json, data/funds/beneficiaries/_x.json, data/funds/derived/absorption.json, data/funds/derived/integrity.json, data/funds/derived/mp_connected.json, data/funds/derived/political_links.json, data/funds/derived/sankey.json, data/funds/index.json, data/funds/projects/changes/BGS01.json, data/funds/projects/changes/BGS04.json, data/funds/projects/changes/BGS06.json, data/funds/projects/changes/BGS08.json, data/funds/projects/changes/BGS09.json, data/funds/projects/changes/BGS12.json, data/funds/projects/changes/BGS13.json, data/funds/projects/changes/BGS15.json, data/funds/projects/changes/BGS17.json, data/funds/projects/changes/BGS21.json, data/funds/projects/changes/BGS23.json, data/funds/projects/changes/BLG01.json, data/funds/projects/changes/BLG03.json … +215. Inspect them before re-running; `git checkout -- <path>` restores the committed copy.

## 9. Done means
- `pnpm run db:load:place-dim:pg` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-funds` finishes with the handler ok and its marker stamped.
