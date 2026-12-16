# Repair packet — update-funds › db:load:place-dim:pg › via BG proxy
Session `20261216T154541Z-4851`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-funds`
- Step: `db:load:place-dim:pg › via BG proxy` (phase derive)
- Command: `pnpm run db:load:place-dim:pg`
- Result: error, exit 1, after 817ms
- Class: `db-local-down` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:load:place-dim:pg
```

## 3. Evidence
First error line: `code: 'ECONNREFUSED',`
Line the classifier matched: `Error: connect ECONNREFUSED 127.0.0.1:5433`
Log `logs/pipeline/20261216T154541Z-4851/023-db_load_place-dim_pg_via_BG_proxy.log` — showing lines 1–46 of 46; the first error line is line 37.
```
    1  # step     db:load:place-dim:pg › via BG proxy
    2  # command  pnpm run db:load:place-dim:pg
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  29.729333333333333 min
    6  # egress   via BG proxy mac:8118
    7  # started  2026-12-16T16:30:27.687Z
    8  
    9  16:30:28.048 ! $ tsx scripts/db/load_place_dim_pg.ts
   10  16:30:28.117 ! (node:37250) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   11  16:30:28.117 ! (Use `node --trace-warnings ...` to show where the warning was created)
   12  16:30:28.224 ! (node:37255) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   13  16:30:28.224 ! (Use `node --trace-warnings ...` to show where the warning was created)
   14  16:30:28.331 ! (node:37255) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   15  16:30:28.331 ! (Use `node --trace-warnings ...` to show where the warning was created)
   16  16:30:28.403 ! AggregateError [ECONNREFUSED]: 
   17  16:30:28.403 !     at /Users/atanasster/data-bg/node_modules/pg-pool/index.js:45:11
   18  16:30:28.403 !     at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
   19  16:30:28.403 !     at async <anonymous> (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:221:22)
   20  16:30:28.403 !     at async exec (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:327:3)
   21  16:30:28.403 !     at async main (/Users/atanasster/data-bg/scripts/db/load_place_dim_pg.ts:328:33) {
   22  16:30:28.403 !   code: 'ECONNREFUSED',
   23  16:30:28.403 !   [errors]: [
   24  16:30:28.403 !     Error: connect ECONNREFUSED ::1:5433
   25  16:30:28.403 !         at createConnectionError (node:net:1679:14)
   26  16:30:28.403 !         at afterConnectMultiple (node:net:1709:16) {
   27  16:30:28.403 !       errno: -61,
   28  16:30:28.403 !       code: 'ECONNREFUSED',
   29  16:30:28.403 !       syscall: 'connect',
   30  16:30:28.403 !       address: '::1',
   31  16:30:28.403 !       port: 5433
   32  16:30:28.403 !     },
   33  16:30:28.403 !     Error: connect ECONNREFUSED 127.0.0.1:5433
   34  16:30:28.403 !         at createConnectionError (node:net:1679:14)
   35  16:30:28.403 !         at afterConnectMultiple (node:net:1709:16) {
   36  16:30:28.403 !       errno: -61,
   37  16:30:28.403 !       code: 'ECONNREFUSED',
   38  16:30:28.403 !       syscall: 'connect',
   39  16:30:28.403 !       address: '127.0.0.1',
   40  16:30:28.403 !       port: 5433
   41  16:30:28.403 !     }
   42  16:30:28.403 !   ]
   43  16:30:28.403 ! }
   44  16:30:28.502 ! [ELIFECYCLE] Command failed with exit code 1.
   45  
   46  # ended    2026-12-16T16:30:28.505Z · error · exit 1 · 817 ms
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
_(no earlier runs of this step)_

## 7. Guidance
- Classifier hint (db-local-down): Local Postgres is down — `pnpm run db:pg:up`.
- The runbook for this handler: .claude/skills/update-funds/SKILL.md (troubleshooting section).

## 8. State left behind
- Marker state/ingest/update-funds.json was NOT stamped — the handler re-queues on the next run.
- Files this run wrote under the handler's outputs, left UNCOMMITTED: data/funds/beneficiaries/0.json, data/funds/beneficiaries/1.json, data/funds/beneficiaries/2.json, data/funds/beneficiaries/3.json, data/funds/beneficiaries/4.json, data/funds/beneficiaries/5.json, data/funds/beneficiaries/6.json, data/funds/beneficiaries/7.json, data/funds/beneficiaries/8.json, data/funds/beneficiaries/9.json, data/funds/beneficiaries/_x.json, data/funds/derived/absorption.json, data/funds/derived/integrity.json, data/funds/derived/mp_connected.json, data/funds/derived/political_links.json, data/funds/derived/sankey.json, data/funds/index.json, data/funds/projects/changes/BGS01.json, data/funds/projects/changes/BGS04.json, data/funds/projects/changes/BGS06.json, data/funds/projects/changes/BGS08.json, data/funds/projects/changes/BGS09.json, data/funds/projects/changes/BGS12.json, data/funds/projects/changes/BGS13.json, data/funds/projects/changes/BGS15.json, data/funds/projects/changes/BGS17.json, data/funds/projects/changes/BGS21.json, data/funds/projects/changes/BGS23.json, data/funds/projects/changes/BLG01.json, data/funds/projects/changes/BLG03.json … +215. Inspect them before re-running; `git checkout -- <path>` restores the committed copy.

## 9. Done means
- `pnpm run db:load:place-dim:pg` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-funds` finishes with the handler ok and its marker stamped.
