# Repair packet — update-noi › noi:write_pensions
Session `20261209T233044Z-bb33`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `update-noi`
- Step: `noi:write_pensions` (phase ingest)
- Command: `pnpm exec tsx scripts/budget/noi/__write_pensions.ts --fetch`
- Result: error, exit 1, after 820ms
- Class: `code-bug` (retryable: no)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm exec tsx scripts/budget/noi/__write_pensions.ts --fetch
```

## 3. Evidence
First error line: `Error: Cannot find module 'adm-zip'`
Log `logs/pipeline/20261209T233044Z-bb33/044-noi_write_pensions.log` — showing lines 1–31 of 31; the first error line is line 12.
```
    1  # step     noi:write_pensions
    2  # command  pnpm exec tsx scripts/budget/noi/__write_pensions.ts --fetch
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  30 min
    6  # started  2026-12-10T00:18:44.425Z
    7  
    8  00:18:45.232 ! node:internal/modules/cjs/loader:1430
    9  00:18:45.232 !   const err = new Error(message);
   10  00:18:45.232 !               ^
   11  00:18:45.232 ! 
   12  00:18:45.232 ! Error: Cannot find module 'adm-zip'
   13  00:18:45.232 ! Require stack:
   14  00:18:45.232 ! - /Users/atanasster/data-bg/scripts/lib/adm_zip.ts
   15  00:18:45.232 !     at node:internal/modules/cjs/loader:1430:15
   16  00:18:45.232 !     at nextResolveSimple (/Users/atanasster/data-bg/node_modules/tsx/dist/register-D46fvsV_.cjs:4:1004)
   17  00:18:45.232 !     at /Users/atanasster/data-bg/node_modules/tsx/dist/register-D46fvsV_.cjs:3:2630
   18  00:18:45.232 !     at /Users/atanasster/data-bg/node_modules/tsx/dist/register-D46fvsV_.cjs:3:1542
   19  00:18:45.232 !     at resolveTsPaths (/Users/atanasster/data-bg/node_modules/tsx/dist/register-D46fvsV_.cjs:4:760)
   20  00:18:45.232 !     at /Users/atanasster/data-bg/node_modules/tsx/dist/register-D46fvsV_.cjs:4:1102
   21  00:18:45.232 !     at m._resolveFilename (file:///Users/atanasster/data-bg/node_modules/tsx/dist/register-B7jrtLTO.mjs:1:789)
   22  00:18:45.232 !     at defaultResolveImpl (node:internal/modules/cjs/loader:1040:19)
   23  00:18:45.232 !     at resolveForCJSWithHooks (node:internal/modules/cjs/loader:1045:22)
   24  00:18:45.232 !     at Function._load (node:internal/modules/cjs/loader:1216:25) {
   25  00:18:45.232 !   code: 'MODULE_NOT_FOUND',
   26  00:18:45.232 !   requireStack: [ '/Users/atanasster/data-bg/scripts/lib/adm_zip.ts' ]
   27  00:18:45.232 ! }
   28  00:18:45.232 ! 
   29  00:18:45.232 ! Node.js v22.23.4
   30  
   31  # ended    2026-12-10T00:18:45.246Z · error · exit 1 · 820 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/budget/noi/__write_pensions.ts`
- Local imports: `scripts/budget/noi/parse_yearbook_xlsx.ts`
- Tests: _(none found next to these files)_

## 6. What changed
Recent commits touching that code:
```
b2e4bc3b84 2026-11-23 pipeline: automate the КФН, НОИ yearbook and Interreg fetches; fix four watchers
f09e01aafe 2026-07-11 pensions: /pensions view — НОИ pillar 1 (ДОО) + КФН pillars 2/3
```
Watcher state of the source(s) that triggered this run:
- `nssi_yearbook`: 1/3 yearbook ZIP(s) published · tracking 2024, 2025, 2026 · hash 2791f1ed132aab47
```json
{
  "signatures": {
    "2024": "1504413|Fri, 04 Dec 2026 12:17:08 GMT|\"fcfda62e983dd1:0\"",
    "2025": "status:302",
    "2026": "status:302"
  },
  "realZip": {
    "2024": true,
    "2025": false,
    "2026": false
  },
  "years": [
    2024,
    2025,
    2026
  ]
}
```
This step's last outcomes in earlier sessions:
- 2026-11-23T02:07 ok 5s (20261123T020043Z-c698)

## 7. Guidance
- Classifier hint (code-bug): A code error in the script — the stack's first frame under scripts/ is where to look.
- The runbook for this handler: .claude/skills/update-noi/SKILL.md (troubleshooting section).

## 8. State left behind
- Marker state/ingest/update-noi.json was NOT stamped — the handler re-queues on the next run.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm exec tsx scripts/budget/noi/__write_pensions.ts --fetch` exits 0 when re-run.
- Then `pnpm run pipeline:ingest --only update-noi` finishes with the handler ok and its marker stamped.
