# ЦАИС tender-dossier backfill — v1

**Status: 2026-11-30 — Phase 1 RUNNING through the proxy (terminal tab „dossier
backfill", log `raw_data/procurement/eop_dossier_backfill.log`); Phase 0.2 measured and
0.3 built (`--refresh-open`, `eop_refresh.ts`); Phase 0.1 pilot loaded and gated.**

The dossier crawlers were repointed at ЦАИС's REST API in `2cf6d8b2e5` (the WCF
`NX1Service.svc` surface now 401s every method). This plan fills what the store is
missing. It does NOT re-crawl what we already have, and it does not revisit the blob tier
(retired by the original dossier plan, `git show d9207beb9f^:docs/plans/tender-dossier-ingest-v1.md`).

## 1. What is actually missing — measured 2026-11-30

**The outage cost no data.** The store (`raw_data/procurement/eop_dossier.sqlite`) was
last written **2026-08-19** and holds **0 `denied` rows**: the crawl simply has not run
since the surface changed. So this is a coverage gap, not a repair.

Tier A (JSON dossier), by publication year, against local `tenders` (ЦАИС era only —
`ocid LIKE 'ocds-e82gsb-%'`, which is the crawler's own work-set predicate):

| year | tenders | in store | coverage |
| ---- | ------: | -------: | -------: |
| 2020 |   8,288 |    8,279 |   99.9% |
| 2021 |  19,300 |   19,288 |   99.9% |
| 2022 |  21,897 |   21,802 |   99.6% |
| 2023 |  23,234 |      299 |    1.3% |
| 2024 |  22,764 |      300 |    1.3% |
| 2025 |  24,017 |      300 |    1.2% |
| 2026 |  18,254 |      200 |    1.1% |
| **all** | **137,754** | **50,468** | **36.6%** |

**87,286 tenders are missing, and they are the recent ones** — the opposite of what a
reader assumes. The August run was stratified and finished 2020–2022 only; 2023+ holds
the ~300/year probe samples. 5,549 of the missing tenders were published after the last
crawl. Cloud SQL holds the same 50,283 procedures as local (`tender_dossier`).

Why it matters beyond coverage: the original plan measured eForms BT-code coverage at
**15–36% for 2020–2023 and 95–100% for 2024→**. The corpus we hold is almost entirely the
TEXT era, so the structured-notice half of `load_tender_dossier_pg.ts` has run on ~900
tenders. The backfill is its first real exercise.

Also left over in the store: **1,186 `transport` failures** from the August run (668
announcement docs, 518 across the five tender kinds). A re-run retries them —
`EopDossierStore.has()` checks answers only.

Tier B (specification text): **142 documents**, all from the 2026-08-04 probe. Effectively
unbuilt.

## 2. Cost, measured

| | rate | 87k tenders |
| --- | --- | --- |
| direct, BG residential (2026-08-19, concurrency 6) | ~4,850 tenders/h average over 10 active hours, 9,298 peak | **~18 h** |
| via the Mac-mini proxy from abroad (2026-11-30, the real run's first 14 min) | ~3,700 tenders/h | **~24 h** |

⚠️ A 40-tender probe measured ~430/h and predicted 8.5 days; that was wrong. A probe
this small is dominated by its fan-out tail (announcement documents, buyer profiles),
which the full run amortises. The real run's first 875 tenders took 14 minutes. Measure
on the run, not the probe. Transport resets run at ~3% through the proxy and are retried
by the next pass; `denied` is 0.

Tier B is ~57 GB of transfer for ~68% of tenders at full corpus (original plan §5). It
downloads files, so through the proxy it runs at the home line's UPLOAD speed. **Do not
run tier B through the proxy.**

Disk, all comfortable: store 1.84 GB → ~5 GB (Mac: 26 GiB free); local PG dossier family
3.3 GB → ~9 GB (Docker VM: 42 GB free); Cloud SQL 27 GB of 43 GB, auto-resize on, +~6 GB.

## 3. Phases

### Phase 0 — prove the new-era path before spending 18 hours on it (small)

1. **Pilot, 2026 only.** `ingest_eop_dossier.ts --from-year 2026 --limit 500 --apply`
   (newest-first, so this is current tenders), then `db:load:tender-dossier:pg` locally and
   the dossier data gates. Check, by year: notices parsed, BT fields populated,
   `tender_subcontracting` declarations found, documents indexed. **A parser that silently
   emits nulls on eForms is the failure this phase exists to catch** — the August corpus
   cannot show it.

   **✅ DONE.** REST-era parse quality matches the WCF era (2026 notices: eForms 97.4% vs
   99.1%, ~42 BT codes per notice vs 43, award 38.6% vs 40.2%). It found one real defect,
   older than the outage: `tender_notice.form_type` was NULL on **every** row, because the
   loader accepted only a string and ЦАИС sends `PublicationFormType` as an enum NUMBER. It
   is now decoded through `scripts/procurement/eop_enums.ts` (82 forms, read from the app
   bundle; an unknown code is stored as `code:<n>`, never NULL). Measured after a local
   reload: 219,634 notices, **0 NULL, 0 unknown codes**. The four dossier gates pass (60
   tests).
2. **Mutation measurement — ✅ DONE.** 192 stored tenders re-fetched ~3.5 months after
   their August fetch, parsed bodies compared kind by kind with dates normalised and token
   fields (`Version`, `Guid`, `Id`, `ModifiedDate`) ignored:

   | age at fetch | any real change | award trail changed |
   | --- | --- | --- |
   | 0–6 months | 25/25 | 23/25 |
   | 6–12 | 10/25 | 7/25 |
   | 18–24 | 11/27 | 8/27 |
   | 24–36 | 5/25 | 4/25 |
   | 36+ | 7/90 | 3/90 |

   The original plan's "immutable past `offer_phase_end`" is **wrong**: what changes is
   the award trail (announcements 0→N, contracts and annexes appearing), which lands for
   many months after the offer phase. The discriminator is AGE AT FETCH. 2020–2022 (fetched
   at 36+ months) is ~3% award-trail drift — not worth a 50k re-crawl through the proxy;
   optional from a direct exit.
3. **`--refresh-open` — ✅ BUILT** (`scripts/procurement/eop_refresh.ts`, tested). A stored
   tender is re-fetched whole when it was under 24 months old at its last fetch, that fetch
   is ≥90 days old (the measured interval), and it is not Canceled/Archived.
   `ExplicitTenderStatus` decoded from the app bundle: 0 None, 1 Paused, 2 Resumed,
   3 Canceled, 4 Activated, 5 Archived, 6 Unarchived — 0 is 79% of the corpus and covers
   live and finished procedures alike, so status alone cannot drive the rule. Selects 800
   stored tenders today (the 2024–2026 samples). Self-retiring: a tender fetched at 24+
   months stops qualifying. Steady state ~15k re-fetches/month at today's volume.

### Phase 1 — tier A gap: 87k tenders

```bash
pnpm exec tsx scripts/procurement/ingest_eop_dossier.ts --from-year 2023 --apply
```

Newest-first and resumable — an interrupted run loses nothing and the next one skips
every cached subject. Watch the first minutes for `denied`: any at all means a method left
the anonymous surface, so stop. Re-run once at the end to retry `transport` failures, and
report the residual from `eop_dossier_failed`.

### Phase 2 — refresh stale rows

```bash
pnpm run bg -- pnpm exec tsx scripts/procurement/ingest_eop_dossier.ts --from-year 2023 --apply --refresh-open
```

The 800 qualifying samples plus a retry of every Phase 1 transport failure.

### Phase 3 — tier B, a separate decision

At 137k tenders, ~94k specifications. Runs only on a direct BG exit. It is additive (search
text) and nothing breaks without it, so it can follow at leisure — but `tender_search_text`
already advertises document search, and `/api/db/tender-search-coverage` will report the
specification share honestly whichever way this goes.

### Phase 4 — publish

```bash
pnpm run db:load:tender-dossier:pg            # local; rebuilds tender_search_text
pnpm run db:load:subcontractors:pg            # projection over tender_notice — mandatory after every dossier load
pnpm run test:data                            # dossier + subcontracting gates
pnpm run db:load:tender-dossier:pg:cloud      # sliced, 5,000 tenderIds per commit (~28 slices)
pnpm run db:load:subcontractors:pg:cloud
```

The cloud load is sliced because one transaction exceeds Cloud SQL's `temp_file_limit`;
an interrupted run is repaired by re-running (CLAUDE.md, „tender_dossier"). Its duration at
137k is unmeasured — off-peak. Afterwards check `/api/db/tender-search-coverage` and a
`?q=` search for a 2025 specification term.

### Phase 5 — never let it drift again — ✅ BUILT 2026-11-30

- **The `eop_dossier` pipeline handler** (`scripts/pipeline/registry/handlers/procurement_funds.ts`),
  queued by `eop_procurement`, after `update-procurement`: crawl `--from-year <year−2>
  --apply --refresh-open` → `db:load:tender-dossier:pg --incremental` →
  `db:load:subcontractors:pg` → the four dossier gates; publishes
  `db:load:tender-dossier:pg:cloud --incremental` + `db:load:subcontractors:pg:cloud`.
  Its own handler because it needs `egress:bg`, and an unmet need blocks the handler it
  sits on — it must never block the contracts corpus.
- **`--incremental` on the loader.** Each database records `tender_dossier_load_mark`
  (capture high-water mark + `PROJECTION_VERSION`); an incremental load projects only the
  tenders written since, and falls back to a full load with no mark or an older version.
  Without it the daily publish would re-project the whole capture on Cloud SQL.
- **Crawler hardening for unattended runs**: a per-store lock file (a scheduled run that
  lands during an operator backfill exits 0 with „another dossier crawl holds the store"),
  `busy_timeout` on the store, and a non-zero exit on any `denied` or when every call
  failed (the wrong exit country).
  ⚠️ The Phase 1 process started BEFORE the lock existed, so it does not hold one: do not
  run `pipeline:ingest` with `eop_dossier` queued until Phase 1 finishes.
- **The route canary** — watch source `tender_document_route`: two known document ids
  through naiasno.bg, three tries each (Cloudflare returns a plain-text 502 on a cold
  function now and then — 2 of 6 calls on 2026-11-30, both followed by a clean 302); it
  THROWS when a document never signs, so the health ledger escalates it.

## 4. Decision: where Phase 1 runs

| option | wall clock | cost |
| --- | --- | --- |
| **A. Start now on the laptop via the proxy — CHOSEN, running** | ~24 h at the measured rate | laptop must stay awake (`caffeinate -i`), lid open, online |
| B. Run it ON the Mac mini (`ssh brook@mac`) | ~18 h | needs a checkout + node there, an `--ids-file` flag so the work set needs no Postgres, and an rsync of the ~5 GB store back |
| C. Wait until back on a BG exit | ~18 h, later | nothing until then |

**Recommended: A**, because the store is resumable and newest-first — every hour through
the proxy lands the most valuable (newest, eForms) tenders, and nothing is wasted when the
run moves to a direct exit. Phase 0 runs first either way and is cheap through the proxy.
B only pays if the trip is long and the gap needs closing before it ends.
