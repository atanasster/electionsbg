# Repair packet — post:home › home:health
Session `20261207T031416Z-a00e`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `post:home`
- Step: `home:health` (phase verify)
- Command: `pnpm run home:health`
- Result: error, exit 1, after 462ms
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run home:health
```

## 3. Evidence
First error line: `home: stale — opencalls: last moved 2026-10-21, 46d behind, ceiling 45d`
Log `logs/pipeline/20261207T031416Z-a00e/033-home_health.log` — showing lines 1–23 of 23; the first error line is line 20.
```
    1  # step     home:health
    2  # command  pnpm run home:health
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-07T07:28:43.388Z
    7  
    8  07:28:43.679 ! $ tsx scripts/db/gen_home/health.ts
    9  07:28:43.843   home: hub_stats computedAt 2026-11-30
   10  07:28:43.843   home: feed computedAt 2026-12-06 · 24 events
   11  07:28:43.843     budget       ok  2026-10-31  36d behind · ceiling 120d
   12  07:28:43.843     council      ok  2026-12-02  4d behind · ceiling 45d
   13  07:28:43.843     debt         ok  2026-11-09  27d behind · ceiling 75d
   14  07:28:43.843     elections    ok  2026-04-19  231d behind · no cadence
   15  07:28:43.843     intl_debt    ok  —           no vintage
   16  07:28:43.843     macro        ok  2026-12-01  5d behind · ceiling 60d
   17  07:28:43.843     opencalls    ok  2026-10-21  46d behind · ceiling 45d  ⚠ STALE
   18  07:28:43.843     parliament   ok  2026-12-04  2d behind · ceiling 90d
   19  07:28:43.843     prices       ok  2026-12-06  0d behind · ceiling 5d
   20  07:28:43.843 ! home: stale — opencalls: last moved 2026-10-21, 46d behind, ceiling 45d
   21  07:28:43.848 ! [ELIFECYCLE] Command failed with exit code 1.
   22  
   23  # ended    2026-12-07T07:28:43.856Z · error · exit 1 · 462 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/db/gen_home/health.ts`
- Local imports: `scripts/db/gen_home/events/adapters.ts`, `scripts/db/gen_home/period.ts`, `scripts/db/lib/bucket.ts`, `src/data/home/homeTypes.ts`
- Tests: `scripts/db/gen_home/health.test.ts`, `scripts/db/gen_home/events/adapters.test.ts`, `src/data/home/homeTypes.test.ts`

## 6. What changed
Recent commits touching that code:
```
1592a49200 2026-10-31 chore: move from npm to pnpm 12.16.1
2eab28d3ff 2026-09-27 home: retire the flyover band and freeze the money-map article images
1566f6fd0f 2026-09-06 flyover tier0 step 3: the artifact, and the numbers that name their basis
3fba99a545 2026-09-01 home KPIs land on their own number, not at the top of the page
95eaac2193 2026-09-01 home dashboard phase 6: watcher integration and operational hardening
```
This step's last outcomes in earlier sessions:
- 2026-12-02T10:00 ok 430ms (20261202T073531Z-651e)
- 2026-12-03T08:41 ok 458ms (20261203T054116Z-5bd4)
- 2026-12-03T09:57 ok 429ms (20261203T092235Z-81c0)
- 2026-12-05T02:54 ok 220ms (20261205T001136Z-1efe)
- 2026-12-05T06:11 ok 590ms (20261205T054848Z-bd9e)

## 7. Guidance
- Classifier hint (unknown): Exit 1 with no recognisable error — read the full log.

## 8. State left behind
- Post-step post:home did not complete; the publish is held.
- Files this run wrote under the handler's outputs, left UNCOMMITTED: data/home/feed.json, data/home/flyover.json, data/home/price_events.json. Inspect them before re-running; `git checkout -- <path>` restores the committed copy.

## 9. Done means
- `pnpm run home:health` exits 0 when re-run.
- Then the next `pnpm run pipeline:ingest` runs this post-step ok.
