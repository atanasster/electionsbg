# Repair packet — post:check-cloud › db:check-cloud
Session `20261212T005439Z-30d5`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `post:check-cloud`
- Step: `db:check-cloud` (phase verify)
- Command: `pnpm run db:check-cloud`
- Result: error, exit 2, after 21s
- Class: `proxy-down` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:check-cloud
```

## 3. Evidence
First error line: `` The Cloud SQL proxy is a real failure mode. Check `nc -z 127.0.0.1 5434`; restart with `pnpm run db:proxy:cloud`. ``
Line the classifier matched: `could not read cloud (postgres://postgres@127.0.0.1:5434/electionsbg): Connection terminated unexpectedly`
Log `logs/pipeline/20261212T005439Z-30d5/015-db_check-cloud.log` — showing lines 1–13 of 13; the first error line is line 10.
```
    1  # step     db:check-cloud
    2  # command  pnpm run db:check-cloud
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-12T00:59:38.820Z
    7  
    8  00:59:39.137 ! $ tsx scripts/db/check_cloud_migrations.ts
    9  00:59:59.966 ! could not read cloud (postgres://postgres@127.0.0.1:5434/electionsbg): Connection terminated unexpectedly
   10  00:59:59.966 !   The Cloud SQL proxy is a real failure mode. Check `nc -z 127.0.0.1 5434`; restart with `pnpm run db:proxy:cloud`.
   11  00:59:59.979 ! [ELIFECYCLE] Command failed with exit code 2.
   12  
   13  # ended    2026-12-12T00:59:59.982Z · error · exit 2 · 21162 ms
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
- 2026-12-10T00:33 ok 2s (20261209T233044Z-bb33)
- 2026-12-10T00:52 ok 4s (20261210T003408Z-d985)
- 2026-12-11T00:15 ok 2s (20261210T233134Z-c013)
- 2026-12-11T02:18 ok 4s (20261211T020247Z-7524)
- 2026-12-12T00:04 ok 2s (20261211T233057Z-2f42)

## 7. Guidance
- Classifier hint (proxy-down): The Cloud SQL proxy dropped — `nc -z 127.0.0.1 5434`, then `pnpm run db:proxy:cloud`; nothing committed, re-run the step.

## 8. State left behind
- Post-step post:check-cloud did not complete; the publish is held.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run db:check-cloud` exits 0 when re-run.
- Then the next `pnpm run pipeline:ingest` runs this post-step ok.
