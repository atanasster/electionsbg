# Repair packet — post:check-generated › db:check-generated › via BG proxy
Session `20261212T005439Z-30d5`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `post:check-generated`
- Step: `db:check-generated › via BG proxy` (phase verify)
- Command: `pnpm run db:check-generated`
- Result: error, exit 2, after 11s
- Class: `upstream-down` (retryable: yes)

## 2. Reproduce
```bash
DATABASE_URL=postgres://postgres:***@localhost:5433/electionsbg pnpm run db:check-generated
```

## 3. Evidence
First error line: `? parliament/votes/derived/hub_stats.json UNREACHABLE could not reach the bucket: fetch failed`
Log `logs/pipeline/20261212T005439Z-30d5/014-db_check-generated_via_BG_proxy.log` — showing lines 1–36 of 36; the first error line is line 31.
```
    1  # step     db:check-generated › via BG proxy
    2  # command  pnpm run db:check-generated
    3  # cwd      /Users/atanasster/data-bg
    4  # db pin   local (postgres://postgres:***@localhost:5433/electionsbg)
    5  # timeout  29.732066666666668 min
    6  # egress   via BG proxy 100.81.96.42:8118
    7  # started  2026-12-12T00:59:27.701Z
    8  
    9  00:59:28.040 ! $ tsx scripts/db/check_generated_artifacts.ts
   10  00:59:28.090 ! (node:82869) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   11  00:59:28.090 ! (Use `node --trace-warnings ...` to show where the warning was created)
   12  00:59:28.177 ! (node:82870) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   13  00:59:28.177 ! (Use `node --trace-warnings ...` to show where the warning was created)
   14  00:59:28.240 ! (node:82870) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.
   15  00:59:28.240 ! (Use `node --trace-warnings ...` to show where the warning was created)
   16  00:59:38.781   ? procurement/derived/hub_stats.json         UNREACHABLE could not reach the bucket: fetch failed
   17  00:59:38.781   ? procurement/derived/sector_stats.json      UNREACHABLE could not reach the bucket: fetch failed
   18  00:59:38.781   ? culture/derived/hub_stats.json             UNREACHABLE could not reach the bucket: fetch failed
   19  00:59:38.781   ? roads/derived/hub_stats.json               UNREACHABLE could not reach the bucket: fetch failed
   20  00:59:38.781   ? water/flood_maintenance.json               UNREACHABLE could not reach the bucket: fetch failed
   21  00:59:38.781   ? water/derived/hub_stats.json               UNREACHABLE could not reach the bucket: fetch failed
   22  00:59:38.781   ? transport/derived/hub_stats.json           UNREACHABLE could not reach the bucket: fetch failed
   23  00:59:38.781   ? education/derived/hub_stats.json           UNREACHABLE could not reach the bucket: fetch failed
   24  00:59:38.781   ? health/derived/hub_stats.json              UNREACHABLE could not reach the bucket: fetch failed
   25  00:59:38.781   ? governance/hub_stats.json                  UNREACHABLE could not reach the bucket: fetch failed
   26  00:59:38.781   ? home/flyover.json                          UNREACHABLE could not reach the bucket: fetch failed
   27  00:59:38.781   ? home/hub_stats.json                        UNREACHABLE could not reach the bucket: fetch failed
   28  00:59:38.781   ? home/price_events.json                     UNREACHABLE could not reach the bucket: fetch failed
   29  00:59:38.781   ? home/feed.json                             UNREACHABLE could not reach the bucket: fetch failed
   30  00:59:38.781   ? governance/declarations_hub_stats.json     UNREACHABLE could not reach the bucket: fetch failed
   31  00:59:38.781   ? parliament/votes/derived/hub_stats.json    UNREACHABLE could not reach the bucket: fetch failed
   32  00:59:38.781   
   33  00:59:38.781   16 artifact(s) could not be compared — the bucket was unreachable for them; nothing was verified.
   34  00:59:38.795 ! [ELIFECYCLE] Command failed with exit code 2.
   35  
   36  # ended    2026-12-12T00:59:38.798Z · error · exit 2 · 11097 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/db/check_generated_artifacts.ts`
- Local imports: `scripts/db/lib/bucket.ts`, `scripts/db/refresh_coverage.ts`
- Tests: `scripts/db/check_generated_artifacts.test.ts`, `scripts/db/refresh_coverage.test.ts`

## 6. What changed
Recent commits touching that code:
```
031061419c 2026-11-28 docs: remove insait-gap plan and strip links to it
d9207beb9f 2026-11-28 docs: remove completed and stale plans and research notes; strip links to them
86e924e72d 2026-11-24 insait-gap P3: ПМС spending decrees from Държавен вестник — budget:dv-decrees crawler + migration 209 + db:load:budget-decrees:pg
4a84634327 2026-11-24 insait-gap P3: State Budget Law named investment projects (Приложение № 2 към чл. 110) — migration 208 + db:load:budget-named:pg
0028227c83 2026-11-24 insait-gap P2: zdoi_request migration 207 + loader + data gate; requester redaction and contact scrub
```
This step's last outcomes in earlier sessions:
_(no earlier runs of this step)_

## 7. Guidance
- Classifier hint (upstream-down): The upstream is down or flaky — one retry later; persistent failure means a moved endpoint.

## 8. State left behind
- Post-step post:check-generated did not complete; the publish is held.
- It wrote no files under its outputs.

## 9. Done means
- `pnpm run db:check-generated` exits 0 when re-run.
- Then the next `pnpm run pipeline:ingest` runs this post-step ok.
