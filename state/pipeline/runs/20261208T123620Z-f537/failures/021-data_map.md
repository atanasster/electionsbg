# Repair packet — post:data-map › data:map
Session `20261208T123620Z-f537`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `post:data-map`
- Step: `data:map` (phase derive)
- Command: `pnpm run data:map`
- Result: error, exit 1, after 1s
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run data:map
```

## 3. Evidence
First error line: `Add each to the owning DatasetDef's tables[] in model.ts — or, if it is scratch, ingest plumbing or an operator override, to UNCLAIMED with the reason. A whole corpus with no node is a MISSING DATASET, not an UNCLAIMED entry.`
Log `logs/pipeline/20261208T123620Z-f537/021-data_map.log` — showing lines 1–20 of 20; the first error line is line 16.
```
    1  # step     data:map
    2  # command  pnpm run data:map
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-08T14:23:48.441Z
    7  
    8  14:23:48.736 ! $ tsx ./scripts/data_map/build_manifest.ts
    9  14:23:49.155 ! (node:6244) ExperimentalWarning: SQLite is an experimental feature and might change at any time
   10  14:23:49.155 ! (Use `node --trace-warnings ...` to show where the warning was created)
   11  14:23:49.510 ! 
   12  14:23:49.510 ! data_map: 2 Postgres relation(s) belong to no dataset node:
   13  14:23:49.510 !   pipeline_input_mark
   14  14:23:49.510 !   price_product_days_mark
   15  14:23:49.510 ! 
   16  14:23:49.510 ! Add each to the owning DatasetDef's tables[] in model.ts — or, if it is scratch, ingest plumbing or an operator override, to UNCLAIMED with the reason. A whole corpus with no node is a MISSING DATASET, not an UNCLAIMED entry.
   17  14:23:49.510 ! 
   18  14:23:49.520 ! [ELIFECYCLE] Command failed with exit code 1.
   19  
   20  # ended    2026-12-08T14:23:49.529Z · error · exit 1 · 1080 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/data_map/build_manifest.ts`
- Local imports: `scripts/bucket_sync_paths.ts`, `scripts/data_map/model.ts`, `scripts/data_map/tourText.ts`, `scripts/watch/sources/index.ts`, `scripts/watch/types.ts`, `src/screens/dev/sqlLibrary.ts`
- Tests: `scripts/bucket_sync_paths.test.ts`, `scripts/data_map/model.test.ts`, `scripts/data_map/tourText.test.ts`

## 6. What changed
Recent commits touching that code:
```
3a0d8e8261 2026-11-30 data map: tender_dossier_load_mark is ingest plumbing (unblocks build)
da45afccb4 2026-11-30 data map: tender_document_route is a watch-only canary (unblocks build)
f1d1a738f6 2026-11-30 procurement: daily ЦАИС dossier handler, incremental load, tender-document canary
d9207beb9f 2026-11-28 docs: remove completed and stale plans and research notes; strip links to them
c2999c09ff 2026-11-24 data map: ЗДОИ platform source + dataset, Държавен вестник named annex and ПМС decrees, budget tables 208/209; derive AI edges from /api/db route literals (AI_DB_ROUTE_RULES)
```
This step's last outcomes in earlier sessions:
- 2026-12-05T02:53 ok 5s (20261205T001136Z-1efe)
- 2026-12-05T06:10 ok 10s (20261205T054848Z-bd9e)
- 2026-12-07T07:26 ok 31s (20261207T031416Z-a00e)
- 2026-12-07T23:54 ok 8s (20261207T231436Z-6b75)
- 2026-12-08T05:30 ok 27s (20261208T020441Z-a8c7)

## 7. Guidance
- Classifier hint (unknown): Exit 1 with no recognisable error — read the full log.

## 8. State left behind
- Post-step post:data-map did not complete; the publish is held.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run data:map` exits 0 when re-run.
- Then the next `pnpm run pipeline:ingest` runs this post-step ok.
