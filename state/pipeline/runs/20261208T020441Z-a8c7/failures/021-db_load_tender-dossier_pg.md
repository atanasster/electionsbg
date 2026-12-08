# Repair packet — eop_dossier › db:load:tender-dossier:pg
Session `20261208T020441Z-a8c7`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `eop_dossier`
- Step: `db:load:tender-dossier:pg` (phase derive)
- Command: `pnpm run db:load:tender-dossier:pg --incremental`
- Result: error, exit 1, after 57m 21s
- Class: `db-local-down` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:load:tender-dossier:pg --incremental
```

## 3. Evidence
First error line: `at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)`
Line the classifier matched: `Error: Connection terminated unexpectedly`
Log `logs/pipeline/20261208T020441Z-a8c7/021-db_load_tender-dossier_pg.log` — showing lines 1–41 of 41; the first error line is line 30.
```
    1  # step     db:load:tender-dossier:pg
    2  # command  pnpm run db:load:tender-dossier:pg --incremental
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  90 min
    6  # egress   via BG proxy mac:8118
    7  # started  2026-12-08T03:55:06.444Z
    8  
    9  03:55:06.750 ! $ NODE_OPTIONS=--max-old-space-size=4096 tsx scripts/db/load_tender_dossier_pg.ts --incremental
   10  03:55:06.815 ! (node:3328) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   11  03:55:06.815 ! (Use `node --trace-warnings ...` to show where the warning was created)
   12  03:55:06.929 ! (node:3329) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   13  03:55:06.929 ! (Use `node --trace-warnings ...` to show where the warning was created)
   14  03:55:07.013 ! (node:3329) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   15  03:55:07.013 ! (Use `node --trace-warnings ...` to show where the warning was created)
   16  03:55:07.067 ! (node:3329) ExperimentalWarning: SQLite is an experimental feature and might change at any time
   17  04:52:27.799   → capture covers 137,696 procedure(s) (137,696 tenderId(s))
   18  04:52:27.806 ! node:events:497
   19  04:52:27.806 !       throw er; // Unhandled 'error' event
   20  04:52:27.807 !       ^
   21  04:52:27.807 ! 
   22  04:52:27.807 ! Error: Connection terminated unexpectedly
   23  04:52:27.807 !     at Connection.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:199:73)
   24  04:52:27.807 !     at Object.onceWrapper (node:events:633:28)
   25  04:52:27.807 !     at Connection.emit (node:events:519:28)
   26  04:52:27.807 !     at Socket.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/connection.js:63:12)
   27  04:52:27.807 !     at Socket.emit (node:events:519:28)
   28  04:52:27.807 !     at TCP.<anonymous> (node:net:347:12)
   29  04:52:27.807 ! Emitted 'error' event on Client instance at:
   30  04:52:27.807 !     at Client._handleErrorEvent (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:417:10)
   31  04:52:27.807 !     at Connection.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/client.js:217:16)
   32  04:52:27.807 !     at Object.onceWrapper (node:events:633:28)
   33  04:52:27.807 !     at Connection.emit (node:events:519:28)
   34  04:52:27.807 !     at Socket.<anonymous> (/Users/atanasster/data-bg/node_modules/pg/lib/connection.js:63:12)
   35  04:52:27.808 !     at Socket.emit (node:events:519:28)
   36  04:52:27.808 !     at TCP.<anonymous> (node:net:347:12)
   37  04:52:27.808 ! 
   38  04:52:27.808 ! Node.js v22.23.4
   39  04:52:27.920 ! [ELIFECYCLE] Command failed with exit code 1.
   40  
   41  # ended    2026-12-08T04:52:27.967Z · error · exit 1 · 3441490 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/db/load_tender_dossier_pg.ts`
- Local imports: `scripts/db/lib/copy.ts`, `scripts/db/lib/pg.ts`, `scripts/procurement/eop_api.ts`, `scripts/procurement/eop_doc_kind.ts`, `scripts/procurement/eop_dossier_slices.ts`, `scripts/procurement/eop_dossier_store.ts`, `scripts/procurement/eop_enums.ts`, `scripts/procurement/eop_notice_parse.ts`
- Tests: `scripts/db/lib/copy.test.ts`, `scripts/db/lib/pg.test.ts`, `scripts/procurement/eop_api.test.ts`, `scripts/procurement/eop_doc_kind.test.ts`, `scripts/procurement/eop_dossier_slices.test.ts`, `scripts/procurement/eop_dossier_store.test.ts`, `scripts/procurement/eop_enums.test.ts`, `scripts/procurement/eop_notice_parse.test.ts`

## 6. What changed
Recent commits touching that code:
```
233646e386 2026-12-02 lock-hygiene T3: bounded lock waits for exec/execEach on the serving database
e70d035a25 2026-12-02 lock-hygiene T1a: catalog-guarded DDL helpers (210) + per-process bootstrap in exec/execEach
afe81a0a63 2026-11-30 procurement: dossier-store readers never take the write lock
472f64c449 2026-11-30 procurement: wider transport-retry budget for the ЦАИС client, with an outage cut-off
f1d1a738f6 2026-11-30 procurement: daily ЦАИС dossier handler, incremental load, tender-document canary
```
Watcher state of the source(s) that triggered this run:
- `eop_procurement`: latest published day 2026-12-05; 10/12 recent days published, hash e0495018b9046e91
```json
{
  "latestDay": "2026-12-05",
  "days": [
    {
      "day": "2026-12-05",
      "len": 2
    },
    {
      "day": "2026-12-04",
      "len": 833593
    },
    {
      "day": "2026-12-03",
      "len": 486458
    },
    {
      "day": "2026-12-02",
      "len": 711968
    },
    {
      "day": "2026-12-01",
      "len": 531730
    },
    {
      "day": "2026-11-30",
      "len": 661958
    },
    {
      "day": "2026-11-29",
      "len": 2
    },
    {
      "day": "2026-11-28",
      "len": 18949
    },
    {
      "day": "2026-11-27",
      "len": 445754
    },
    {
      "day": "2026-11-26",
      "len": 549890
    }
  ]
}
```
This step's last outcomes in earlier sessions:
- 2026-12-03T09:55 ok 26m 25s (20261203T092235Z-81c0)
- 2026-12-05T06:07 ok 12m 59s (20261205T054848Z-bd9e)

## 7. Guidance
- Classifier hint (db-local-down): Local Postgres is down — `pnpm run db:pg:up`. The step is pinned to the local database, so this dropped connection was the docker Postgres (restarted, OOM-killed, or its container removed) — `docker ps -a | grep electionsbg-pg`.
- The runbook for this handler: .claude/skills/update-procurement/SKILL.md (troubleshooting section).
Rules a fix must NOT break:
- Never run the dossier crawl and a second crawl against the same store at once.
- Never run tier-B (ingest_eop_spec_text.ts) through the BG proxy — it downloads files over the home line's upload.

## 8. State left behind
- Marker state/ingest/eop_dossier.json was NOT stamped — the handler re-queues on the next run.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run db:load:tender-dossier:pg --incremental` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only eop_dossier` finishes with the handler ok and its marker stamped.
