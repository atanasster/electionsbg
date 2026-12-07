# Repair packet — verify › db:check-cloud
Session `20261207T150356Z-d066`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `verify`
- Step: `db:check-cloud` (phase verify)
- Command: `pnpm run db:check-cloud`
- Result: error, exit 2, after 3s
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
pnpm run db:check-cloud
```

## 3. Evidence
First error line: `could not read local (postgres://postgres:***@localhost:5433/electionsbg): the database system is in recovery mode`
Log `logs/pipeline/20261207T150356Z-d066/032-db_check-cloud.log` — showing lines 1–14 of 14; the first error line is line 11.
```
    1  # step     db:check-cloud
    2  # command  pnpm run db:check-cloud
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   inherit
    5  # timeout  10 min
    6  # started  2026-12-07T15:48:23.988Z
    7  
    8  15:48:24.287 ! $ tsx scripts/db/check_cloud_migrations.ts
    9  15:48:24.881 ! (node:11252) DeprecationWarning: pgpass support is deprecated and will be removed in pg@9.0. You can provide an async function as the password property to the Client/Pool constructor that returns a password instead. Within this function you can call the pgpass module in your own code.
   10  15:48:24.881 ! (Use `node --trace-deprecation ...` to show where the warning was created)
   11  15:48:27.194 ! could not read local (postgres://postgres:***@localhost:5433/electionsbg): the database system is in recovery mode
   12  15:48:27.203 ! [ELIFECYCLE] Command failed with exit code 2.
   13  
   14  # ended    2026-12-07T15:48:27.210Z · error · exit 2 · 3218 ms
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
- 2026-12-02T13:47 ok 2s (20261202T130338Z-c132)
- 2026-12-03T13:42 ok 2s (20261203T095741Z-7061)
- 2026-12-05T04:21 ok 3s (20261205T025408Z-a8a7)
- 2026-12-05T07:19 ok 2s (20261205T061212Z-ceed)
- 2026-12-07T14:26 ok 19s (20261207T130543Z-bcd5)

## 7. Guidance
- Classifier hint (unknown): Exit 2 with no recognisable error — read the full log.

## 8. State left behind
- state/upload/pending.json is left on disk — the publish is NOT complete.
- Everything was published; db:check-cloud could not finish checking it, so the manifest was kept. Resuming re-runs only the verification.

## 9. Done means
- `pnpm run db:check-cloud` exits 0.
- Then: `pnpm run pipeline:publish --yes --start-at "db:check-cloud"` finishes with exit 0 and clears the manifest.
