# Nightly pipeline: Postgres crashes + speed — v1

Status: DONE 2026-12-08, except B9 and a stable `person_id` (Tier 4, separate plans). A3 is replaced by I/O tuning plus a clean-shutdown grace, because pgdata stays on USB (internal disk space is scarce). Commits, deviations, the real-database check and what is still open are in §4.

Sources for every figure below: `state/perf/process-watch-report.jsonl`,
`state/perf/upload-watch-changes.jsonl`, `logs/pipeline/<run>/`,
`docker logs electionsbg-pg`, and `logs/pg-crash-watch/events.log` (the
`docker events` watcher left on since 2026-12-07).

## 0. Summary

1. **The crashes and most of this week's slowdown have one cause: the Postgres data now
   sits on a USB drive.** Docker Desktop's disk image (`Docker.raw`, 94 GB, of which pgdata
   is 39 GB) moved to `/Volumes/Storage` (APFS, **USB**) on 2026-12-05. The same steps
   were stable for six weeks before that and got 10–60x slower after it. Each of the last
   seven crashes happened in the same second as a healthcheck that hung past its 3 s
   timeout.
2. **Most of the steady nightly cost is full rebuilds of data that changes very little.**
   One night is typically **1–4 h of ingest plus 0.5–2 h of cloud publish**. Six jobs
   account for most of it, and each rebuilds or re-fetches its whole corpus every night:
   ЗДОИ, TR, contracts/tenders, prices (which runs twice), the ЦАИС dossier and the person
   chain.

Target: a normal night finishes in **under 45 min end to end** (ingest plus publish), and a
night with no changes finishes in under 10 min.

## 1. Postgres crashes

### Evidence

Per-step durations (seconds) of the same steps. Each one ran in about the same time for
weeks, until the disk move:

| step | Oct 15 → Dec 3 (typical) | Dec 5 | Dec 7 | Dec 8 |
| --- | --- | --- | --- | --- |
| `db:load:agri-hub-stats:pg` | 12–35 | – | – | **1,261** |
| `db:load:tr-company-place:pg` | 7–19 | 12 | 39 | **331** |
| `db:load:graph:pg` | 10–33 | 18 | 315 | **179** |
| `db:load:persons-browse:pg` | 12–29 | – | **566** | 65 |
| `tr:daily-refresh` (reconstruct) | 193–530 | 597 | **2,392** | – |
| `db:load:tr:pg` | 142–380 | 261 | **1,967** | – |
| `db:resolve:persons` | 131–180 | – | 450 | 435 |
| `ingest_eop_dossier` | 320–363 | 320 | – | **3,242** |

Crashes (`server process (PID n) exited with exit code 2`): 11 on 2026-12-07 and 3 more on
2026-12-08 (04:16:28, 04:53:21, and one inside the dossier load). In every one since the
events watcher started (16:43, 22:35, 23:53, 23:58, 04:16, 04:53 …):

- a `pg_isready` healthcheck exec ran for **6 s or more** against a 3 s timeout, and its
  `exec_die` lands in the crash's second (exit 127, or 2);
- the crashed PID has **no** `connection received` line. It was a backend killed during
  startup, which is the shape of the healthcheck's own backend.

The healthcheck opens a full backend every 3 s (`pg_isready -d electionsbg`). When a startup
takes more than 3 s, the database is stalled on I/O, and that only began on the USB disk.
Which process sends the SIGQUIT is still unproven. The fix below does not depend on knowing
it.

Two more facts make it worse:

- The Docker VM (12 GB) also runs 7 other projects' containers (ravno120 ×4, shipvitals ×2,
  ai_finance). Other sessions' Rust CI containers have been OOM-killing processes in the
  same VM.
- **The hot SQLite stores are on the same USB drive** (`raw_data/procurement/eop_dossier.sqlite`
  ~1.7 GB, `raw_data/tr/state.sqlite`, `raw_data/zdoi/pitay.sqlite`). They do random reads
  over USB while Postgres writes to the same device.

### Fixes, in order

**A1. Healthcheck: stop opening a backend every 3 s (5 min, do today).** In
`docker-compose.yml`, set `interval: 30s`, `timeout: 15s`, `retries: 5`,
`start_period: 120s`. No consumer depends on a 3 s cadence:
`scripts/pipeline/cli/nightly.ts` waits on its own with `docker exec … pg_isready`. If the
crashes stop, the healthcheck mechanism is confirmed. Recreate the container with
`docker compose up -d`; the pgdata volume persists.

**A2. Stop Spotlight and Time Machine from touching `Docker.raw`.** Spotlight is not yet
measured as a cause, but indexing a 94 GB file that is rewritten all night costs real I/O
time. Run `mdutil -i off /Volumes/Storage`, or add `/Volumes/Storage/Docker` to Spotlight
Privacy, and exclude it from Time Machine.

**A3. Get pgdata off USB. This is the real fix.** ⚠️ **Not possible: the internal disk has no room (decided 2026-12-08), so pgdata stays on USB.** A3 is replaced by Postgres settings that cut write I/O (see §4). The options below are kept for the record. Best first:

1. **Run Postgres 16 natively** (`brew install postgresql@16`) with its data directory on
   the internal disk (39 GB). That removes the VM, the shared 12 GB memory cap, the
   other projects' containers and the healthcheck. Port 5433 and the `command:` settings
   carry over unchanged. Cost: the internal disk has **11 GB free**, so this needs about
   30 GB freed first. `docker system df` shows ~14 GB reclaimable (build cache 5 GB,
   images 2 GB, volumes 7 GB). The rest has to come from moving other things to the
   external drive: files that are read sequentially and rarely, not pgdata.
2. Keep Docker, but put only the electionsbg volume on internal disk (a bind mount
   `/Users/…/pgdata:/var/lib/postgresql/data`) and leave `Docker.raw` on USB. The same
   39 GB is needed.
3. If neither fits: confirm the enclosure is USB 3.2 Gen 2 / NVMe and not SATA-over-USB 3.0
   (`system_profiler SPUSBDataType`). Then move the three hot SQLite stores back to the
   internal disk (~3 GB) so Postgres has the external device to itself.

**A4. Fewer containers in the VM during the nightly.** `nightly.ts` stops the other
projects' compose stacks (or at least checks that they are idle) before the derive phase.
Or raise the VM memory. The memory notes show OOM kills in this VM coinciding with crashes.

**A5. Fix a loader that stays open across the window.** `load_tender_dossier_pg.ts
--incremental` connects to Postgres, then spends 57 min scanning SQLite. Its connection was
killed by the 04:16 crash and only surfaced at 04:52, after an hour of wasted work. Open
the connection after the scan. B5 also makes the scan go away.

**A6. A regression alarm, so this is caught on day one, not day three.** The orchestrator
already writes per-step durations. When a step takes more than 4x its 30-day median, flag
it in the run report. The 12-05 move would have been caught that night.

## 2. Speed: where the time goes

Step totals since 2026-11-08 (43 ingest runs, 45 publish runs):

| rank | step | median | worst | runs |
| --- | --- | --- | --- | --- |
| 1 | `zdoi:fetch --refresh` | **94 min** | 103 min | 7 of the last 9 nights |
| 2 | `prices:ingest:cloud` (publish) | **27 min** | 65 min | 17 |
| 3 | `prices` (local) | 8 min | 41 min | 17 |
| 4 | ЦАИС dossier crawl + incremental load | 6 min + 26 min | 54 + 57 min | 3 |
| 5 | TR: reconstruct + `db:load:tr:pg` + `:cloud` | 8 + 3.5 + **16 min** | 40 + 33 + 31 min | 14 |
| 6 | `db:load:pg:cloud` (contracts) | 15 min | 27 min | 15 |
| 7 | `council:scrape` | 11 min | 28 min | 10 |
| 8 | `db:load:tenders:pg:cloud` | 11 min | 16 min | 16 |
| 9 | person chain (resolve + 10 repair loaders) | ~15 min local, ~18 min cloud | ~60 min | 10 |
| 10 | `watch` | 7 min | 17 min | 15 |
| 11 | `db:load:rollcall:pg:cloud` + derived | 9 + 4 min | 13 + 4 min | 8 |
| 12 | `bucket:gz` | 2.5 min | 9 min | 39 |

Each is listed below with the change that turns it into a delta. Ordered by minutes saved
per night against effort.

### B1. ЗДОИ (pitay): ~94 → ~8 min, and it defuses a time bomb — DONE 2026-12-08

`--refresh` re-fetches **every** non-final application plus every final one older than
30 days, one at a time with a 400 ms delay. Today that is ~6,100 pages a night: 4,451
`Непроизнесени в срок` (a status that almost never moves again), plus ~1,650 pending.

⚠️ **Time bomb:** 16,984 pages were fetched on 2026-11-24. They all cross the 30-day
staleness line together on **2026-12-24**, giving one ~23,000-page night (~6 h), which is
about the 360-min ingest budget.

Changes (`scripts/zdoi/pitay_store.ts` `refreshIds`, `fetch_pitay.ts`):

- **Re-check on a schedule that follows how often each status moves.** Pending
  (`Прието`, `Очаква регистрация`, `Регистрирано/в процес`): daily while under 30 days
  old, then weekly. `Непроизнесени в срок`: weekly. Final statuses: every 90 days, not 30.
- **Spread the final re-reads evenly:** an id is due when
  `(id mod 90) == dayOfYear mod 90`, so ~1/90 of them come up each day, about 150 pages.
  This replaces the cliff.
- Allow 2 concurrent requests, still with backoff on 429/5xx. The site has never rate-limited
  us.

Shipped (`isRefreshDue` in `scripts/zdoi/pitay_store.ts`): open requests under 45 days
old daily, older open requests weekly, „Непроизнесени в срок" every 30 days, final
requests every 90 days, all spread by `id mod period`. Concurrency stays at 1. Simulated
over 120 nights against a copy of the real store: **mean 472 pages, max 603**, against
~6,100 before, and nothing special on 12-24. Gate: unit tests on the spread and on the 2026-12-24 shape.

### B2. Prices: stop running the whole pipeline twice. Saves ~25–55 min of publish.

`prices:ingest:cloud` is the local ingest pointed at Cloud SQL. It re-parses the ZIP,
re-runs `load_day`, rebuilds the 118k-row catalogue, `product_days` and every payload
**through the proxy**. That is the class of work CLAUDE.md measured as *slower* on the
bigger box, because it streams large result sets.

The day's input is identical and the build is deterministic, so: **build once locally,
ship only the differences.**

- Ship the day's SCD-2 delta rows (the ~1.5% that changed) with `shipTable`-style COPY,
  not the 1.4M raw store rows.
- Catalogue: ship only rows whose hash changed (most days: new products only).
- Payloads: hash each blob, then upsert only changed `(kind, key)` rows. Most chain and
  settlement blobs do not change on a given day.
- Keep `pnpm run prices:payloads:cloud` as the full rebuild path for recovery.

Locally, `prices` itself varies 6–41 min. Time its three phases (load, catalog, payloads)
first; the catalogue should be incremental too (new titles only).

### B3. TR: apply only the new day, not 1,700 days. Saves ~25–45 min.

Every night `daily_refresh.ts`:

1. **reconstructs `state.sqlite` from all ~1,700 daily filings** (4–40 min);
2. `db:load:tr:pg` TRUNCATEs and re-COPYs 1.02M companies + 0.87M officers + 1.37M roles,
   locally (2.5–33 min) **and again on cloud** (median 16 min). TRUNCATE also rejects
   readers with 55P03 for the whole window (see CLAUDE.md);
3. then `graph`, `tr-company-place` and the `company_browse_table` refresh all rebuild
   behind it.

A typical day's filing touches a few thousand UICs.

Changes:

- **Incremental reconstruct.** `state.sqlite` records an `applied_through` date and
  replays only the newer daily files. The replay is already date-ordered event sourcing,
  so appending is the same operation as a full rebuild, restricted to the new days. It
  writes the set of changed UICs to a `tr_changed_uic(run, uic)` table.
- **The CR projection runs for the changed UICs only.** This also removes the "reconstruct
  wipes the CR projection" trap, because a full reconstruct stops being the daily path.
- **PG load by UIC:** stage only the changed UICs. In one transaction per table,
  `DELETE … WHERE uic = ANY(stage)` then `INSERT`. Readers take a RowExclusiveLock, no
  TRUNCATE, so this also closes the 55P03 regression. The same delta ships to cloud.
- Downstream loaders (`graph`, `tr-company-place`, `company_politicians`) get an optional
  `--uics` scope where their SQL allows it. Otherwise they keep running, but on an
  unchanged base they are cheap.
- **Safety net:** a weekly full reconstruct and full load (Sunday), plus a parity check
  that hashes `tr_companies` / `tr_person_roles` after the incremental path and compares
  them with a full rebuild. Bump a `TR_PROJECTION_VERSION` whenever the parser changes,
  which forces a full rebuild (same pattern as `PROJECTION_VERSION` in the dossier loader).

### B4. ЦАИС dossier: query what changed instead of scanning everything. Saves ~30–100 min on dossier nights.

From the 2026-12-08 run:

- the crawl **walked all 65,425 tenders** to find 386 new answers (54 min; 5–6 min before
  the disk move);
- the final store summary (`store: 1,115,557 answers …`) is a full count and took
  **16 min**;
- `--incremental` then scanned the whole 137,696-procedure capture **to work out what
  changed** (57 min) before it would have loaded anything.

Changes (`EopDossierStore`, `ingest_eop_dossier.ts`, `load_tender_dossier_pg.ts`):

- Add an index on `fetched_at`, plus a `dossier_changed(tender_id, fetched_at)` journal
  that the crawler writes. The incremental loader reads the journal since its mark. No
  scan.
- The crawler picks its candidates with SQL (`new ∪ unsettled ∪ due for --refresh-open`)
  instead of iterating every tender and checking the cache for each.
- Drop the full summary count, or keep running counters in a meta table.
- (A5) Connect to Postgres only after the change set is known.

### B5. Contracts and tenders: reload only the months that moved. Saves ~20–30 min of publish.

`db:load:pg` reads every month shard and stage-merges all 410k rows, locally (8 min) and
on cloud (15 min). Then it rebuilds the risk cache and all six scoped matviews.
`db:load:tenders:pg:cloud` does the same for 238k tenders (11 min). A typical night's
ЦАИС self-heal changes a handful of months.

- Keep a ledger of shard content hashes. Stage only rows from months whose shard hash
  changed. ⚠️ The anti-join DELETE must then be **scoped to those months**. The current
  DELETE is deliberately unscoped (CLAUDE.md: it is what evicts rows that
  `reconcile_cross_source` removed). A reconcile can move a row between months, so a run
  whose reconcile pass evicted anything falls back to a full load.
- Refresh only the scoped matviews whose windows overlap the changed months. A
  `y:2019` scope cannot move on a 2026 change.
- Tenders: the same idea, keyed on publication month.
- The weekly full load stays as the safety net. `pg_roundtrip.data.test.ts` already
  checks the result.

### B6. Person chain: skip it when its inputs did not move. Saves ~15–60 min local plus ~18 min cloud when it fires without need.

`db:resolve:persons` plus its 10-step repair chain run whenever any input skill ran. The
resolver deletes and re-COPYs `person` / `person_role`, and every dependent rebuilds
(CLAUDE.md, "a local resolve is never one command").

- **Input fingerprint gate:** before the resolve, hash its input relations
  (`declaration` refs, `official_roster`, `tr_person_roles` / `tr_name_fold_people`,
  candidate tables, curated overrides). Use cheap aggregates (`count` plus
  `md5(string_agg(key ORDER BY key))` on narrow key columns), stored in a
  `resolve_input_mark` row. If nothing changed, skip the resolve **and** the whole repair
  chain. Many nights that trigger it only touched council or vaccine data.
- Longer term (Tier 3, its own plan): stable `person_id`. The ordinal reassignment is
  what forces every dependent to rebuild in full, and it is also what causes the drift
  bugs CLAUDE.md documents.

### B7. Watcher: fetch sources in parallel. 7–17 min → ~2 min.

`scripts/watch/index.ts` fingerprints ~158 sources **one at a time**, each with up to
300 s of timeout. Run them through a pool: 8 at once, at most 1 per host, so politeness
per site is unchanged. Write order stays deterministic (collect results, then write state
in `SOURCES` order).

### B8. Council scrape: stop re-walking old ranges. 11–28 min → ~3 min.

From the 2026-12-08 log:

- **SZR12 (Казанлък) alone took 20 min.**
- DOB28 and HKV34 carry `sinceDate` 2023-12-19 and 2022-01-01, so they re-walk years of
  protocols every night. `sinceDate` only advances when a new resolution is ingested.

Changes:

- Record a separate `checkedThrough` date per município, advanced on every successful
  scrape even when nothing new was found. Parsers filter on it.
- Cache each município's protocol index pages by ETag / Last-Modified where the host
  sends them.
- Run municipalities in parallel. They are 17 different hosts.

### B9. Overlap network work with database work in the orchestrator

Today every handler runs in sequence. ЗДОИ, prices download, council, Eurostat and NZOK are
network-bound. The derive loaders are bound by local Postgres. A two-lane executor (one
network lane and one DB lane, with the existing `egress:bg` and cloud-pin constraints)
overlaps them. **Do this after A3.** On the USB disk, more concurrency means more stalls.

### B10. Small items

- `bucket:gz` (2.5–9 min): check that it only gzips files whose mtime or hash changed since
  the last sync.
- `db:load:rollcall:pg:cloud` (9 min): CLAUDE.md attributes this to ~2,900 single-row round
  trips before the COPY. Batch them into one multi-row statement.
- `db:load:agri-hub-stats:pg` runs on 16 of 43 nights, but its inputs changed on few of
  them. Apply the same input-fingerprint gate as B6.

## 3. Order of work

| tier | items | effort | expected saving per night |
| --- | --- | --- | --- |
| **0 (today)** | A1 healthcheck, A2 Spotlight/Time Machine, A6 regression alarm | < 1 h | stops the crashes (if the healthcheck is confirmed as the trigger) |
| **1 (this week)** | B1 ЗДОИ schedule (**before 2026-12-24**), B7 parallel watch, B8 council `checkedThrough`, A5 | ~1 day | ~100 min |
| **2** | A3 pgdata off USB, B2 prices ship-the-delta, B4 dossier journal | 2–3 days | ~60–150 min, plus all steps back to their pre-12-05 times |
| **3** | B3 incremental TR, B5 month-scoped contracts/tenders, B6 resolve gate | ~1 week | ~60–90 min |
| **4** | B9 two-lane executor, stable `person_id` | separate plans | ‑ |

Every incremental path keeps a **weekly full rebuild and a parity check** against it, and a
`*_PROJECTION_VERSION` constant that forces a full run when the projection logic changes.
The tender-dossier loader already works this way. Without that check, an incremental bug
leaves every row count matching while the data is stale, which is the failure shape
CLAUDE.md warns about throughout.

## 4. Progress (done 2026-12-08)

Everything in §1–§3 except B9 and the stable `person_id` (Tier 4, separate plans) is
committed.

| item | commit | note |
| --- | --- | --- |
| A1, A2, A6, B1 | `6735a8adc8` | healthcheck 30 s/15 s/5/120 s; Spotlight off; regression alarm in the report Verdict (4x median and +2 min; 3 or more steps = "suspect the machine"); ЗДОИ refresh schedule by status and age, spread by `id mod period` |
| A5 | `cc17ab8677` | `load_tender_dossier_pg.ts` closes the pool before its SQLite walk |
| B7 | `6a1f871890` | `scripts/watch/run_pool.ts` (8 at once, one per host key) and `host_gate.ts` (a per-host slot at request level, so composite sources are covered); `curlText` is async |
| B8 | `a3b8226c77` | municipalities run through `runPool` (`COUNCIL_CONCURRENCY`, default 4); the four Wayback munis share one key; the `index.json` merge is serialized; szrk's brute-force probe skips months outside the watermark window |
| A4 | `66ebe3ebbd` | doctor check `docker-vm` (info only): VM memory against other containers, plus crash-resets in 24 h |
| B10 | `8db56c4d29` | incremental `bucket:gz` (sha ledger, `--synced=`); rollcall dimensions in one `jsonb_to_recordset` statement each; agri-hub-stats input gate on `pipeline_input_mark` (211, applied to Cloud SQL by hand 2026-12-08) |
| B4 | `3933f5fa3a` | dossier meta table: crawl, summary and incremental load stop walking every body |
| A3 | `f217127af2`, `01f62c7c5f` | `synchronous_commit=off`, `wal_compression=on`, `max_wal_size=8GB`, `checkpoint_timeout=30min`; then `stop_grace_period: 2m` (the 10 s default SIGKILLed Postgres mid-checkpoint), healthcheck `start_period: 600s`, and `db:pg:up` = `docker compose up -d --wait`, which nightly's preflight now calls |
| B2 | `30cb75f471` | `price_product_days` built incrementally from `price_product_days_mark`; `load_day` lowers the marks when it rewrites an old day |
| B6 | `714c3d0848` | input-fingerprint gate on `db:resolve:persons` (`resolve_persons_inputs.test.ts` keeps the input list complete) |
| B5 | `89018e6e3d` | month-scoped contracts and tenders loads on a shard-hash ledger; full on Sundays, `--full`, `FORCE_REBUILD`, no ledger or a code change, a row filed outside its date's month, or more than half the months changed |
| B3 | `353dcbb4ab` | incremental TR reconstruct (`state.sqlite` meta + `uic_gen`) and UIC-scoped `db:load:tr:pg`; Sundays rebuild in full and compare hashes |
| B3/B5 fix | `014c13c858`, `244a532417` | `recordIngestBatch` takes `scopeKeys`. The real-DB run showed a scoped TR load with 0 changed companies spending 745 s probing all 1,032,990 companies against `ingest_first_seen`; then the scoped corpus count moved from the SQLite state (8m54s cold on USB) to Postgres (1 s) |
| docs | `57684cf450` | CLAUDE.md „Nightly incremental paths"; update-prices / update-connections / update-persons skills |

**Deviations from §1 to §3:**
- B8: the `checkedThrough` floor was **dropped** (it could skip protocols Wayback archives
  late) and there is no ETag caching (the hosts do not send ETags consistently).
- A4: it warns instead of stopping the other stacks.
- A3: the original A3 (move pgdata off USB) became WAL tuning plus a clean-shutdown grace;
  the exit-code-2 backend crashes still happen (one hit this run, 2026-12-08 19:35Z).
- B2: only `price_product_days` is incremental, and each database builds it itself rather
  than receiving shipped deltas: the serial ids differ per database. Catalogue and payload
  delta-shipping stay open; the payload cost is the proxy streaming large result sets.
- B6: it skips the resolve only, not the repair chain after it.
- B5: the scoped matviews are refreshed whole, not per overlapping window. Evictions are
  covered because evicting a row rewrites its month's shard.
- B5: a scoped tenders load with 0 changed months still costs ~440 s locally, all in the
  derived steps after the commit (API/КЗК/AI/award-criteria applies, `cpv_catalog`, browser
  indexes, ANALYZE, the КЗК summary matview, the normalcy cache). They also read `contracts`,
  so skipping them needs its own input gate. Open.
- B3: `uic_gen` replaced the planned `tr_changed_uic` table; downstream loaders take no
  `--uics` (they re-derive from Postgres). The Sunday parity check compares `state.sqlite`
  against a full reconstruct (content hashes), not the Postgres `tr_*` tables.
- B4: an `eop_dossier_meta` table replaced the planned `fetched_at` index plus change
  journal; the crawl, summary and incremental load read it instead of the bodies.

**Real-database check, local, 2026-12-08:**

Measured on `electionsbg-pg` (Docker VM 11.6 GiB shared with seven other containers,
pgdata on the USB drive). Wall-clock, so contention with the review and test runs is in it.

| step | full | incremental, nothing changed |
| --- | --- | --- |
| `tr:daily-refresh` reconstruct | parity matched (1,032,990 companies, 1,380,847 person rows) | ‑ |
| `db:load:tr:pg` | 1,404 s | 1,246 s → 1,127 s after `014c13c858`. The 745 s phase fell only to 328 s, because it also timed the SQLite corpus count (8m54s cold); `244a532417` moves that count to Postgres. Not re-measured yet |
| `db:load:pg` (contracts) | 4,203 s / 4,027 s | scoped path correct (0 months, 14,018 post-merge rows restaged); both runs then lost Postgres in the local-only normalcy build (one OOM kill, one exit code 2) |
| `db:load:tenders:pg` | 735 s | 440 s, 0 rows staged |
| `db:resolve:persons` | 2,332 s | **267 s, skipped** |
| `db:load:agri-hub-stats:pg` | ‑ | **1 s, skipped** |
| declarations phase 1 + `--resolve`, 9-step repair chain | all passed | ‑ |

Data gates afterwards: `pg_roundtrip`, `tr_owner_share`, `tr_sole_trader`,
`cr_seat_projection`, `person_resolve`, `person_role_bridge`, `graph`, `input_mark`,
`ingest_changelog_scope`, `price_product_days_incremental` and `reload_visibility_map`
pass. The last needed `VACUUM contractor_search, awarder_search` first: the crashed
contracts load died before its final vacuum.

**Open:** a scoped load that changed nothing still runs every derived rebuild after its
commit. That is ~440 s on tenders and the bulk of the scoped TR time (`company_person_roles`,
`declaration_stake_company`, the NGO steps, the scoped precomputes). Skipping those needs an
input gate per step, since several read other corpora too.

B9 and stable `person_id` remain separate plans (Tier 4).
