# Repair packet — post:home › db:gen-home-flyover
Session `20261207T231436Z-6b75`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `post:home`
- Step: `db:gen-home-flyover` (phase derive)
- Command: `pnpm run db:gen-home-flyover`
- Result: error, exit 1, after 556ms
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:gen-home-flyover
```

## 3. Evidence
First error line: `error: the database system is not yet accepting connections`
Log `logs/pipeline/20261207T231436Z-6b75/028-db_gen-home-flyover.log` — showing lines 1–36 of 36; the first error line is line 9.
```
    1  # step     db:gen-home-flyover
    2  # command  pnpm run db:gen-home-flyover
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-07T23:54:08.815Z
    7  
    8  23:54:08.881 ! $ tsx scripts/db/gen_home/flyover.ts
    9  23:54:09.353 ! error: the database system is not yet accepting connections
   10  23:54:09.353 !     at /Users/atanasster/data-bg/node_modules/pg-pool/index.js:45:11
   11  23:54:09.353 !     at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
   12  23:54:09.353 !     at async allRows (/Users/atanasster/data-bg/scripts/db/lib/pg.ts:412:21)
   13  23:54:09.353 !     at async missingRelations (/Users/atanasster/data-bg/scripts/db/gen_procurement/preflight.ts:33:17)
   14  23:54:09.353 !     at async buildArtifact (/Users/atanasster/data-bg/scripts/db/gen_home/flyover.ts:747:18)
   15  23:54:09.353 !     at async run (/Users/atanasster/data-bg/scripts/db/gen_home/flyover.ts:945:20) {
   16  23:54:09.353 !   length: 175,
   17  23:54:09.353 !   severity: 'FATAL',
   18  23:54:09.353 !   code: '57P03',
   19  23:54:09.353 !   detail: 'Consistent recovery state has not been yet reached.',
   20  23:54:09.353 !   hint: undefined,
   21  23:54:09.353 !   position: undefined,
   22  23:54:09.353 !   internalPosition: undefined,
   23  23:54:09.353 !   internalQuery: undefined,
   24  23:54:09.353 !   where: undefined,
   25  23:54:09.353 !   schema: undefined,
   26  23:54:09.353 !   table: undefined,
   27  23:54:09.353 !   column: undefined,
   28  23:54:09.353 !   dataType: undefined,
   29  23:54:09.353 !   constraint: undefined,
   30  23:54:09.353 !   file: 'postmaster.c',
   31  23:54:09.353 !   line: '2362',
   32  23:54:09.353 !   routine: 'ProcessStartupPacket'
   33  23:54:09.353 ! }
   34  23:54:09.368 ! [ELIFECYCLE] Command failed with exit code 1.
   35  
   36  # ended    2026-12-07T23:54:09.371Z · error · exit 1 · 556 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/db/gen_home/flyover.ts`
- Local imports: `scripts/db/gen_home/oblastCodes.ts`, `scripts/db/gen_procurement/preflight.ts`, `scripts/db/lib/pg.ts`, `scripts/geo/project_regions.ts`
- Tests: `scripts/db/gen_home/oblastCodes.test.ts`, `scripts/db/lib/pg.test.ts`, `scripts/geo/project_regions.test.ts`

## 6. What changed
Recent commits touching that code:
```
233646e386 2026-12-02 lock-hygiene T3: bounded lock waits for exec/execEach on the serving database
e70d035a25 2026-12-02 lock-hygiene T1a: catalog-guarded DDL helpers (210) + per-process bootstrap in exec/execEach
1592a49200 2026-10-31 chore: move from npm to pnpm 12.16.1
f555d52d32 2026-10-12 flyover: remove the retired home band's leftovers
b7c32578d1 2026-09-12 docs: consolidate completed implementation plans
```
This step's last outcomes in earlier sessions:
- 2026-12-03T08:41 ok 6s (20261203T054116Z-5bd4)
- 2026-12-03T09:56 ok 6s (20261203T092235Z-81c0)
- 2026-12-05T02:53 ok 8s (20261205T001136Z-1efe)
- 2026-12-05T06:11 ok 18s (20261205T054848Z-bd9e)
- 2026-12-07T07:27 ok 1m 19s (20261207T031416Z-a00e)

## 7. Guidance
- Classifier hint (unknown): Exit 1 with no recognisable error — read the full log.

## 8. State left behind
- Post-step post:home did not complete; the publish is held.
- Files this run wrote under the handler's outputs, left UNCOMMITTED: data/home/hub_stats.json. Inspect them before re-running; `git checkout -- <path>` restores the committed copy.

## 9. Done means
- `pnpm run db:gen-home-flyover` exits 0 when re-run.
- Then the next `pnpm run pipeline:ingest` runs this post-step ok.
