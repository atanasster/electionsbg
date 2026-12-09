# Nightly pipeline: what v1 left open — v2

Status: PLANNED 2026-12-09. Follows `nightly-speed-v1.md` (done 2026-12-08). Every figure
below was measured on the local `electionsbg-pg` on 2026-12-08: Docker VM 11.6 GiB shared
with seven other containers, pgdata on the USB drive. Logs from that run:
`realdb_tr_load4.log`, `realdb_tenders2.log`, `realdb_contracts3.log`.

## 0. The open items

| # | item | cost today | source |
| --- | --- | --- | --- |
| 1 | A scoped load that changed nothing still runs every derived rebuild | TR ~790 s, tenders ~440 s, contracts a full post-merge tail (not measured; Postgres died first) | v1 §4 "Open" |
| 2 | A contracts load with 0 changed months still re-stages and re-merges ~14k rows | the merge, `rebuild_consortium()`, and everything after that sees `contracts` as moved | v1 real-DB table |
| 3 | The local `procurement_normalcy_cache` build (064b) kills Postgres: one OOM kill and one exit code 2 in two attempts | a lost contracts load, and the cloud publish is blocked too, because cloud receives these rows from local (`shipTable`) | `realdb_contracts3.log`, `docker logs` |
| 4 | The person repair chain runs even when `db:resolve:persons` skipped | ~15–60 min local plus ~18 min cloud on a night when only council or vaccine data moved | v1 §4, B6 deviation |
| 5 | Scoped TR timing not re-measured after `244a532417` | unknown; expected ~330 s → ~5 s on the changelog phase | v1 real-DB table |
| 6 | Backend crashes (exit code 2) still happen | several more during the 2026-12-08 verification run (one in the resolve, two in the normalcy build, one in the test run), on top of 14 on 12-07/12-08 | v1 A3 deviation |
| 7 | Prices: catalogue and payload deltas are still shipped whole | `prices:payloads:cloud` 677 s, proxy-bound | v1 B2 deviation |
| 8 | The final test gate is not green, for reasons outside this work | 7 non-DB files, plus data-drift and timeout files | v1 final gate |

Out of scope here, as in v1: **B9** (two-lane executor) and a **stable `person_id`**. Each
needs its own plan, and B9 should wait on #6.

## 1. One mechanism for #1, #2 and #4: a per-step input gate

v1 built the pieces: `pipeline_input_mark` (211), `inputFingerprint` /
`contentFingerprint` / `schemaFileSha` / `sourceClosureSha` (`scripts/db/lib/input_mark.ts`),
and two gates that work (`agri-hub-stats` skipped in 1 s, the resolver in 267 s). What is
missing is a way to gate one **step inside** a loader, not the whole loader.

### 1.1 `gatedStep()` in `input_mark.ts`

```ts
await gatedStep(c, {
  name: "tr:company_person_roles",          // mark key: derive:<name>
  inputs: ["tr_person_roles", "tr_companies", "tr_owner_share"], // relations it reads
  content: [],                               // inputs hashed by rows instead (see 1.3)
  schema: ["022_company_officers.sql"],      // files whose text defines the step
}, async () => {
  await exec("REFRESH MATERIALIZED VIEW company_person_roles");
});
```

It computes the step's mark (input fingerprints, schema shas and the loader's own
`sourceClosureSha`), compares it with the stored `derive:<name>` row, and runs the step only
when the mark differs, the output relation is absent or unpopulated (`matviewsPopulated`),
or `forceRebuild()` / `--full` / Sunday says so. It writes the new mark **after** the step
succeeds, so a step that dies is re-run next time. It logs `skip <name> (inputs unchanged)`
or `run <name> (<which input moved>)`, so the report shows why.

It must not take a long lock or hold a transaction: it reads catalog rows and
`pg_stat_all_tables`.

### 1.2 Gates compose down a chain with no extra work

A skipped step leaves its output's relfilenode and counters unchanged, so the next step,
which lists that output as an input, also skips. A step that runs moves its output (a
`REFRESH` changes the relfilenode; a `CONCURRENTLY` refresh changes the counters), so every
step after it runs. No step needs to know what runs before it.

### 1.3 Where the cheap fingerprint is wrong

`inputFingerprint` moves on any write, including one that rewrote identical rows. Three
inputs are rewritten every night with the same content and would keep every gate open:

- `contracts`: `rebuild_consortium()` updates members and carriers on every load (item #2
  removes this on 0-change nights).
- `person` / `person_role`: only when the resolver actually runs; otherwise stable.
- `company_politicians`: `load_tr_pg.ts` TRUNCATEs and re-COPYs 1,036 rows every run.

For these, use `contentFingerprint` (row count plus a 64-bit row-hash sum) and exclude
`person_id` where the consumer does not read it, as the resolver gate already does. The
cost is a scan of the table, not yet measured for any of the three.
Measure that before choosing it over #2.

Crash recovery resets `pg_stat_all_tables`. A crash therefore opens every gate once, and
the next night runs everything. That is the safe direction; say so in the log line.

### 1.4 Keeping the declared inputs honest

A step whose `inputs` list misses a table it reads skips when that table changes, and
serves the previous vintage at a 200. That is the one failure this design must not allow.
Two gates:

- **A data test** (`derive_gate_inputs.data.test.ts`, the
  `procurement_payloads.data.test.ts` pattern). For each gated step, read the SQL that
  defines it: the matview definition from `pg_matviews`, and for functions
  `pg_get_functiondef` followed one level into the functions it calls. Extract the relations
  in `FROM` / `JOIN`. Fail when a relation is missing from `inputs`. Include a mutation
  check: drop one declared input and assert the test fails.
- **The Sunday full run** stays, and it compares the gated outputs against what it rebuilds:
  `md5` over each output, ordered by key, written to the run report. A mismatch means a gate
  skipped a step it should have run.

## 2. The steps to gate

Each row is one `gatedStep`. The inputs listed come from reading the loaders; §1.4's test
is what confirms them.

### 2.1 `db:load:tr:pg` (~790 s on a 0-change night)

| phase | s | inputs besides `tr_*` |
| --- | --- | --- |
| analyze | 31 | none (skip when no `tr_*` table moved) |
| apply 006/007/008 | 20 | none: schema only, gate on `schemaFileSha` |
| `owner_name_counts` | 22 | none |
| `company_person_roles` | 158 | none |
| `officer_name_counts` | 31 | none |
| company_politicians mp + official arms | 31 | `person`, `person_role` (content), mp roster |
| 040/041 K-Index + risk grade, risk grade scoped | 60 | `contracts` (content), `company_politicians` (content) |
| scoped precomputes | 114 | already takes a changed-input list; feed it the gate's answer instead of always passing both names |
| ngo board links + ngo_signals | 66 | `official_roster`, `ngo_funding` |
| ngo foreign link + risk indexes cache | 116 | `ngo_funding`, `contracts` (content) |
| `declaration_stake_company` | 140 | `declaration`, `declaration_stake` |

`company_politicians` itself should not be re-COPYed when its computed rows equal the
stored ones. Compare `contentFingerprint` of the new rows (stage them into an UNLOGGED table
first) with the live table, and skip the TRUNCATE when they match. That keeps everything
downstream of it closed.

Expected: ~790 s → under 60 s on a night when TR, contracts and the person layer did not
move.

### 2.2 `db:load:tenders:pg` (~440 s with 0 rows staged)

| step | inputs |
| --- | --- |
| apply API / КЗК / AI / award-criteria files | schema only |
| `rebuild_cpv_catalog()` + its zero-guard | `tenders`, `cpv_desc` |
| browser indexes (`execEach`) | schema only, and only when an index is missing |
| `ANALYZE tenders` | `tenders` |
| `kzk_appeals_summary_cache` | `tenders`, `kzk_appeals` |
| tender normalcy (067 / 067b) | `tenders` |
| `resolve_contract_unp()`, `cais_id` re-derive, `enrich_contract_lot_names()` | `tenders`, `contracts` (content). Keep both loaders calling these, since "whichever runs second fills them" still holds |
| `vacuumAfterReload` | runs only when `tenders` or the normalcy cache was rewritten |

### 2.3 `db:load:pg` contracts (#2, then the post-merge tail)

**#2 first: a true no-op mode.** When `planShardLoad` returns 0 changed months and the code
mark matches, skip the stage, the merge and `rebuild_consortium()`, because the table
already holds the post-rebuild state of the previous load. The 14,018 rows restaged today
exist only so the post-merge steps see them in shard state; with no merge there is nothing
to restore. Prove it before relying on it: a data test that runs a 0-change load and asserts
`contentFingerprint(contracts)` is unchanged and `pg_roundtrip` still passes.

Then gate the tail (`ANALYZE`, `awarder_totals`, `sector_contractor_stats`,
`procurement_risk_indexes_cache`, the risk cache, `procurement_by_settlement_cache`,
`refreshScopedPrecomputes`, `company_browse_table`, `dual_corpus_rankings_cache`, normalcy,
the K-Index and grade rankings, `budget_admin_procurement`) with inputs read from each
matview's definition. Most read only `contracts`, `tenders`, `awarder_seats`,
`company_politicians`, `tr_companies`, `fund_projects`; §1.4 settles the exact lists.

### 2.4 The person repair chain (#4)

The resolver already gates itself. Give each chain step a `gatedStep` around its whole
script (the `derive(…)` entries in `scripts/pipeline/registry/handlers/parliament_people.ts`),
keyed on its inputs:

- `db:load:declarations:pg --resolve`: `declaration` (content, `person_id` excluded),
  `person`, `person_role`. ⚠️ Phase 1 TRUNCATEs `declaration`, which moves it, so phase 2
  always runs after phase 1. That is the correct behaviour: phase 1 NULLs every `person_id`.
- `company-politicians`, `person-elections`, `official-candidate-links`, `council`,
  `persons-browse`, `person-search`, `graph`, `agri-hub-stats`, `tr-company-place`: each
  keyed on `person` / `person_role` plus its own corpus.

On a night where only council data moved, the chain then shrinks to `council` and whatever
reads `council_vote`.

Cloud: the gates key on the target database's own marks, so the `:cloud` chain gets the same
saving with no extra work. ⚠️ Cloud counters reset on Cloud SQL maintenance restarts, which
opens every gate once.

## 3. #3: the normalcy build that kills Postgres

The build runs only locally and the cloud receives its rows, so a crash here blocks both
sides. Steps, in order:

1. **Measure before changing anything.** Run the 064b build alone with
   `docker stats electionsbg-pg` sampled every second, `log_temp_files = 0`, and
   `EXPLAIN (ANALYZE, BUFFERS)` of the SELECT. Record peak RSS, temp spill, and which node
   holds the memory. The candidates are the ten `percentile_cont` ordered-set aggregates and
   the two `rank()` windows over `cohort_members`, which spill but keep sort state per group,
   and `hash_mem_multiplier = 2` on the hash aggregates.
2. **Chunk it.** Build per CPV-prefix length (or per target-year range) in separate
   transactions into a stage table, then swap in one short transaction. Peak memory becomes
   one chunk's. The `TRUNCATE` + `INSERT` in one implicit transaction today is also what
   leaves the cache empty to readers for the whole build.
3. **Gate it** on `contracts` (content) through `gatedStep`. On most nights it then does not
   run at all.
4. Keep `SET LOCAL temp_file_limit = -1`; the spill is expected. If step 1 shows parallel
   workers in the plan, add `SET LOCAL max_parallel_workers_per_gather = 0`.

Done when two consecutive full contracts loads finish locally with no crash and
`procurement_normalcy_cache` matches the unchunked build (`md5` over the payloads ordered
by key).

## 4. #5: re-measure the scoped TR load

Two runs of `pnpm run db:load:tr:pg`. The first is full, because `244a532417` changed the
loader's code mark. The second is scoped. Record the phase lines in v1 §4's table. Expected:
the `copy tr_companies (+ changelog)` phase goes from 328 s to a few seconds. Do this before
§2.1, so the table shows each change's saving on its own.

## 5. #6: the backend crashes

v1 tuned WAL and the shutdown grace, and the crashes continue. What is left, in order:

1. **A4 for real:** `nightly.ts` stops the other projects' compose stacks (ravno120 ×4,
   shipvitals ×2, ai_finance) for the derive phase and restarts them afterwards, after
   checking they are idle. Today it only warns. The OOM kill on 2026-12-08 happened with
   all seven running.
2. **Raise the Docker VM memory** if the Mac has room: 11.6 GiB shared, with
   `shared_buffers` 1 GB and the normalcy build's peak from §3 step 1 as the floor.
3. **Pgdata off USB** (v1 A3) stays the real fix and is blocked on disk space. Reconsider
   after `docker system df` cleanup. Do not start B9 before one of these lands: more
   concurrency on the USB disk means more stalls.

Done when a week of nightly runs shows no `exited with exit code 2` in
`logs/pg-crash-watch/events.log`.

## 6. #7: prices delta shipping

The serial ids differ per database, so shipping rows is not possible. Each database builds
from its own corpus. What can shrink is `prices:payloads:cloud`, which streams millions of
rows through the proxy in `loadGridsFromPg`:

- Rebuild only the payload blobs whose inputs changed (the chains and places that reported
  a new day), keyed by a per-blob mark built the same way as `price_product_days_mark`.
- Move the grid aggregation server-side, so the proxy carries the blob rather than the rows.
  The 2026-08-22 note in CLAUDE.md measured the proxy as the bottleneck, not the database.

Measure the first change alone before doing the second.

## 7. #8: getting the test gate green

These are not regressions from v1, but a red gate hides real ones.

- **Non-DB, deterministic (7 files):** `privacyContent` and `retrieverRecall` read
  fixtures removed on 2026-11-30 with the in-browser model; delete the tests or point them at
  the cloud chat's fixtures. `kfn/fetch` needs `adm-zip` added as a dev dependency.
  `methodology_index` indexes deleted plans. `current_question_coverage` (corporateDebt) and
  `audit_question_coverage` (49 vs 48 source groups) need the counts or the questions
  updated. `ogAndSitemapCoverage` needs `pnpm run sitemap`.
- **Data drift:** `culture_match` (MEASURED 1,559 → 1,641) needs re-deriving after checking
  why the corpus moved; `culture_hub_figures` needs `db:gen-culture-hub-stats`;
  `families.data` needs `pnpm run sitemap`; the Sofia buffer budget in
  `place_mp_companies` needs an EXPLAIN against the documented likely causes.
- **Timeouts:** `search.data.test.ts` calls `recent_updates(3650, 100000000)` several times,
  15 s each warm, over 22.9M `ingest_first_seen` rows. Cap the decade window's limit, as
  the 1-day call already does. The rest passed alone; run `test:data` at
  `--maxWorkers=4` in the final gate rather than the default.

## 8. Order of work

| tier | items | effort | saving per quiet night |
| --- | --- | --- | --- |
| 0 | #5 re-measure TR; §3 step 1 measure normalcy | 1–2 h of machine time | ‑ (baselines) |
| 1 | §1 `gatedStep` + the inputs data test; §2.1 TR; §2.2 tenders | 2–3 days | ~20 min local, plus the cloud equivalent |
| 2 | §2.3 contracts no-op mode + tail; §3 normalcy chunk + gate | 2 days | ~60 min local; unblocks the cloud publish |
| 3 | §2.4 person chain | 1 day | ~15–60 min local, ~18 min cloud |
| 4 | §5 crashes (stop other stacks, VM memory); §7 test gate | 1 day | fewer lost runs |
| 5 | §6 prices payloads | 1–2 days | up to ~10 min cloud |

Every gated path keeps the Sunday full run, and §1.4's output hash comparison makes that run
a check rather than only a rebuild.
