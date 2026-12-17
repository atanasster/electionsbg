# Repair packet — cloud › prices:ingest:cloud
Session `20261217T025455Z-b60a`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `cloud`
- Step: `prices:ingest:cloud` (phase publish)
- Command: `pnpm run prices:ingest:cloud`
- Result: timeout, exit signal, after 1h 30m 01s
- Class: `timeout` (retryable: no)

## 2. Reproduce
```bash
nc -z 127.0.0.1 5434 && pnpm run prices:ingest:cloud
```

## 3. Evidence
First error line: `[product-days] 1,045,058 rows for 3,000 products`
Log `logs/pipeline/20261217T025455Z-b60a/051-prices_ingest_cloud.log` — showing lines 1–19 of 19; the first error line is line 16.
```
    1  # step     prices:ingest:cloud
    2  # command  pnpm run prices:ingest:cloud
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   cloud
    5  # timeout  90 min
    6  # started  2026-12-17T03:27:39.707Z
    7  
    8  03:27:40.103 ! $ DATABASE_URL=postgres://postgres@127.0.0.1:5434/electionsbg pnpm run prices
    9  03:27:40.184 ! $ NODE_OPTIONS=--max-old-space-size=6144 tsx ./scripts/prices/ingest.ts
   10  03:27:41.637 ! (node:96933) DeprecationWarning: pgpass support is deprecated and will be removed in pg@9.0. You can provide an async function as the password property to the Client/Pool constructor that returns a password instead. Within this function you can call the pgpass module in your own code.
   11  03:27:41.640 ! (Use `node --trace-deprecation ...` to show where the warning was created)
   12  03:33:42.825   [prices] 2026-12-15: 1,099,775 rows · 167 settlements · 61 chains · +14,931 facts, 13,810 closed · 143 legacy-code rows skipped
   13  03:39:20.593   [prices] 2026-12-16: 1,101,237 rows · 167 settlements · 61 chains · +9,815 facts, 8,929 closed · 143 legacy-code rows skipped
   14  03:44:34.766   [catalog] 120,502 products · 4,373 multi-chain (3.6%) · 41,077 without a parsed size · 0 unmatched skus · 6,621 retired
   15  03:44:45.492   [product-days] 3,000 head products (2,987 incremental, 13 full) in 2 weight-balanced batches
   16  03:45:06.241   [product-days] 1,045,058 rows for 3,000 products
   17  04:57:39.758 # TIMEOUT after 90 min — SIGTERM to the process group
   18  
   19  # ended    2026-12-17T04:57:40.384Z · timeout · exit signal SIGTERM · 5400635 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
_(the command names no script file; start from the command above)_

## 6. What changed
Recent commits touching that code:
_(none found)_
This step's last outcomes in earlier sessions:
- 2026-12-12T00:08 skipped 0ms (20261212T000424Z-2964)
- 2026-12-12T02:23 ok 12m 06s (20261212T010656Z-3ea9)
- 2026-12-13T01:03 ok 1h 20m 09s (20261212T233915Z-fa85)
- 2026-12-14T01:31 ok 1h 11m 48s (20261214T001645Z-a91b)
- 2026-12-15T01:05 ok 1h 08m 45s (20261214T233748Z-6782)

## 7. Guidance
- Classifier hint (timeout): The step exceeded its timeout and was killed — check whether it hung (no output for a long stretch) or is just slower than its budget.

## 8. State left behind
- state/upload/pending.json is left on disk — the publish is NOT complete.
- Steps after prices:ingest:cloud in this publish were not run.
- Every :cloud loader is idempotent: re-running this one after the fix is safe.

## 9. Done means
- `pnpm run prices:ingest:cloud` exits 0.
- Then: `pnpm run pipeline:publish --yes --start-at "prices:ingest:cloud"` finishes with exit 0 and clears the manifest.
