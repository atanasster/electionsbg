# Repair packet — post:check-cloud › db:check-cloud
Session `20261207T231436Z-6b75`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `post:check-cloud`
- Step: `db:check-cloud` (phase verify)
- Command: `pnpm run db:check-cloud`
- Result: error, exit 2, after 602ms
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:check-cloud
```

## 3. Evidence
First error line: `could not read local (postgres://postgres:***@localhost:5433/electionsbg): the database system is not yet accepting connections`
Log `logs/pipeline/20261207T231436Z-6b75/033-db_check-cloud.log` — showing lines 1–12 of 12; the first error line is line 9.
```
    1  # step     db:check-cloud
    2  # command  pnpm run db:check-cloud
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-07T23:54:11.294Z
    7  
    8  23:54:11.587 ! $ tsx scripts/db/check_cloud_migrations.ts
    9  23:54:11.860 ! could not read local (postgres://postgres:***@localhost:5433/electionsbg): the database system is not yet accepting connections
   10  23:54:11.893 ! [ELIFECYCLE] Command failed with exit code 2.
   11  
   12  # ended    2026-12-07T23:54:11.897Z · error · exit 2 · 602 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/db/check_cloud_migrations.ts`
- Local imports: `scripts/db/lib/pg.ts`, `scripts/db/lib/sqlCommentDrift.ts`
- Tests: `scripts/db/lib/pg.test.ts`, `scripts/db/lib/sqlCommentDrift.test.ts`

## 6. What changed
Recent commits touching that code:
```
233646e386 2026-12-02 lock-hygiene T3: bounded lock waits for exec/execEach on the serving database
e70d035a25 2026-12-02 lock-hygiene T1a: catalog-guarded DDL helpers (210) + per-process bootstrap in exec/execEach
c03db9ec1a 2026-11-13 pipeline: fix review findings — stamp/scope loss, owed post-steps, publish manifest races, verify crash vs drift, lock/commit races, classifier, redaction, handler gaps, watcher fake changes
1592a49200 2026-10-31 chore: move from npm to pnpm 12.16.1
8eaff0cb4a 2026-09-13 fix(db): classify comment-only schema drift separately
```
This step's last outcomes in earlier sessions:
- 2026-12-03T08:41 ok 2s (20261203T054116Z-5bd4)
- 2026-12-03T09:57 ok 2s (20261203T092235Z-81c0)
- 2026-12-05T02:54 ok 2s (20261205T001136Z-1efe)
- 2026-12-05T06:11 ok 2s (20261205T054848Z-bd9e)
- 2026-12-07T07:28 ok 2s (20261207T031416Z-a00e)

## 7. Guidance
- Classifier hint (unknown): Exit 2 with no recognisable error — read the full log.

## 8. State left behind
- Post-step post:check-cloud did not complete; the publish is held.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run db:check-cloud` exits 0 when re-run.
- Then the next `pnpm run pipeline:ingest` runs this post-step ok.
