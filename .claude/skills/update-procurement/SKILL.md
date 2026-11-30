---
name: update-procurement
description: Ingest new public-procurement (АОП) data from data.egov.bg into data/procurement/. Use when the daily watch report flags "data.egov.bg АОП", "АОП debarred-suppliers register", or "ЦАИС ЕОП open data" (the storage.eop.bg flat-договори gap-fill) as changed, when it flags `cprs_register` (ЦПРС — the KSB builder register, Step 5b — the crawl MUST carry `--refresh` or it re-parses the cached previous crawl), when the user asks to refresh procurement data, backfill prior periods, or investigate flagged contracts (huge amounts, canary mismatch). Also use after a fresh clone if data/procurement/ is empty.
allowed-tools:
  - Read
  - Bash
  - Edit
  - Write
---

# Update Procurement skill

<!-- pipeline-pointer:start (generated from the registry; edit scripts/pipeline/registry) -->
> **Pipeline:** handler [`update-procurement`](../../../docs/pipeline-handlers.md#update-procurement) is still **delegated** — `pipeline:ingest` lists it under *Needs agent*; why is a comment on its entry in `scripts/pipeline/registry/handlers/`. Follow this runbook to run it.
>
> **Pipeline:** handler [`eop_dossier`](../../../docs/pipeline-handlers.md#eop_dossier) runs this unattended — `pnpm run pipeline:ingest --only eop_dossier`. The registry holds its commands, gates and publish set; this runbook covers what a script cannot do (operator steps, judgement calls, troubleshooting). When a step fails, start from the repair packet the run writes, not from the procedure below.
>
> **Pipeline:** handler [`mon_ri_register`](../../../docs/pipeline-handlers.md#mon_ri_register) is still **delegated** — `pipeline:ingest` lists it under *Needs agent*; why is a comment on its entry in `scripts/pipeline/registry/handlers/`. Follow this runbook to run it.
<!-- pipeline-pointer:end -->

Pulls АОП (Агенция за обществени поръчки) fortnightly OCDS-standard bundles from `data.egov.bg`, normalizes each release into flat `Contract` rows, and writes canonical JSON to `data/procurement/`. Optionally uploads to the GCS bucket.

## When to run

| Trigger | Action |
|---|---|
| Daily watcher reports `data.egov.bg АОП: N new fortnight bundle(s) on top` | Incremental ingest (`pnpm run procurement:ingest`) |
| Daily watcher reports `data.egov.bg АОП: N new annual contracts dataset(s)` | Legacy discovery (`pnpm run procurement:ingest-legacy --discover`) — picks up a newly-published year; see "Pre-OCDS backfill" |
| Daily watcher reports `АОП debarred-suppliers register: N entries` changed | Re-scrape the debarred list (`pnpm exec tsx scripts/procurement/debarred.ts`) — see Step 5 below |
| Daily watcher reports `ЦПРС — регистър на строителя (register.ksb.bg)` changed (`cprs_register`) | Re-crawl the builder register (`pnpm run cprs:ingest --apply --refresh` — **with `--refresh`**, or the cached crawl is re-parsed) — see Step 5b below |
| Daily watcher reports `ЦАИС ЕОП open data: N new publication day(s)` | Incremental EOP gap-fill (Step 1b) **and** tender-stage ingest (Step 1f) — both read the same storage.eop.bg buckets |
| User asks to "refresh procurement" / "ingest new contracts" | Same — incremental |
| `data/procurement/` empty (fresh clone) | Cold-start ingest of every visible bundle (~24 fortnights ≈ 1 year) |
| Canary mismatch warning surfaced | Investigate `scripts/procurement/normalize.ts` BEFORE re-running |
| Flagged >1B amount needs review | Inspect the row in the relevant `contracts/<YYYY>/<YYYY-MM>.json` — value may be a real megacontract or a source-side decimal-point error |

## Step 1 — Incremental ingest

```bash
pnpm run procurement:ingest-legacy --discover   # new annual-CSV years (a no-op unless АОП posts a year we've never ingested)
pnpm run procurement:ingest                        # new OCDS daily resources + rebuild rollups
```

Run both, discovery first. `procurement:ingest` walks EVERY page of the АОП org's dataset listing on data.egov.bg, reads every resource of every OCDS dataset (walking each dataset's `?rpage=N` resource pager), downloads any resource not yet stamped `ingestedAt` in `data/procurement/bundles.json`, normalizes its OCDS releases into `Contract` rows, and writes/merges month-shards. Then rebuilds per-EIK rollups under `contractors/` and `awarders/`.

⚠️ **АОП changed the OCDS dataset shape after 2026-06-03, and the old walker skipped it silently for four months.** Until then: one dataset per FORTNIGHT, one resource, labelled „…през периода от DD-MM-YYYY до DD-MM-YYYY…". Since 2026-06-04: one dataset per MONTH („…през месец MM.YYYY г.…") holding one resource per DAY („…ЕОП на DD.MM.YYYY г.…" — some June days write DD-MM-YYYY). So:

- **The registry key is `resourceUuid`, not `datasetUuid`.** A monthly dataset GAINS resources as days publish, so a dataset already in `bundles.json` is re-read on every run. Rows still carry `bundleUuid = datasetUuid` (it is the „source" link on the contract page), which is why "is this day on disk?" cannot be answered from the shards — the `ingestedAt` stamp is the ledger. Unstamped pre-ledger fortnight entries fall back to the shard scan.
- **An OCDS label the walker cannot date FAILS the run** (`UnrecognisedOcdsLabelError`, naming each dataset + resource). It used to count it as "non-OCDS" and carry on. Teach `parseResourceLabel` (`scripts/procurement/fetch_dataset_index.ts`) the new shape and add the page to `tests/fixtures/procurement/egov/`; never skip.
- **The walk no longer stops at the first page with nothing new** — an old dataset can still gain resources. Known FORTNIGHT datasets are reused without re-fetching their pages, so the full walk is ~6 listing pages plus the monthly datasets' pagers.
- **Weekend days often emit 0 rows** (1–2 non-contract releases). They are stamped like any other; that is correct.
- **The watcher (`egov_procurement`) fingerprints the newest OCDS dataset's newest resource as well as the page-1 UUID set**, because a monthly dataset gaining a day does not move the UUID set.

`procurement:ingest-legacy --discover` exists because the OCDS ingester only consumes fortnight bundles — a newly-published *annual* CSV (e.g. when АОП posts the 2024 contracts dump) is skipped as "non-OCDS" and would otherwise sit uningested. Discovery walks the same listing, finds any `Договори и изменения на договори - YYYY` dataset whose year isn't in `LEGACY_DATASETS`, confirms its resource is a real `contracts*.csv` (not the out-of-scope `excl*` / `annexes*` dumps), and ingests it. On a normal day it finds nothing and exits in seconds; the `procurement:ingest` that follows rebuilds rollups + cross-reference over whatever it added.

Expected output on a normal day (a few new daily resources published):

```
→ walking АОП dataset listing
  page 1: 128 resource(s) collected
  …
  page 6: 128 resource(s) collected
  128 OCDS resource(s) listed
→ ingesting 2 bundle(s)
→ canary on bundle 1b347ef4-4384-4e6c-95cd-d9f850d2c545
  canary OK (sha256=… 1795 rows)
  • 2026-10-01…2026-10-01 (<monthly datasetUuid> / <daily resourceUuid>)
    228 release(s), emitted 190 row(s) (c=150 a=0 m=40, dropped 3)
→ wrote 0 new + 1 modified month-shard(s); evicted 140 EOP twin(s) superseded by the arriving OCDS rows
→ rebuilding contractor/awarder rollups
  4823 contractor file(s), 1102 awarder file(s)
✓ index.json + bundles.json updated
```

**The per-settlement shards no longer exist.** `data/procurement/by_settlement/` and its writer were retired: /procurement/by-settlement, the settlement detail pages and the My-Area alert feed all read the same rollup from **Postgres** now (`procurement_by_settlement()` in migration 030, precomputed per `?pscope` window by migration 119). The ingest still resolves each awarder's `geo` block via `scripts/procurement/resolve_ekatte.ts` — that is what the SQL groups by — so nothing about the METHODOLOGY changed: central ministries and national state companies are still not pinned to settlements, they are aggregated into the national rollup. See [[project_procurement_geo]] and the curated tier overrides in `scripts/procurement/awarder_tier.ts`.

After an ingest, publish the per-scope precomputes with `pnpm run db:load:procurement-scopes:pg` (local; `db:refresh` runs it) and `pnpm run db:load:procurement-scopes:pg:cloud` (prod) — otherwise the pages keep serving the previous corpus. This one loader refreshes ALL the per-scope precomputes — the by-settlement views (119), the `/procurement/contractors` leaderboard + KPIs (`contractor_rank` / `contractor_scope_kpis`, 122), the per-settlement page payloads (`procurement_settlement_payloads`, 123) and the six `/procurement` dashboard payloads (`procurement_payloads`, 124: overview / flow / rankings / concentration / sectors / benchmarks). So a contracts ingest that skips the `:cloud` step leaves the "Топ изпълнители" table, the settlement pages AND the whole `/procurement` dashboard stale on prod while local is current. The authoritative list is `SCOPED_MATVIEWS` in `scripts/db/lib/scopedMatviews.ts` — check there rather than trusting this sentence, which has gone stale twice.

**Notice type on the rollup rows:** since 2026 the slim `topContracts` rows in the contractor / awarder / by_settlement rollups carry the OCDS `tag` (`award` = announced/обявена, `contract` = awarded/възложена, `contractAmendment` = annex/анекс), and value-bearing `award` rows are no longer discarded. This lets the place dashboards and the My-Area alert feed (`scripts/myarea/build_alerts.ts`) label each contract announced / awarded / annex. No new ingest — a normal `procurement:ingest` rebuild populates it; publish via `db:refresh` (local) + the `db:load:*:cloud` loaders (prod), per the Deployment note in Step 1e.

**One-shot enrichment after this commit:** existing awarder rollups built before this code change have no `geo` block (the normalizer wasn't capturing locality/postalCode). Run `pnpm exec tsx scripts/procurement/enrich_awarders_geo.ts` once to backfill from the cached fortnight bundles in `raw_data/procurement/`. From the next `procurement:ingest` onward the rollup builder applies geo automatically.

**Curating the awarder_tier "other" bucket:** the enrichment writes `data/procurement/awarder_tier_unclassified.json` with every awarder whose name didn't match a tier heuristic. Skim it for entities that should be classified (e.g. new ministry sub-units), add an `OVERRIDES` entry in `scripts/procurement/awarder_tier.ts`, and re-run the enrichment (cheap — re-reads the same cached bundles).

If the canary line is missing it's because the canary bundle's `datasetUuid` matched the only-new-bundles filter and the run intentionally re-ran the canary as part of normal ingest. Either is fine.

## Step 1b — ЦАИС ЕОП gap-fill (storage.eop.bg)

АОП's OCDS "обявления" export (the data.egov.bg feed Step 1 ingests) is a strict **subset** of what ЦАИС ЕОП itself publishes. ЦАИС ЕОП's own daily open-data buckets (`storage.eop.bg/open-data-<YYYY-MM-DD>/`) carry a flat **`договори`** file that lists ~900 small contracting authorities — overwhelmingly schools & kindergartens — whose signed contracts never appear in the OCDS обявления export. The `eop_procurement` watcher source tracks that feed.

Run the **self-heal** cadence, then rebuild (the rebuild is single-sourced in Step 1's `procurement:ingest`, which re-reads every month-shard including the new EOP rows):

```bash
pnpm exec tsx scripts/procurement/ingest_eop.ts --self-heal --apply   # covered-buyer gap-heal, last ~75 days
pnpm run procurement:ingest                                       # rebuild rollups/derived/by-settlement/index
```

**Why `--self-heal` (shipped 2026-07-26; replaces the old two-step).** `--self-heal` implies `--cross-source-dedup` over a **~75-day** window (wide enough to span АОП's OCDS-export lag behind the live ЦАИС feed; 90-day guard cap, no `--backfill`), keeping **all** buyers and content-deduping against the corpus. It is double-count-**safe** because `ingest.ts::writeMonthShards` evicts each `eop-` row once its authoritative OCDS twin lands (see the OCDS-lag section below). This single command subsumes both halves of the previous runbook:
- the plain absent-buyer gap-fill (`--apply` with no dedup), and
- the scoped infra-buyer recovery (`--cross-source-dedup --only-buyers "000695089,175203478,130823243,106513772,000695388,000696327"` — АПИ, Булгартрансгаз, НКЖИ, АЕЦ Козлодуй, Мин. транспорт, Столична община). Those authorities are covered by OCDS yet ЦАИС carries large consortium road/rail contracts the OCDS export omits; the old plain guard dropped them every fortnight. `--self-heal` now recovers them — and every *other* covered buyer (hospitals under ПЛС/ДСП, ministries) that had the identical gap — without a whitelist. (These infra records are historical — 2020/21, e.g. `00044-2020-0085` Русе–Бяла €785.8M, recovered once via the `--backfill` one-off in Step 1f and already correct on disk; the rolling ~75-day nightly window doesn't reprocess them.)

`--only-buyers` still exists for a targeted re-run but is no longer part of the nightly path. **Multi-buyer attribution** (changed with the whitelist drop, then mitigated): a multi-EIK `buyerRegistryNumber` like `00044-2020-0085`'s `"175076479999; 000695089"` (АДФИ + АПИ) has no whitelist under `--self-heal`, so `resolvePrimaryBuyer`'s `recoverToPrimary` branch attributes it to the first **real** buyer — skipping co-listed financial-control organs via `CONTROL_ORGAN_EIKS` (АДФИ 175076479999) so it lands on **АПИ**, matching the retired `--only-buyers` attribution rather than the control organ that happens to be listed first. This recovers ~653 rows / €1.16bn the plain feed dropped. Extend `CONTROL_ORGAN_EIKS` (in `normalize_eop.ts`) as new co-listed oversight bodies surface.

`ingest_eop --self-heal` fetches the flat `договори` feed and, for each buyer, adds only the contracts not already in the corpus on a content key. New rows get well-formed `Contract` rows (synthetic `eop-<УНП>` ids, namespaced away from OCDS) in the same month-shards, so the existing rollup machinery picks them up with no special handling. The flat feed carries no buyer address, so these awarders won't resolve to an EKATTE (absent from the by-settlement map, present everywhere else) — see Step 1c geo-enrichment.

Caveat — years with **no** OCDS at all (2024/2025): the `--include-existing-buyers` one-off (below) is still the tool there. For every year OCDS covers, `--self-heal` is the base cadence and the eviction guard keeps it from double-counting.

**OCDS-lag covered-buyer gap + the eviction guard (2026-07-26).** АОП publishes the data.egov.bg OCDS export on a multi-week lag behind the live ЦАИС ЕОП feed (which is what `sigma.midt.bg` reads). While a fortnight sits published in the flat feed but not yet in OCDS, the incremental gap-fill drops every *covered* buyer's new contracts (deferring to the OCDS that hasn't arrived) — so recent contracts of hospitals, ministries etc. go missing and we lag SIGMA by weeks. Symptom: `SELECT max(date) FROM contracts WHERE contractor_eik=<supplier>` trails SIGMA; the missing УНП is in the cached flat feed (`gzcat raw_data/procurement/eop/<day>.json.gz | grep <unp>`) but absent from our corpus.

The nightly `--self-heal` run (above) covers this automatically for any lag up to ~75 days. Only if the OCDS lag ever **exceeds** the self-heal window (the missing `date` predates `today − 75d`) widen it explicitly:

```bash
pnpm exec tsx scripts/procurement/ingest_eop.ts --apply --cross-source-dedup --backfill \
  --from <ocds-periodEnd+1> --to <newest-flat-day>   # only when the gap is older than 75 days
pnpm run procurement:ingest                            # rebuild; then db:load:pg, then db:load:pg:cloud to publish
```

It is double-count-**safe** because `ingest.ts::writeMonthShards` runs `evictSupersededEopTwins` (`content_key.ts`): when АОП's OCDS export finally publishes that fortnight, the arriving OCDS row **evicts** the `eop-` twin it stood in for (content match, OCDS authoritative — the two feeds namespace `key`s disjointly, so the key merge alone would keep both). Validated on the real 2026-05-21…06-03 fortnight: 1827/1832 flat rows twin an OCDS row. **Shipped (2026-07-26):** the nightly cadence is now `--self-heal` (implemented in `eop_window.ts` / `ingest_eop.ts`), so the covered-buyer gap self-heals without a manual recovery and the old `--only-buyers` infra step is retired from the nightly path.

## Step 1c — Awarder geo-enrichment (place-view coverage)

The flat ЦАИС ЕОП feed carries no buyer address, so the gap-fill schools (and legacy-only buyers) have no `geo` → they're dropped from `by_settlement` and the my-area place tiles. Two map-builders harvest geo from the same storage.eop.bg buckets, then `scripts/procurement/awarder_geo_map.ts` combines all tiers into an EKATTE override map; `buildRollups` applies it **fill-missing** (an address-derived geo always wins). Run after new buyers land, then rebuild:

```bash
pnpm exec tsx scripts/procurement/build_ocds_party_geo.ts      # Tier E: OCDS обявления party addresses → settlement (storage.eop.bg, 2026+)
pnpm exec tsx scripts/procurement/build_tender_oblast_map.ts   # Tier D: поръчки executionPlaceNuts → buyer oblast (--backfill for full history)
pnpm exec tsx scripts/procurement/awarder_geo_map.ts           # combines tiers → data/procurement/awarder_geo_overrides.json
pnpm run procurement:ingest                                # rebuild applies the overrides to by_settlement
pnpm run db:load:awarder-seats:pg                          # PUBLISH — the rebuild alone reaches no database
pnpm run proc:verify-seats                                 # confirm it landed
```

⚠ **The map is not the site, and nothing red says so.** Rebuilding
`awarder_geo_overrides.json` changes nothing a reader sees until `buildRollups` bakes it into the
awarder rollups AND `db:load:awarder-seats:pg[:cloud]` publishes those — the contracts loader
carries no `ekatte` at all, so reaching for `db:load:pg` here reloads the entire contracts corpus
on a table that cannot hold a placement (426 s on Cloud SQL, measured 2026-08-22 on
`db-perf-optimized-N-2`; the seats loader is 55 s on the same box). A map rebuilt and never published is invisible: the artifact's own gate passes, every tier
says `ok`, row counts reconcile, and the site keeps the previous placements at a 200. Measured
2026-08-24 — prod kept ЕИК `106633686` in Дърманци for hours after the map said Мездра.

`pnpm run proc:verify-seats` (and `:cloud`) answers it for whichever database you point it at:
read-only, one SELECT, safe on the serving database. Exit 1 on drift **and** on "cannot conclude"
— it refuses to report a clean bill of health for a map that failed to load, since both arms of the
comparison come back empty for one. The local half is also a
gate — `scripts/db/tests/awarder_seats_freshness.data.test.ts`, which rides `test:data` — but
**nothing automatic ever checks prod**, which is why the `:cloud` run belongs in the publish path
below. The comparator and its vacuity guard live in
`scripts/procurement/awarder_geo_merge.ts`.

Tiers, in resolution order (most authoritative first). `awarder_geo_map.ts` reads them all and the first that resolves wins:
- **Tier R — МОН institution register crosswalk** (`derived/mon_ri_eik_crosswalk.json`, built by the SEPARATE headed-Playwright crawl `scripts/procurement/mon_ri_crawl.ts` — see below). Exact ЕИК→EKATTE from each institution's own registry card; **the top lever for schools/kindergartens — resolves ~1,285 buyers**, incl. the ambiguous shared-name schools (Паисий Хилендарски, Св. св. Кирил и Методий) no other tier can pin. Optional; skipped if the crosswalk file is absent.
- **Tier F — TR registered seat** (`raw_data/tr/state.sqlite`, `companies.seat`). Exact ЕИК → registered settlement; recovers читалища/companies (NOT schools — those are БУЛСТАТ budget entities, not in ТР). Optional; skipped if the sqlite is absent.
- **Tier S — our schools register** (`data/schools/index.json`, eik→address from `match_eik.ts`). Exact but secondary-schools-only and name-matched (fuzzier than Tier R, which corrects it). ~5% of its EIKs were wrong; Tier R above supersedes it.
- **Tier E — OCDS party addresses** (`build_ocds_party_geo.ts` → `derived/ocds_party_geo_map.json`). `parties[].address.locality`+NUTS by EIK. 2026+ only.
- **Tier B — МОН open-data register name-match** (resource `cac4d569-…` via egov `getResourceData`). The register **dropped its ЕИК column** (now only НЕИСПУО + place), so Tier B can no longer key by EIK — it now matches the awarder NAME by legal-form-stripped name-core → settlement, accepted only on a globally-unique name or a Tier-D oblast pin. Degrades to zero entries when data.egov.bg blocks the host's egress IP — see the merge note below.
- **Tier D — tenders oblast** (`build_tender_oblast_map.ts` → `derived/buyer_oblast_map.json`). Modal oblast per buyer; not a settlement — **disambiguates** Tier B and the Tier-A name parse (`name+oblast`).
- **Tier A — name-embedded settlement** (a "гр.X"/"с.X" token or a bare "- City" tail in the awarder name → resolver, any case; unique-match or Tier-D-confirmed). Fully local.

Full stack resolves ~2,109 of the 2,753 no-geo buyers → `by_settlement` local-tier pinned to ~3,074, only 644 dropped. The storage.eop.bg crawls cache to `raw_data/procurement/eop_ocds/` + `eop_tenders/`.

**Every one of those tiers is optional, and the builder MERGES rather than rebuilds — do not "fix" that.** A tier whose input is unreachable contributes zero entries, and until 2026-08-10 the run simply wrote whatever it had: measured that day, data.egov.bg 403'd this host, Tier B went `mon 35 + monOblast 58 → 0`, and the map shrank **2,164 → 2,071** at exit 0 with every other tier byte-identical. Those 93 awarders left `by_settlement` and the place / My-Area tiles, and only a diff of the committed file caught it. Four things now hold:

- **`awarder_geo_map.ts` merges into the committed map** (`awarder_geo_merge.ts`). A prior entry survives when the tier that produced it could not run this time, and is dropped only when that tier ran and no longer resolves the awarder. ЕИК↔EKATTE is stable — an institution does not move — so a carried-over entry is still correct.
- **`tiers` in the output says which happened**, per tier: `status: ok | unavailable`, the `reason`, and `lastFreshAt` — the date that tier's entries were last freshly resolved. That is how you tell "tier ran and found nothing" from "tier was down", and how you see a block that has persisted for weeks.
- **A shrink >5% refuses to write** (exit 1), with `--allow-shrink` for a real contraction and `--dry-run` to preview the merge. The tolerance is deliberately tighter than the 25% ratios elsewhere in the repo: the incident was 4.3%, which a 25% guard cannot see. It measures GROSS loss of prior entries (`retired + vanished + unresolved + malformed`), never net map size — the candidate pool grows every ingest, so a net guard lets growth mask loss.
- **The `mon` counts can be inherited**, so read `carriedOver` beside `sources`. `run` (candidates / resolved / unresolved) is a separate block because it describes THIS run and disagrees with `sources` exactly when a tier is down.

**An EMPTY derived input counts as unavailable, not as "ran, found nothing" — and that is the door the first version left open.** `build_tender_oblast_map.ts` and `build_ocds_party_geo.ts` both write `awarders: {}` unconditionally when their gz cache yields nothing, and neither has a completeness guard, so a valid-but-empty file cannot be told from a failed rebuild. Reading it as a successful run is the one verdict that lets the merge drop that tier's entries: measured, emptying `buyer_oblast_map.json` dropped 16 unrecoverable entries at 0.7% — under the shrink guard, at exit 0. `readTierJson` now refuses an absent, unparseable, shape-drifted **or empty** payload for all four JSON tiers (R/S/D/E).

The block is intermittent and environment-dependent — a BG residential IP is the documented workaround (see [[reference_egov_api_endpoints]]) — so the safe move on a blocked run is to let the merge carry the tier and re-run later, not to commit a shrunk map. Two gates: `scripts/procurement/awarder_geo_merge.test.ts` covers the merge rule, the tier-availability relation and the shrink verdict; `awarder_geo_overrides.test.ts` covers the committed artifact's own invariants (count/sources reconcile, no unrecognised tier, every tier declared, an unavailable tier carries a reason).

**Refreshing Tier R (the RI crosswalk).** `mon_ri_crawl.ts` is NOT part of the normal ingest — it drives a **headed Playwright** browser (ri.mon.bg is an Angular SPA behind Cloudflare; the JSON API 403s a plain fetch, so we clear CF once with the `cik_fetch.ts` stealth pattern and call `ri-api.mon.bg` via `page.evaluate`). Reachable from any egress (no BG requirement). ЕИК↔EKATTE is stable, so it only needs re-running when schools open/close — the `mon_ri_register` watch source flags this, and process-watch-report re-runs the crawl + `awarder_geo_map.ts` + `procurement:ingest`. See [[reference_mon_ri_register]].

## Step 1d — Derived risk + feed indices (automatic)

`procurement:ingest` (Step 1) already emits these — no separate command. They power the risk index, the explorable pages, and the AI tool. Listed here so you know what changed and when to force a rebuild:

| File | Builder | Feeds |
|---|---|---|
| `derived/cpv_competition.json` | `cpv_competition.ts` | Per-2-digit-CPV single-bid baseline; gates the single-bidder risk flag (a division ≥80% single-bid is "structural" → flag suppressed) |
| `derived/pep_connected.json` + `derived/pep-by-eik/` (reverse, contractor→officials) + `derived/pep-by-slug/` (forward, official→contractors) | `pep_connected.ts` | Officials (non-MP: mayors / councillors / ministers / governors / agency heads) → contractor links, read from the gated person layer (`company_politicians` at `kind='official'`), where a shared name is REFUSED rather than graded. `pep-by-eik` surfaces on `/company/:eik` + adds the `pepConnected` risk component; `pep-by-slug` powers the procurement section on `/officials/:slug` + the official rows in the `/procurement/people` scanner. Each entry carries `byYear` + `topAwarders` (from the contractor rollup) so the official profile renders the same per-company history card as the MP procurement page |
| `derived/risk_feed.json` | `risk_feed.ts` | Slim top-50 concentration + top-50 MP-tied for `/procurement/flags` + the `procurementRedFlags` AI tool (so neither loads the ~1 MB `awarder_concentration.json`) |
| `derived/person_procurement_index.json` | `risk_feed.ts` | Slim per-person roster (MPs from `mp_connected.json` + officials from `pep_connected.json`, each row tagged `kind`) for the `/procurement/people` scanner |

Two dependencies to remember:
- **Single-bidder reads `release.bids.statistics[]`** (the OCDS field that's actually populated — `tender.numberOfTenderers` is ~0%). New fortnights pick it up automatically. To back-fill bid counts onto **already-ingested** rows after the parser changed, run the manual re-normalize (skips the diff-cap; cache-only, no network; never in CI per [[feedback_one_off_backfills]]):
  ```bash
  pnpm run procurement:ingest --renormalize   # re-process every cached bundle + full rebuild
  ```
- **`pep_connected` reads `company_politicians` at `kind='official'`** — the gated person layer, not a file. **[2026-08-21]** it read `data/officials/derived/company_links.json` (produced by `/update-officials`, HIGH-filtered here); that file and its builder are deleted. ⚠️ **The staleness trigger moved with it: it is now `db:load:tr:pg`** (which needs a resolved person layer) — a different skill and a different cadence, so a `cacbg`/officials refresh on its own no longer changes the input. It still only rebuilds when `procurement:ingest` runs, so re-run that afterwards. Three things about the swap are worth knowing:
  - **The `tier` vocabulary WIDENED.** The retired file had exactly `executive` / `municipal`. The person layer carries four sources under this arm — measured 2026-08-21: `official_exec` 415, `official_muni` 116, `public_sector` 46, `mep` 2 — and the last two pass through as THEMSELVES rather than being filed under a government tier they are not in.
  - **Otherwise the payload reproduces its committed vintage exactly** on the pair set (579 pairs / 561 officials), with `roleDiff 0` and `relDiff 0`; only `tier` differs, on 48 rows, for the reason above.
  - **An UNREACHABLE database is a soft skip, a PRESENT-but-empty one throws.** Five procurement CLIs call `buildPepConnected` AFTER the corpus is written, so no Postgres (fresh clone, or `company_politicians` never created) yields an empty payload rather than aborting the ingest at the very end. A table that exists and yields no official rows is a BROKEN load, and rewriting `pep_connected.json` empty there would read as "no official is linked to anything" at exit 0.

## Step 1e — Sector / procedure / EU enrichment + breakdowns + contracts browser

The legacy CSV (2011–23) and the АОП OCDS export don't carry CPV / procedure / EU
fields uniformly — only the ЦАИС ЕОП flat feed does. Three offline, **map-safe**
passes (they write only per-contract fields + their own derived files; they never
touch rollups / `by_settlement` / the awarder geo) bring the corpus to SIGMA-level
field coverage. Run after Steps 1–1c (they read the on-disk shards):

```bash
pnpm exec tsx scripts/procurement/eop_field_map.ts --apply   # CPV/procedure/bids/euFunded onto contracts — content-join on (buyer,supplier,date) with a consortium value-date fallback. 2020–26 CPV 34%→98%
pnpm exec tsx scripts/procurement/by_id_shards.ts            # prefix-sharded per-contract detail store (contracts/by-id/shard/) — the PG load source for /procurement/contract/:key
```

⚠️ **`contract_index.ts` is NOT in that block, and putting it there is a silent data defect.**
It used to be listed second here, which is wrong: the compact row it emits carries `amountEur`
at position 3, and `rebuild_from_cache.ts` — the pass that re-derives everything else after the
current-value fold — does **not** regenerate `derived/contract_index/` (it imports
`writeByIdShards`, and nothing else). So building the index before the fold bakes the SIGNING
value into the faceted `/procurement/contracts` browser AND into what `db:load:pg` reads, while
`index.json` and the by-id shards carry the current value. Nothing fails; the two just disagree.
Run it AFTER `rebuild_from_cache.ts` — see the ordered chain below.

**Current (post-annex) value — the headline basis.** `amountEur` is the CURRENT contract value ("текуща стойност"), matching SIGMA's default list value. It is derived from the ЦАИС ЕОП `анекси` feed and must be (re)applied AFTER every base normalization (`procurement:ingest` and any re-ingest reset `amountEur` back to `toEur(amount)` = the signing value):

```bash
pnpm exec tsx scripts/procurement/ingest_anexi.ts                    # fetch+cache annex feed (~30d incremental by default; --backfill --from 2020-01-01 once for full history; no --apply flag)
pnpm exec tsx scripts/procurement/anexi_current_value.ts --apply     # FLIP amountEur → current value in place; original signing value kept in signingAmountEur
pnpm exec tsx scripts/procurement/backfill_unp.ts --apply            # УНП onto the shards — the OCDS export carries none at parse time
pnpm exec tsx scripts/procurement/reconcile_cross_source.ts --apply  # cross-source dedup; MUST follow backfill_unp (see below)
pnpm exec tsx scripts/procurement/rebuild_from_cache.ts              # rebuild rollups/by-id/index from the FLIPPED shards (this pass is flip-aware; see below)
pnpm exec tsx scripts/procurement/contract_index.ts                  # AFTER the fold — it encodes amountEur and rebuild_from_cache does NOT regenerate it
pnpm exec tsx scripts/procurement/rebuild_derived.ts                 # link-dependent files (mp_connected/pep/flow/top_contractors)
```

- **THE RECONCILE IS NOT OPTIONAL AFTER AN INGEST, and its position is fixed.** The corpus is built
  from four feeds (`aop-legacy-` / `eop-` / `ocds-` / `rop-`), each of which splits a contract's
  value across its OWN view of the supplier set — so when one contract arrives from two feeds the
  rows cannot be summed and the corpus over-states. An ingest re-introduces those mixes; only
  `reconcile_cross_source.ts` removes them. Skipping it is invisible to row counts: it shows up as
  a slowly inflating headline. `db:refresh` already sequences it; this manual path is the one that
  used to miss it.
- It must run **AFTER `backfill_unp.ts`** and it refuses to run otherwise (a УНП-coverage
  preflight). The identity it reconciles on needs the УНП, which does not exist at parse time —
  `normalize.ts` never sets it, because the АОП OCDS export carries none. Run before the backfill
  and the pass is a silent no-op on a corpus it has no keys for.
- It is idempotent and dry-run by default. A second run over its own output finds nothing; the
  permanently-unresolvable groups it prints (7 ambiguous + 5 blocked today) are expected output,
  not failures. The exact refusal rules live beside the shared implementation in
  `scripts/procurement/cross_source.ts`.
- To publish the same to prod: **`pnpm run db:load:annexes:pg:cloud`**, after `db:load:pg:cloud`. Nothing runs it automatically, and the orphan below is exactly as real on Cloud SQL as it is locally.
- Then **`db:load:annexes:pg` must follow the contracts reload**: an eviction orphans the evicted
  row's `procurement_annexes` rows (16 across 9 keys on the last run), and only that loader
  re-resolves them.

- **[2026-08-20] `buildEikLinkageMap()` in `cross_reference.ts` is the ONE constructor of the MP linkage map, and it is now `async` and takes NO arguments.** Every builder that writes `derived/mp_connected.json` calls it. Its source is the gated MP↔company link set (`scripts/lib/mp_linkage.ts`, scope `contractors` — this join's population IS contractors, so the served `company_politicians` is the right source and its contract restriction costs nothing here). The guard is therefore no longer a helper a builder can reach past: it is migration 148's `tr_name_fold_people` fold, in SQL, which REFUSES a name the Commerce Registry says belongs to more than one human. `buildNamesakeFilteredLinkageMap`, `buildTrNamesakeCounts` and the `cross_reference.test.ts` that policed them are deleted with `companies-index.json`. The failure they were written for is worth remembering, because it is the shape a wrong source still produces: `rebuild_from_cache.ts` once called the bare helper and published an inflated 134 MPs / €2,964M against the correct 54 / €1,958M.


- ORDER MATTERS. Run the fold LAST (after `eop_field_map` and any `procurement:ingest`), because base normalization recomputes `amountEur = toEur(amount)` and drops the flip. `rebuild_from_cache.ts`'s euro-backfill is now **flip-aware** (it refreshes `signingAmountEur` from the native amount and leaves the current `amountEur` intact when a row is annexed), so the fold → rebuild order preserves the current basis; the reconcile then holds (`index.json.totals.totalEur` == PG `SUM(amount_eur)` to the euro).
- Do NOT use `rebuild_derived` for rollups — it doesn't rebuild them; and do NOT rely on `procurement:ingest` alone for the current basis (it rebuilds rollups from the signed shards before the fold runs).
- The euro-peg canary (`contracts_aggregate.ts`) checks `signingAmountEur ?? amountEur` against the native `amount` (the annexed `amountEur` no longer pegs to `amount`).

> **RETIRED:** `eop_breakdowns.ts` (the per-entity 'Какво купува'/'Как купува' + `derived/sector_totals.json` builder) was removed in commit `7258bd1e` — breakdowns are now served from Postgres (`company_procurement` / `awarder_procurement`), so there is no JSON step. Do NOT re-add it; `derived/breakdowns/` + `derived/sector_totals.json` are gitignored leftovers.

Notes:
- `eop_field_map` is idempotent; `euFunded` is tri-state (known true/false vs unmatched). The EOP flat feed lacks some big legacy consortium contracts (e.g. АПИ roads), so the per-entity EU% is gated by value-coverage in the breakdown tile.
- Each `contract_index/<year>.json` is `{ awarders, contractors, rows }`: awarder/contractor names are dictionary-encoded (eik→name maps) and the compact row carries only the eik — the browser hook (`useContractBrowser.tsx`) rehydrates by reference so ~40k rows share a few thousand name strings (parse + memory win). The compact row is `[date, awarderEik, contractorEik, amountEur, cpvDivision, procedureBucket, euFunded, title, key, bidCount, cpv, euProgram]` — `key` deep-links each row to `/procurement/contract/:key`, `bidCount` (numberOfTenderers) lets the table compute the single-bidder red flag inline (the entity flags — debarred / MP-tied / official-tied / concentration — join by EIK/name from the risk-index files), `cpv` is the full 8-digit code (shown under the sector name; `cpvDivision` stays its 2-digit prefix for the sector facet), and `euProgram` is the operational-programme name shown in the EU-badge tooltip. All four are **appended** (positions 10–13) so a pre-bump shard still rehydrates; readers must treat them as optional. The "All years" facet (`?year=all`) merges every shard client-side (`useAllContractYears`, ~85 MB) for cross-year text search — opt-in, since it loads + risk-scores the whole corpus. `procedureBucket`/category labels resolve in the UI; English OCDS enums (`open`/`limited`/`selective`) are mapped to families in `cpvSectors.ts` (so the flat-feed years don't read as "Друга").
- `contracts/by-id/shard/<3-hex>.json` is a `{ key → Contract }` map (4096 shards, ~70 rows each) covering the **whole** corpus. `writeByIdShards` runs automatically inside `ingest.ts`, `rebuild_derived.ts`, `dedup_legacy_twins.ts`, and `rebuild_from_cache.ts` (alongside `writeByIdContracts`); run it standalone after a manual `contract_index` rebuild. The shard tree is **gitignored** and is now a **local PG-load source only** — `/procurement/contract/:key` (`useContract`) reads Postgres via `/api/db`. It is NOT bucket-synced (see the Deployment note below).
- `derived/contract_index/` is **gitignored** (bulky — 15 shards) and, like the by-id shards, is a **local source that `db:load:pg` reads**; the `/procurement/contracts` browser reads the resulting PG table via `/api/db`. It is NOT bucket-synced.

> **Deployment (READ THIS before syncing):** the entire `data/procurement/` tree is served from **Cloud SQL** (Firebase fn `/api/db/*`), **not GCS**. `bucket:sync` **excludes** all of `procurement/` except `roads.json` + `derived/mp_party.json` + `derived/hub_stats.json` + `derived/sector_stats.json` (the `-x` regex in package.json), and `bucket_gzip.ts` ships **no** procurement dir. The ingest's JSON shards are the **local source** `db:load:*:pg` reads to populate Postgres. So the prod-deploy path for procurement is **`db:load:pg:cloud && db:load:tenders:pg:cloud && db:load:awarder-seats:pg:cloud`** (Cloud SQL proxy on `127.0.0.1:5434`), NOT `bucket:sync:all`. Ignore any older "finish with `bucket:sync:all`" phrasing in this doc.

## Step 1f — Tender-stage ingest (procedures, not signed contracts)

The corpus above is **signed contracts**. The sibling **`поръчки`** file in the same `storage.eop.bg` daily buckets is the tender STAGE — the procedure before any contract: estimated (прогнозна) value, lots, status. `ingest_tenders.ts` writes a **parallel** `data/procurement/tenders/` tree that NEVER touches the contracted-spend rollups (estimated value is a forecast, kept in its own aggregate). Tracked by the **same `eop_procurement` watcher** (it fingerprints all three EOP files — договори + **поръчки** + OCDS), so a `ЦАИС ЕОП open data` change should refresh tenders too. Self-contained: it does **not** rebuild the contracts rollups, so run it independently of Step 1's `procurement:ingest`.

```bash
pnpm exec tsx scripts/procurement/ingest_tenders.ts --apply            # incremental: last ~30 days (then db:load:tenders:pg to publish)
```

Output `data/procurement/tenders/`: `<YYYY>/<YYYY-MM>.json` month-shards + `by-tender/shard/` (per-procedure, keyed sha256(УНП)) + `by-ocid/shard/` (contract→tender lineage, keyed by the ocid's last 2 chars) + `by_year/<year>.json` (the slim search shards the FE `/procurement/tenders` search + the `openTenders` AI tool read) + `index.json`. All bulky shards are **gitignored** (see `.gitignore` — `tenders/{20*,by-tender,by-ocid,by_year}`); only the ~390 KB `index.json` is committed. They are the **local source for `db:load:tenders:pg`** — the `/procurement/tenders` search + `/tenders/:unp` read Postgres via `/api/db`, not GCS (tenders is inside the `procurement/` bucket exclusion). Lineage to a signed contract is free: a contract's `ocid` = `ocds-e82gsb-<parentTenderId>`.

**Full 2020→ history is a one-off, flag-gated operator backfill — never in the watcher/CI** (it crawls ~2,300 daily `поръчки` buckets; raw days cache to `raw_data/procurement/eop_tenders/` so re-runs are offline):

```bash
pnpm exec tsx scripts/procurement/ingest_tenders.ts --from 2020-01-01 --to <today> --backfill --apply --upload
```

## Step 2 — Verify

```bash
node -e "
const idx = require('./data/procurement/index.json');
console.log('years:', idx.years.join(','), '| months:', idx.months.length);
console.log('totals:', idx.totals);
console.log('latest period:', idx.periods[0]);
"
```

You should see:
- `years:` listing every year with contract data on disk.
- `totals.contracts` + `totals.amendments` reflect everything ingested.
- `totals.byCurrency` shows BGN + EUR (Bulgaria's eurozone transition mixes both — do not coerce).

Check the diff:

```bash
git diff --stat data/procurement/
```

Expected: 1-2 month-shards modified or added, plus `index.json` + `bundles.json` + N changed `contractors/*.json` + N changed `awarders/*.json`. The diff-cap aborts the run if >5% of the existing tree touched.

## Step 2b — Refresh the local SQL store

The local Postgres store (docker `electionsbg-pg`) is loaded from the just-written shards, so a fresh ingest leaves it stale — **for BOTH the `contracts` and the `tenders` tables** (this ingest refreshes both trees). Reload both:

```bash
pnpm run db:refresh   # db:pg:up + db:load:pg (contracts) + db:load:tenders:pg + test:data
```

`db:refresh` rebuilds the `contracts` table (~10 s) AND the `tenders` table (~18 s) from the fresh shards, then `test:data` confirms the SQL captured them losslessly (it does NOT compare against the committed manifest/goldens baseline, so it won't false-fail on new data). Postgres is local + gitignored — **no commit or bucket sync needed** (it powers `/db`, the `/api/db` live pages, and the `db:gen-*` generators). Run after every procurement ingest — it's the ONLY thing that keeps `contracts` + `tenders` fresh; if a table's loader isn't in `db:refresh`, that table silently goes stale (the tenders-stale bug, fixed 2026-07-02).

## Step 2c — Regenerate the /procurement hub stat tiles

The `/procurement` HUB reads its stat-tile numbers (money, contracts, contractors, connected, tenders, appeals, NGOs, flags, places — per `?pscope` scope) from **one pre-generated file**, `data/procurement/derived/hub_stats.json`, instead of live DB calls. It's built from Postgres (so it runs AFTER Step 2b's `db:refresh`) and — unlike the rest of the PG-served procurement tree — it is **committed AND bucket-synced** (it's in the `bucket:sync` procurement allowlist alongside `roads.json` / `mp_party.json`), because the hub fetches it as a static file:

```bash
pnpm run db:gen-hub-stats      # ~22 s: reads PG, writes data/procurement/derived/hub_stats.json (one entry per parliament / year / all)
pnpm run db:gen-sector-stats   # ~1 s: writes data/procurement/derived/sector_stats.json — per-sector all-time procurement € for the /governance/sectors + featured-sectors tiles
pnpm run db:gen-roads-hub-stats # ~1 s: writes data/roads/derived/hub_stats.json — the /sector/roads hub; MUST follow gen-sector-stats (its KPI 1 equals sector_stats all.roads)
pnpm run db:gen-water-flood     # ~2 s: writes data/water/flood_maintenance.json — the /water/floods riverbed tile + the /water and /water/floods prerender bodies
pnpm run db:gen-water-hub-stats # ~1 s: writes data/water/derived/hub_stats.json — the /water hub; MUST follow gen-sector-stats AND gen-water-flood
pnpm run db:load:transport-project-map:pg && pnpm run db:load:transport-facility-map:pg
pnpm run db:gen-transport-hub-stats # ~1 s: writes data/transport/derived/hub_stats.json — the /sector/transport hub; MUST follow BOTH map loaders (its coverage figure reads transport_project_map()) and gen-sector-stats (KPI 1 = sector_stats all.transport)
pnpm run db:gen-edu-hub-stats   # ~60 s: writes data/education/derived/hub_stats.json — the /sector/edu hub (contracts, national_competition(), fund_projects, agri_subsidies); sync with bucket:sync:paths education/derived/hub_stats.json; gate edu_hub_figures.data.test.ts
pnpm run db:gen-health-hub-stats  # ~5 s: writes data/health/derived/hub_stats.json — the /sector/health hub (contracts ex-framework ceilings, national_competition(), fund_projects, НЗОК payments + medicines); sync with bucket:sync:paths health/derived/hub_stats.json; gate health_framework_split.data.test.ts
```

The transport blob is the same shape: committed, bucket-served, not under `procurement/`.
Sync it with `pnpm run bucket:sync:paths transport/derived/hub_stats.json`. Its gates are
`transport_hub_figures.data.test.ts` (KPI 1 must equal `sector_stats.json` all.transport;
every field re-derived), `transport_project_map.data.test.ts` and
`transport_facility_map.data.test.ts` — run all three after regenerating:

```bash
pnpm exec vitest run scripts/db/tests/transport_hub_figures.data.test.ts scripts/db/tests/transport_project_map.data.test.ts scripts/db/tests/transport_facility_map.data.test.ts
```

The two water artifacts are the same shape as the roads blob: committed, bucket-served, NOT
under `procurement/`. Sync them with
`pnpm run bucket:sync:paths water/flood_maintenance.json water/derived/hub_stats.json`.
The hub blob's gate is `water_hub_figures.data.test.ts` (KPI 1 must equal `sector_stats.json`
all.water).
⚠️ Until 2026-10-12 nothing regenerated the riverbed file, and it served a three-month-old snapshot 32%
below the corpus. Its gate is
`water_flood_maintenance.data.test.ts`, which fails when the file trails the corpus by
more than 45 days.

The roads blob is NOT under `procurement/` and so is not covered by the publish note below —
sync it with `pnpm run bucket:sync:paths roads/derived/hub_stats.json`. Its gate is
`roads_hub_figures.data.test.ts`.

⚠️ **`db:refresh` REWRITES TWO MORE COMMITTED ARTIFACTS, AND THEY ARE NOT UNDER
`procurement/`.** The chain's last step is `db:gen-culture-hub-stats`
(`data/culture/derived/hub_stats.json`) and step ~63 is `db:gen-declarations-hub-stats`
(`data/governance/declarations_hub_stats.json`). Both are bucket-served static blobs, both
move whenever this skill's `db:refresh` runs — and neither is mentioned by the publish
section below, whose whole point is that `procurement/` is PG-served. That mismatch is how
`culture/derived/hub_stats.json` served **404 for two days** (measured 2026-08-21): the
generator was in the chain, the file was committed, and the skill that owns `data/culture/`
is woken only by nfc/ncf/dki watcher flips, which have nothing to do with its inputs.

Do not maintain that list here — read it from `REFRESH_GENERATORS`
(`scripts/db/refresh_coverage.ts`), which carries each artifact's `bucketPath`, and verify
with:

```bash
pnpm run db:check-generated
```

`sector_stats.json` is the sibling of `hub_stats.json` for the government-sector
tiles (same committed + bucket-synced serving). Commit + `bucket:sync` both files
with the ingest. If it goes stale the hub tiles just show older numbers (no breakage) — but it should refresh on every procurement ingest, so run it here. The two heavy counts (flags = single-supplier concentration cases via `procurement_risk_feed`; places = settlements with procurement via `procurement_by_settlement`) are computed offline here precisely because they're too expensive to query live per hub load.

## Step 3 — Publish to prod (Cloud SQL, not the bucket)

Procurement is served from **Postgres**, so publishing means reloading the Cloud SQL tables from the fresh on-disk shards — NOT an rsync to GCS. Local PG is refreshed by Step 2b's `db:refresh`; for prod, run the Cloud SQL loaders (proxy on `127.0.0.1:5434`, `.pgpass` set):

```bash
pnpm run db:load:pg:cloud            # contracts
pnpm run db:load:tenders:pg:cloud    # tenders
pnpm run db:load:awarder-seats:pg:cloud
pnpm run proc:verify-seats:cloud           # confirms the override map reached prod; exit 1 on drift
pnpm run db:load:tender-dossier:pg:cloud   # ЦАИС ЕОП dossier + tender search — see below
pnpm run db:load:persons-browse:pg:cloud   # /persons money column — see below
pnpm run db:load:graph:pg:cloud            # /connections company money — see below
pnpm run db:load:annexes:pg:cloud          # MANDATORY after the reconcile — see step 2c
pnpm run db:load:employer-links:pg:cloud   # declared employer → buyer; needs declarations PHASE 1 too
pnpm run db:load:grant-links:pg:cloud      # grant → the procurement it paid for (166).
                                          # THREE inputs: contracts, tenders AND
                                          # fund_projects (beneficiary_eik decides each
                                          # link's confidence, so update-funds is a
                                          # trigger too). Reads no declaration. No serving
                                          # reader yet (T1.6c unbuilt) — run it anyway: it
                                          # is corpus-derived, so it would be stale the
                                          # day that ships.
pnpm run db:load:transport-facility-map:pg:cloud   # rides awarder-seats, not contracts
```

`db:load:tender-dossier:pg:cloud` publishes the ЦАИС ЕОП per-procedure dossier (146) and
the `tender_search_text` index behind the tenders document search (147). Three things
about it differ from every other line above:

- **Its input is a gitignored local SQLite capture** — `raw_data/procurement/eop_dossier.sqlite`,
  written by `pnpm exec tsx scripts/procurement/ingest_eop_dossier.ts`. The daily increment
  (new procedures + `--refresh-open`) runs as the separate **`eop_dossier`** pipeline handler
  after this one, and publishes with `db:load:tender-dossier:pg:cloud --incremental` +
  `db:load:subcontractors:pg:cloud`; a FULL crawl (~18–24 h) is still an operator action. It is
  therefore only useful on a machine that has earned that capture; elsewhere it applies
  the DDL and exits 0, which is the intended outcome rather than a failure.
- **The LOCAL half needs naming too, because no chain runs it.** `pnpm run db:load:tender-dossier:pg`
  is a `REFRESH_EXCLUSIONS` member, so `db:refresh` never runs it and a machine that has
  earned the capture still serves an empty `tender_dossier` locally until it is run by
  hand. Run it after every `ingest_eop_dossier.ts` / `ingest_eop_spec_text.ts` pass, before
  the `:cloud` publish above:

  ```bash
  pnpm run db:load:tender-dossier:pg          # local — nothing in db:refresh does this
  ```
- **It is safe to run even when you have no capture, and worth running once anyway**:
  147 carries the `app_readonly` GRANTs for 146's seven tables, which shipped with none.
  Missing grants are invisible locally (the loader connects as the owner) and would
  surface only as `/api/db` 42501 on Cloud SQL against a corpus whose row counts all
  reconcile. As of 2026-08-12 the dossier family has not been deployed at all, so this
  is a first-deploy precaution rather than a repair of something currently broken.
- **The tenders search does NOT depend on it**, by design — `db:load:tenders:pg:cloud`
  applies 147 itself, so `tender_search_text` exists (empty) wherever `tenders` does.
  That matters because the search arm has no degrade path: a missing table would be a
  500 on every `/procurement/tenders` search, not a narrower answer. Empty simply means
  the document arm adds no hits.

The last TWO are not procurement tables and are easy to forget for exactly that reason.
`person_browse_table` (migration 120, the `/persons` browser) computes `public_money_eur`
from the contracts corpus you just replaced. Skip it and the money column on `/persons`
keeps serving the previous corpus while `/procurement/contracts` shows the new one — two
pages disagreeing about the same person, with nothing failing. `update-persons` carries the
same note from the other side.

`db:load:graph:pg:cloud` is the same trap for `/connections`: the graph's company nodes
(via `company_public_money`, 127) carry the broad public money summed from this same
contracts corpus, so a procurement reload that skips it leaves every connection company's
money — and the `/person` "Свързани лица" tile — on the previous vintage. It re-derives
`graph_*` + `graph_payloads` from the tr / persons / procurement layers; run it after
`persons-browse` (whose facets it reads). `update-persons` carries it as its last step.

The **only** procurement files that still belong on GCS are `roads.json` + `derived/mp_party.json` + `derived/hub_stats.json` + `derived/sector_stats.json` (frontend) — a normal `bucket:sync` already ships exactly those (its `-x` regex excludes the rest of `procurement/`). The AI-tool files `debarred.json`, `derived/kzk_appeals_summary.json`, `tenders/index.json` are bundled/PG-served, not fetched from GCS. **Do NOT** `gsutil rsync data/procurement/ → gs://…/procurement/` — that re-pushes the whole PG-served tree the sync deliberately excludes.

## Step 4 — Commit

```bash
git add data/procurement/ tests/fixtures/procurement/
git commit -m "procurement: ingest fortnight YYYY-MM-DD…YYYY-MM-DD"
```

The canary fixture is committed.

## Step 5 — Refresh АОП debarred-suppliers list (optional, gated on watcher)

The "Регистър на стопанските субекти с нарушения" on www2.aop.bg is a tiny upstream — typically 1-5 active entries — that AOП publishes when a КЗК ruling becomes final. The processed JSON is at `data/procurement/debarred.json` and drives the "В черен списък" red-flag chip on contract tables.

Run this step ONLY when the daily watcher reports the `aop_debarred` source as changed, or when explicitly asked to refresh the debarred list:

```bash
pnpm exec tsx scripts/procurement/debarred.ts
```

Expected output on a normal run:

```
→ fetching https://www2.aop.bg/stopanski-subekti/stopanski-subekti-s-narusheniya/
  parsed 2 row(s)
  0 new row(s); 2 total in snapshot (includes 0 historical entries no longer on the live page)
  wrote data/procurement/debarred.json
```

The scraper is merge-on-write: it preserves historical entries even after the upstream page purges them (the срок field expires automatically), so the file accumulates rather than overwrites. Commit alongside the procurement ingest:

```bash
git add data/procurement/debarred.json
git commit -m "procurement: refresh АОП debarred-suppliers list"
```

If the watcher flips and the scraper writes no changes (typical when the page is recompiled but the row set is the same), skip the commit. Use `git diff data/procurement/debarred.json` to verify.

## Step 5b — Refresh the ЦПРС builder register (gated on watcher)

The Централен професионален регистър на строителя (register.ksb.bg, Камарата на строителите) is the eligibility check on every works contract — `cprs_licence` / `cprs_firm` (migration 170) answer „did this contractor hold the class on the award date". The committed artifact is `data/procurement/cprs.json`; the crawl is a 1,620-query cartesian grid (30 области × 54 licence classes, ~42 s).

Run this step ONLY when the daily watcher reports `cprs_register` as changed, or when explicitly asked to refresh the builder register:

```bash
pnpm run cprs:ingest --apply --refresh          # ⚠️ --refresh, or nothing is fetched — see below
pnpm run db:load:cprs:pg
pnpm run db:load:cprs:pg:cloud                     # nothing runs this automatically
pnpm exec vitest run scripts/db/tests/cprs.data.test.ts
```

⚠️ **`--refresh` is the whole step, and the command is easy to get wrong because the wrong one succeeds.** Every cell of the crawl is cached under `raw_data/procurement/cprs/` so a re-run after a mid-crawl timeout can resume, and WITHOUT the flag every cached cell is reused: a bare `--apply` on a watcher flip re-parses the previous crawl in ~6 s, fetches nothing from register.ksb.bg, exits 0 with plausible counts and republishes the old register. Measured 2026-09-08: 106,508 licences / 8,379 firms without the flag (the 2026-08-19 cache) against 107,034 / 8,414 with it. The ingest prints a loud „EVERY ONE OF THE 1,620 CELLS CAME FROM THE CACHE" line and keeps the artifact's `fetchedAt` at the cache's vintage when that happens — read either as the step NOT having run.

Resume survives the flag: under `--refresh` a cell fetched within the last hour is still reused, so after a timeout re-run the SAME command and it continues where it stopped. Do not drop the flag to resume — a re-run without it reuses the not-yet-refreshed cells too and publishes a register that is half this crawl and half the last one, with no count moving. The completeness guard refuses to write when more than 2% of cells failed, and the loader refuses a >5% shrink.

Expected tail of a real refresh:

```
  1,620 cell(s) fetched from register.ksb.bg · 0 served from raw_data/procurement/cprs (cache vintage —)

  312,xxx table rows → 107,034 (eik, class) licences across 8,414 firms
  107,008 dated · 4 with a non-ЕИК id

✓ wrote data/procurement/cprs.json
```

Commit the artifact with the rest of the ingest:

```bash
git add data/procurement/cprs.json
git commit -m "procurement: refresh the ЦПРС builder register"
```

## Backfill

To backfill prior OCDS periods (e.g. on first ingest), pass `--since` for a cutoff:

```bash
# Backfill everything published since the start of 2026 (when OCDS publishing began)
pnpm run procurement:ingest --since 2020-01-01

# The 2026-06-04 → 2026-09-30 monthly backfill (115 daily resources, run 2026-10-03) needed
# no flag: every unstamped resource is ingested. It evicted 10,824 `eop-` gap-fill twins in
# the month shards; `reconcile_cross_source` then caught 7 more whose eop row sat in an
# OLDER shard (contracts signed 2021–2025, first published in a 2026 OCDS release).

# Limit to N most recent bundles in one run (avoids long single runs)
pnpm run procurement:ingest --max-bundles 5
```

Bundles are processed oldest-first (so when one release reaches two resources the later one wins the key merge), and `--max-bundles N` takes the OLDEST N unstamped resources, so partial runs progress through history rather than re-fetching the same window.

### Pre-OCDS backfill (annual CSVs)

АОП only started publishing OCDS-standard fortnight bundles on 2026-01-01. Earlier years are published as annual CSV dumps (with shifting schemas). The `procurement:ingest-legacy` script handles these:

```bash
# Auto-discover + ingest any annual-CSV year not in LEGACY_DATASETS
pnpm run procurement:ingest-legacy --discover

# Ingest all known legacy years (2011-2015 bundled, 2016, 2017, 2019, 2020,
# 2021, 2022 CE+RL, 2023 CE+RL)
pnpm run procurement:ingest-legacy

# Or one year at a time (the РОП variant uses a "-RL" token)
pnpm run procurement:ingest-legacy --year 2023
pnpm run procurement:ingest-legacy --year 2023-RL

# Dry-run (parse + validate but don't write)
pnpm run procurement:ingest-legacy --year 2023 --dry-run
```

The legacy ingester:
- Resolves CSRF-protected download via the data.egov.bg form flow (GET resource page → POST `/resource/download` with `_token` + cookie).
- Caches the raw CSV under `raw_data/procurement/legacy/<year>.csv.gz`.
- Maps columns by name pattern (defensive against schema drift across years).
- Writes Contract rows into the same `data/procurement/contracts/<YYYY>/<YYYY-MM>.json` month-shards used by the OCDS ingest.
- Does NOT rebuild rollups + cross-reference + by-id files itself — run `pnpm run procurement:ingest --since 2020-01-01` afterward to refresh derived state from the expanded corpus.

`--discover` walks the listing and ingests any `Договори и изменения на договори - YYYY` dataset whose year isn't already in `LEGACY_DATASETS`, after confirming via the detail page that its resource is a `contracts*.csv` (the 2018 dataset is titled like an annual dump but actually carries the out-of-scope `excl2018.csv` — discovery rejects it).

**Already-ingested years are skipped via `data/procurement/legacy_ingested.json`.** That manifest is the legacy counterpart of `bundles.json`: every dataset a run actually ingests is recorded there (after the shards land, so a mid-write failure doesn't mark it done), and discovery dedupes against it as well as against `LEGACY_DATASETS`. Before this existed, a discovered-but-unpinned year was re-nominated, re-downloaded and re-merged on **every** run — harmless for the corpus (the month-shard merge keys on `Contract.key`, so nothing double-counted) but it burned a fetch per run and made a routine no-op run report "2 new dataset(s)", which reads as new data. 2024-RL and 2025-RL did this for weeks.

- Pinning a confirmed year into `LEGACY_DATASETS` is still fine but no longer required to stop the re-pull.
- `--year <token>` resolves against the manifest too, so a discovered-but-unpinned year (e.g. `--year 2024-RL`) stays addressable once discovery starts skipping it.
- `--discover --rediscover` ignores the manifest and re-nominates everything — use it when АОП **restates** a dump and you deliberately want it re-pulled.
- `--dry-run` never records, so a dry discovery run doesn't poison the guard.

2018 contracts are not published by АОП (only the out-of-scope file `excl2018.csv` exists). For 2024 and 2025 АОП publishes **only a РОП (RL) annual CSV** — no ЦАИС ЕОП (CE) file and no OCDS bundle (OCDS fortnight bundles start 2026-01-01). Crucially these RL dumps are a **tiny old-register tail, not a full-year corpus**: `contracts2024_RL` ≈ 136 rows / €37.6M, `contracts2025_RL` ≈ 50 rows / €23.4M (mostly sectoral/utility buyers like АЕЦ Козлодуй still filing in РОП). The full ЦАИС-era 2024/2025 corpus is gap-filled from the ЦАИС ЕОП flat feed via the `--include-existing-buyers` one-off (below) — that fill is **vastly more complete**, so:

- **Do NOT drop the `eop-` 2024/2025 shards** to swap in the RL dumps — that would discard the full year for a ~136-row tail. (The earlier "drop the eop- shards first" note assumed the RL file would be a full CE-style corpus; it isn't.)
- The RL dumps are at most an **additive supplement** in their own `2024-RL`/`2025-RL` namespace (the same role the 2022-RL/2023-RL files play next to their CE files). РОП vs ЦАИС ЕОП are near-disjoint by construction, and at €37.6M/€23.4M even full overlap is <0.1% of the corpus — but the eop↔RL overlap is unmeasured, so spot-check before pinning them in. `--discover` finds both (UUIDs `88ea1672…` for 2024-RL, `7990cb41…` for 2025-RL) but is operator-run, never the watcher, so ingesting them stays a deliberate choice.

Download-flow note: data.egov.bg's per-resource `/resource/download` endpoint broke server-side around June 2026 (it 302-redirects to the portal HTML shell with a "Грешка при вземане на метаданни за ресурс" flash for **every** file resource — not a CSRF/session issue we can satisfy from the client). `fetchLegacyCsv` now routes through the dataset-level **bulk-zip** export (`/dataset/{uuid}/resources/download/{fmt}` → zip), which is a separate, still-working endpoint; no action needed unless that one breaks too.

### ЦАИС ЕОП full-history gap-fill (one-off)

To capture the ~900 small authorities the OCDS feed omits across the full 2020→ history (not just the rolling incremental window of Step 1b), run the backfill once. It crawls ~1,600 daily flat-`договори` buckets (network-heavy, ~30-60 min; raw days cache to `raw_data/procurement/eop/` so re-runs are fast) and is **flag-gated and operator-run — never in the watcher or CI**:

```bash
pnpm exec tsx scripts/procurement/ingest_eop.ts --from 2020-01-01 --to <today> --backfill --apply
pnpm run procurement:ingest      # rebuild rollups/derived/by-settlement/index from the new shards
```

### 2024/2025 coverage — ЦАИС ЕОП for buyers we already have (one-off)

АОП has no OCDS bundle or annual CSV for 2024/2025, but the ЦАИС ЕОП flat `договори` feed carries both years in full. Step 1b's gap-fill drops those rows because their buyers already exist in our corpus (from other years) — yet with **no OCDS for 2024/2025 there is nothing to double-count**, so the absent-buyer guard is wrong for exactly that window. `--include-existing-buyers` lifts it for a bounded range; all 731 days are already cached, so this runs offline:

```bash
pnpm exec tsx scripts/procurement/ingest_eop.ts --from 2024-01-01 --to 2025-12-31 \
  --backfill --include-existing-buyers --apply       # ~82k rows from raw_data/procurement/eop/
pnpm exec tsx scripts/procurement/rebuild_from_cache.ts     # offline rebuild — use THIS, not procurement:ingest, while data.egov.bg IP-blocks us
```

**Only ever pass `--include-existing-buyers` for OCDS-gap years.** For 2020–2023 or 2026 it would double-count the whole corpus against the OCDS base.

**Multi-supplier value split.** The flat feed — like the OCDS export — repeats one award's *full* value on every supplier row of a consortium / parallel framework. `normalize.ts` + `normalize_eop.ts` split that value across the suppliers (`amount / N`) so the rows sum back to the award total. Without it, 2024/2025's drug-procurement mega-frameworks alone inflated the corpus headline to €120.6bn (vs €80.0bn split; the 2020–2026 window then matches SIGMA's €51.7bn). Changing that logic needs a full re-normalize — `rebuild_from_cache` reads the already-split shards and won't recompute it.

## Single bundle (debugging)

```bash
# Re-ingest one specific dataset (a monthly dataset = all its daily resources) or one resource
pnpm run procurement:ingest --bundle 3edde0c3-80da-468c-8536-53db74680863

# Force a re-fetch even if the bundle is in the local cache
pnpm run procurement:ingest --bundle <UUID> --refresh-cache
```

The local cache lives under `raw_data/procurement/<resourceUuid>.json.gz` (gitignored — alongside `raw_data/tr/`).

## Data-integrity contract

This skill fails loud rather than write partial / corrupt data. Surfaces that halt before any write:

| Surface | Trigger | Action |
|---|---|---|
| HTTP error on data.egov.bg | non-200 on dataset listing or bundle download | Throws |
| Dataset page period label missing | Bundle's "...периода от DD-MM-YYYY до DD-MM-YYYY..." regex didn't match | Throws naming the dataset UUID |
| Negative amount on a contract | Source data error | Throws naming the release id |
| Canary mismatch | Pinned bundle (1b347ef4-…) produces bytes different from the committed fixture | Throws |
| Diff-cap exceeded | Run would touch > 5% of existing month-shards | Throws |

Surfaces that are **intentionally non-fatal**:

| Surface | Behaviour | Why not a hard fail |
|---|---|---|
| Release tag not in {award, contract, contractAmendment} | Skipped silently | Pure tender notices have no contractor + no money — nothing for us to record |
| Buyer EIK missing on a release | Counted in `releasesSkippedNoBuyer` | Rare; usually placeholder rows from system tests |
| Supplier EIK missing on a row | Counted in `rowsDroppedNoSupplierEik` | Cannot be cross-referenced against MP-companies anyway |
| Amount ≥ 1B (BGN or EUR) | Printed as "review manually" but ingested | Could be a real mega-contract OR a decimal-point error; both warrant a human glance, not an auto-block |

## Common pitfalls

### `proc:verify-seats` fails

Two different failures wear the same exit code, and the message says which.

**„published at a DIFFERENT place" / „not published at all"** — the committed override map and
`awarder_seats` disagree. Almost always the map was rebuilt and never loaded. Fix in order, on the
database the command named (it prints the URL it dialled, and flags the serving one):

```bash
pnpm exec tsx scripts/procurement/awarder_geo_map.ts && pnpm exec tsx scripts/procurement/rebuild_from_cache.ts
pnpm run db:load:awarder-seats:pg          # or :cloud — the command tells you which
```

The reverse direction produces the same output: an ingest that gave a buyer a real OCDS address
moves `awarder_seats` while the map keeps its now-superseded entry. Same fix — rebuilding the map
retires that entry — which is why the message does not try to guess which side moved.

**„cannot conclude anything"** — the map is empty, truncated or shape-drifted, so there was nothing
to compare and a clean result would have been meaningless. This is NOT a publish problem: re-run
`awarder_geo_map.ts` and look at whether the artifact came back with its ~2,174 entries.

### Canary mismatch
The canary bundle is re-normalized at the start of every run. If the output bytes drift from the committed fixture, the parser regressed. Steps:

1. Re-fetch + decompress the cached bundle:
   ```bash
   gunzip -c raw_data/procurement/1b347ef4-4384-4e6c-95cd-d9f850d2c545.json.gz | head -c 5000
   ```
2. Compare to what the normalizer produced — look for changes in the OCDS extension set or new tag values.
3. Update `scripts/procurement/normalize.ts` if the format genuinely changed.
4. Re-seed the fixture:
   ```bash
   rm tests/fixtures/procurement/canary.json
   pnpm run procurement:ingest --bundle 3edde0c3-80da-468c-8536-53db74680863 --skip-canary
   ```
5. Re-run `pnpm run procurement:ingest` — the canary will be re-seeded on the next run that includes the pinned bundle, or seeded fresh by deleting the fixture file.

### `UnrecognisedOcdsLabelError` — "АОП OCDS resource label(s) carry no period"
A dataset or resource says „стандарт OCDS" but its label matches neither the fortnight („периода от … до …") nor the daily („ЕОП на DD.MM.YYYY г.") shape. The walker throws naming every offending dataset + resource. This is how the 2026-06 monthly switch should have surfaced. Fix:
1. Open the dataset page (https://data.egov.bg/data/view/<UUID>) and read the label — confirm what period it covers.
2. Teach `parseResourceLabel` in `scripts/procurement/fetch_dataset_index.ts`, save a trimmed copy of the page under `tests/fixtures/procurement/egov/`, and extend `fetch_dataset_index.test.ts`.
3. Re-run. Do NOT make the walker skip it — a skipped OCDS label is months of silently missing data.

### Canary mismatch after a long gap
The canary only runs when there are NEW bundles, so a normalizer change made while no bundle was arriving goes unchecked until the next one does. That happened across 2026-06…10: the deliberate filler-supplier re-key (42d82ed9a9, Кларивейт `000000001` → `ph-…`) changed exactly one canary row, and it surfaced only when the monthly backfill ran. Diff the produced rows against the fixture by `key` before reseeding — a one-row diff that matches an intended commit is a reseed; anything wider is a regression.

### Currency mismatch in totals
On `data/procurement/index.json`, `totals.byCurrency` may show both BGN and EUR. This is correct — Bulgaria joined the eurozone on 2026-01-01 and the rollover spans the bundle data. Do NOT coerce; the SPA displays both.

### EIK length oddities
Most BG EIKs are 9 digits (parent legal entity). 13-digit EIKs are branch / clone forms and get canonicalized to 9 (the first 9 chars) in `Contract.contractorEik`, with the full 13-digit form preserved in `contractorEikFull` for source-link continuity. 10-digit EIKs (rare older BULSTAT) are kept as-is — the MP cross-reference joins on the 9-digit canonical form on both sides, so it will miss them, which is the expected behaviour.

## Cross-reference output (Phase 2)

The ingest always runs the officials cross-reference (`pep_connected.json`, from the officials declarations tree); when the gated MP↔company link set is reachable it runs the MP cross-reference too. Together they write these derived files:

| Path | Purpose |
|---|---|
| `data/procurement/derived/mp_connected.json` | One entry per (mpId, contractor) pair: relations (TR roles + declared stakes), total awarded, top awarders, byYear. The journalism payload. |
| `data/procurement/derived/pep_connected.json` (+ `pep-by-eik/`, `pep-by-slug/` shards) | One entry per (official, contractor) pair — the **non-MP** political class (cabinet, deputy ministers, agency heads, governors, mayors, deputy-mayors, council chairs, councillors, chief architects). From the gated person layer — a name the Commerce Registry says covers more than one human is refused, not graded. |
| `data/procurement/derived/top_contractors.json` | Top-1000 contractors corpus-wide, each flagged `mpTied: boolean`. Powers the `/procurement` index page. |
| `data/procurement/derived/contractors_search.json` | Slim `{eik,name}` index of **all** ~26k contractors (not just the top-1000), value-ranked. Backs the `/procurement` dashboard's company-name search + the chat `contractSearch` long-tail resolver, which now query Postgres via `/api/db`. Emitted by `writeDerived` via `build_contractors_search.ts` as a **local PG-load source** (not bucket-served — `procurement/` is excluded from `bucket:sync`). |
| `data/procurement/derived/flow.json` | Sankey-shaped money flow (awarder → contractor → **MP or official**), trimmed to the top ~150 links by value — the eager preview the `/procurement` landing tile loads. |
| `data/procurement/derived/flow_full.json` | The complete flow graph (all MP- and official-tied links), lazy-loaded only by the `/procurement/flows` explorer. |

Per-election `by_ns/<election>.json` files also gain officials totals (`officialCount`, `officialConnected*`, de-duplicated `connected*`) and a `topOfficials[]` ranking alongside the existing `topMps[]`. `buildByNs` additionally emits five per-election sidecars from the same date-filtered walk, each the date-scoped sibling of a corpus derived file — so every `/procurement` section page honours the `?pscope` scope toggle (default `ns`, the selected parliament's contract window):

- `by_ns/flow/<election>.json` — date-scoped sankey (awarder → connected company → person), sibling of `derived/flow_full.json`.
- `by_ns/people/<election>.json` — the "public money scanner" index, sibling of `derived/person_procurement_index.json`.
- `by_ns/concentration/<election>.json` — single-supplier concentration table (≥30% of in-range spend, buyer ≥ €100k), sibling of `derived/concentration_full.json`.
- `by_ns/risk_feed/<election>.json` — red-flag feed (top concentration + MP-tied + counts + per-oblast tally), sibling of `derived/risk_feed.json`. (Debarred suppliers stay corpus — a "currently barred" register has no date dimension.)
- `by_ns/by_settlement/<election>.json` — the "procurement by settlement" landing index (local-tier buyers pinned to their seat EKATTE via the awarder-rollup geo join + national rollup), sibling of `by_settlement/index.json`. Only the index is sliced; the per-EKATTE detail drill-down has no scope toggle and stays corpus.

These `by_ns/` sidecars are **gitignored local PG-load sources** — the `/procurement` section pages read the scoped data from Postgres via `/api/db`. They are NOT bucket-synced or gzip-shipped (procurement is served from Cloud SQL; see the Deployment note in Step 1e).

The cross-reference joins on the 9-digit canonical EIK on both sides — `Contract.contractorEik` against `company_politicians.eik`. An **absent** link set is a skip; a link set that **exists and yields no MP rows** is REFUSED, because that is the silent "the load wasn't run" failure where `mp_connected.json` would otherwise be rewritten empty (see below).

**[2026-08-20] The name-collision guard moved into SQL, and it is stricter than the one it replaced.** `cross_reference.ts` used to keep an MP↔company link only when the relation was a declared stake OR the MP's name mapped to a **single** TR company (`buildTrNamesakeCounts(raw_data/tr/state.sqlite)`, deleted with this change). That heuristic was wrong in both directions — migration 148's header records it dropping a rare-name MP's whole set behind one busy registered agent, and passing a name held by two people with six companies each. The gate is now the registry's OWN people-per-name fold, `tr_name_fold_people` (148): a fold the Commerce Registry says covers more than one human is **refused**, and an unmeasured fold is refused too. It cannot "degrade gracefully" and no longer needs to — there is no TR SQLite in the path and nothing to keep clean upstream of it. The inflation the old filter existed for is still the thing to watch for (it once took the headline from 38 MPs / €533M to a false 55 / €711M). **[2026-08-21] The officials arm followed one day later:** `pep_connected` used to be filtered upstream in `company_links.json` (HIGH-only); that file and its builder are deleted and it now reads `company_politicians` at `kind='official'`, gated on the same `tr_name_fold_people` fold.

**Offline rebuild.** When data.egov.bg is IP-blocked (the АОП org listing 403s) but the link tables changed, `pnpm exec tsx scripts/procurement/rebuild_derived.ts` regenerates every link-dependent derived artifact (pep/mp connected + shards, top_contractors, flow + flow_full, by_ns, by-id, risk_feed, concentration_full, person_procurement_index) from disk — no network, no contract re-parse. It mirrors the no-new-bundles branch of `ingest.ts`. Pass **`--reuse-mp`** to load the existing `mp_connected.json` instead of recomputing it from the gated link set — use this when only the **officials** side changed, so the published MP figures stay byte-stable (the link set moves with the person layer, so a `db:resolve:persons` or `db:load:tr:pg` between two procurement rebuilds can otherwise shift the MP headline by a pair or two). With `--reuse-mp` the `index.json` `crossReference` is left untouched; `officialsCrossReference` is still refreshed.

**Legacy "-x" twin guard (de-dup).** An early legacy-CSV ingest emitted blank-document-id rows that took the `documentId || "x"` ocid fallback in `legacy_csv.ts` (e.g. `aop-legacy-2019-x`); a later run re-ingested the same contracts with their real document number, and because `writeMonthShards` merges on `key` (which embeds the document id) the two never collapsed — ~34,091 duplicate pairs across 2016/2017/2019/2021 that double-counted ~€11bn. `dropSyntheticLegacyTwins` (`validate.ts`) drops the `-x` member of any pair sharing (date, awarderEik, contractorEik, amount, title) with a real twin; it is wired into **both** `writeMonthShards` paths (`ingest.ts` + `ingest_legacy.ts`), so every future ingest self-heals — no watcher/process-watch-report change needed. The corpus was cleaned once via `pnpm exec tsx scripts/procurement/dedup_legacy_twins.ts` (phase 1 strips `-x` from all shards; phase 2 full offline rebuild — same steps as `ingest.ts` minus the network walk; `--dry-run` to report, `--recompute-mp` to rebuild the MP roster instead of the default reuse-and-refresh). Unlike `rebuild_derived.ts --reuse-mp`, this runner's reuse mode **does** refresh the MP `crossReference` euro totals (contracts changed, so the inflated totals must drop) while keeping the MP roster byte-stable. This was a one-time cleanup — the guard makes a re-run unnecessary.

**Absent vs empty are different answers, and only one is a skip.** If the link set is absent entirely — no Postgres, or `company_politicians` never created — the procurement ingest still completes (raw contracts + rollups land on disk) and the cross-reference step logs a skip. A link set that EXISTS and yields no MP rows is REFUSED instead: that is a broken load, and rewriting `mp_connected.json` empty would have the budget dashboard state that no ministry awarded a contract to an MP-connected company, at exit 0.

**Ordering dependency.** The link set lives in Postgres, so what the cross-reference waits on is a LOADED database rather than a file. `company_politicians` is rebuilt by `db:load:tr:pg`, whose MP arm reads `person_role` — so a resolved person layer (`/update-persons`) is the real prerequisite, and `/update-connections` feeds it upstream by refreshing the declarations and the TR snapshot. The watcher source list in `scripts/watch/sources/index.ts` already places `cacbgDeclarations` and `egovCommerce` (both → update-connections) before `egovProcurement`, so the natural source-order traversal keeps the chain in that order. If you reorder the SOURCES list, preserve this invariant.

The `crossReference` field on `data/procurement/index.json` is the at-a-glance MP summary: `{ mpCount, contractorCount, pairCount, totalPerPairEur, totalOtherPerPair }`. A sibling `officialsCrossReference` (`{ officialCount, contractorCount, pairCount, totalPerCompanyEur }`) carries the same for the non-MP officials.

⚠️ **The two use DIFFERENT money bases, which is why every money field names its own.** The MP arm sums across ALL (MP, contractor) pairs — a contractor tied to two MPs counts twice — while the officials arm de-duplicates by contractor EIK. Measured 2026-09-02: the MP arm is €2.63bn per-pair against €2.27bn de-duplicated (**a €362.7M / 16% overstatement** if read as "public money won by MP-linked companies", 114 pairs over 106 EIKs), and the officials arm is €6.56bn per-company against €33.31bn per-pair (**5x**, 872 pairs over 452 EIKs). Both are deliberate: the per-pair sum is the basis its own `pairCount` counts, and `scripts/db/gen_procurement/index.ts` is a parity verifier that must keep REPRODUCING `ingest.ts` — "correcting" one side alone makes every run report DIFF. Six writers emit these fields and must stay in lockstep (`ingest.ts`, `rebuild_from_cache.ts`, `rebuild_derived.ts`, `dedup_legacy_twins.ts`, `dedup_contract_keys.ts`, the parity generator). Keep the `Eur` SUFFIX on any rename — `stabilizeNumber` in `validate.ts` rounds money to cents by `key.endsWith("Eur")`, and a key like `totalEurPerPair` silently leaves that rounding and jitters the committed diff. See CLAUDE.md's money-bases note.

⚠️ **Neither field has a consumer — do not cite them as the source of a served figure.** The `/procurement` "Свързани лица / Connected people" headline card reads the **per-scope `by_ns/*.json` totals** (`connectedTotalEur` / `connectedContractorCount`), which walk `byContractor` and are therefore PER-COMPANY and scoped to `?pscope`; `hub_stats.json`'s `connected` is a COUNT, not a euro figure; and the AI `procurementTotals` tool reads Postgres. So the per-pair double-count is LATENT. (This paragraph said the opposite until 2026-09-03 — it named the card and the AI tool as consumers, which would make a reader treat the inflated figure as live.)

## What this skill does NOT do

- **Does not write frontend UI.** Phase 3+ of the PRD (per-MP tile, /procurement page, /company/:eik page) consume the data via React Query hooks once it's on the bucket.
- **Does not auto-fire.** The watcher reports new bundles; the orchestrator or the user decides when to run.
- **Does not run /update-connections or /update-persons.** The orchestrator runs those separately when declarations or the Commerce Registry change. On a fresh clone with no loaded `company_politicians`, the cross-reference step logs a skip and the journalism payload stays absent until that table exists.

## File map

| Path | Purpose |
|---|---|
| `scripts/procurement/ingest.ts` | CLI entry — walks listing, fetches, normalizes, writes, uploads |
| `scripts/procurement/fetch_dataset_index.ts` | Paginated walk of АОП org's dataset listing on data.egov.bg |
| `scripts/procurement/fetch_bundle.ts` | One bundle download + local gzipped cache |
| `scripts/procurement/normalize.ts` | OCDS release → Contract[] flattener |
| `scripts/procurement/rollups.ts` | Per-contractor / per-awarder JSON file builder |
| `scripts/procurement/cross_reference.ts` | EIK-keyed join against the gated MP↔company link set → `derived/mp_connected.json`. `buildEikLinkageMap()` is **async and takes no arguments** |
| `scripts/lib/mp_linkage.ts` | The ONE reader of that link set, shared with `scripts/funds/cross_reference.ts`. Owns the query, the absent-vs-empty availability probe and the mpId parse. ⚠️ This side passes scope `contractors` (the served, contract-restricted `company_politicians`); the funds side passes `all` |
| `scripts/procurement/derived.ts` | Top-contractors + sankey-flow builders (flow = MP + official terminals; emits the trimmed `flow.json` preview + the full `flow_full.json`) |
| `scripts/procurement/build_contractors_search.ts` | Slim `{eik,name}` company-search index from all `contractors/` shards → `derived/contractors_search.json`. Imported + called by `writeDerived` (every ingest/rebuild incl. the dedup one-offs), or run standalone. |
| `scripts/procurement/pep_connected.ts` | Officials (non-MP) ↔ contractor join + reverse/forward shards |
| `scripts/procurement/rebuild_derived.ts` | Offline rebuild of all link-dependent artifacts (`--reuse-mp` to keep MP figures stable) |
| `scripts/procurement/dedup_legacy_twins.ts` | One-shot: strip synthetic `-x` legacy-twin duplicates from all shards + full offline rebuild (guard now in `writeMonthShards`, so re-run normally unnecessary) |
| `scripts/procurement/validate.ts` | Schema + canary + diff-cap checks |
| `scripts/procurement/eik.ts` | EIK canonicalization helpers (9-digit canonical) |
| `scripts/procurement/types.ts` | Shared Contract / rollup type definitions |
| `scripts/procurement/ingest_eop.ts` | ЦАИС ЕОП flat-`договори` gap-fill CLI (incremental default + `--backfill` one-off) |
| `scripts/procurement/normalize_eop.ts` | Flat `договори` record → `Contract[]` mapper (splits multi-supplier consortia) |
| `scripts/procurement/ingest_tenders.ts` | Tender-STAGE ingest CLI — ЦАИС ЕОП `поръчки` feed → parallel `data/procurement/tenders/` tree (Step 1f; incremental default + `--backfill` one-off; estimated value quarantined) |
| `scripts/procurement/normalize_eop_tender.ts` | Flat `поръчки` records → `Tender[]` (one per УНП, nested lots, ocid lineage); raw shape in `eop_tender_types.ts` |
| `src/lib/tenderTopics.ts` | Shared topic-alias map (slug→regex+CPV set) for the FE tender search + the `openTenders` AI tool — robust phrasing match (e.g. `guardrails` → мантинели) |
| `scripts/procurement/awarder_geo_map.ts` | EKATTE override builder for address-less buyers — combines Tier B (МОН) + E (OCDS party-geo) + D (tenders oblast) + A (name-parse) |
| `scripts/procurement/verify_awarder_seats.ts` | Read-only check that the committed override map is PUBLISHED to a given database (`pnpm run proc:verify-seats[:cloud]`); exit 1 on drift or on "cannot conclude" |
| `scripts/procurement/awarder_seats_check.ts` | The artifact path, seats query, `CHECKED_FLOOR` and vacuity rule shared by that CLI and the `awarder_seats_freshness` data test — single-sourced so the local and prod halves cannot drift |
| `scripts/procurement/awarder_geo_merge.ts` | The merge half of the above: carries a prior entry when its tier could not run, drops it only when the tier ran and no longer resolves it. Pure + tested — an unreachable tier must not shrink the committed map |
| `scripts/procurement/build_ocds_party_geo.ts` | Tier E — harvests OCDS обявления party addresses (storage.eop.bg, 2026+) → `derived/ocds_party_geo_map.json` (eik→locality+NUTS) |
| `scripts/procurement/build_tender_oblast_map.ts` | Tier D — harvests поръчки `executionPlaceNuts` → `derived/buyer_oblast_map.json` (eik→modal oblast) |
| `data/procurement/awarder_geo_overrides.json` | `eik → {ekatte,source,confidence}` fill-missing geo map consumed by `buildRollups` |
| `scripts/watch/sources/egov_procurement.ts` | Watcher source — fingerprints page 1 of АОП's data.egov.bg listing |
| `scripts/watch/sources/eop_procurement.ts` | Watcher source — fingerprints the latest storage.eop.bg publication day; freshness proxy for ALL three EOP files (договори + поръчки + OCDS) |
| `raw_data/procurement/eop/<YYYY-MM-DD>.json.gz` | Cache of flat `договори` days — gitignored (siblings: `eop_tenders/`, `eop_ocds/`) |
| `data/procurement/index.json` | Year/month/totals summary + crossReference summary — committed |
| `data/procurement/bundles.json` | Known fortnight bundles + their periods — committed |
| `data/procurement/contracts/<YYYY>/<YYYY-MM>.json` | One file per month, Contract[] — committed |
| `data/procurement/contractors/<EIK>.json` | Per-contractor rollup — committed |
| `data/procurement/awarders/<EIK>.json` | Per-awarding-body rollup — committed |
| `data/procurement/derived/mp_connected.json` | One entry per (mpId, contractor) — committed. The **aggregate fallback** only; the candidate page reads the per-MP shard below and pulls this (~70 KB) only when the shard is absent. |
| `data/procurement/derived/per-mp/<mpId>.json` + `per-mp/index.json` | **Data-diet shard + manifest** the `/candidate/:id` procurement tile reads (carries the scorecard rank/cohort). Regenerated **every** ingest by `cross_reference.ts` (write-if-changed), so a normal `bucket:sync` keeps them in step with `mp_connected.json` — see "Per-MP shard invariant" in process-watch-report. Committed. |
| `data/procurement/derived/per-eik/<EIK>.json` + `index.json`, `pep-by-eik/<EIK>.json`, `pep-by-slug/<slug>.json` (+ their `index.json`) | Reverse/forward shards for `/company/:eik` and `/officials/:slug` — also regenerated every ingest by `cross_reference.ts` / `pep_connected.ts`. Committed. |
| `data/procurement/derived/top_contractors.json` | Top-N corpus-wide w/ MP-tied flag — committed |
| `data/procurement/derived/pep_connected.json` | Officials (non-MP) ↔ contractor pairs — committed |
| `data/procurement/derived/flow.json` | Sankey flow (awarder → contractor → MP/official), trimmed top-~150 preview — committed |
| `data/procurement/derived/flow_full.json` | Complete flow graph for the `/procurement/flows` explorer — committed |
| `tests/fixtures/procurement/canary.json` | Pinned regression baseline — committed |
| `raw_data/procurement/<UUID>.json.gz` | Local cache of downloaded bundles — gitignored |

## Quick command reference

```bash
# Daily ingest after watcher flags new bundles
pnpm run procurement:ingest

# Ingest, publish to Postgres (local + prod), commit
pnpm run procurement:ingest
pnpm run db:refresh                  # local PG (Step 2b)
pnpm run db:load:pg:cloud && pnpm run db:load:tenders:pg:cloud && pnpm run db:load:awarder-seats:pg:cloud   # prod
pnpm run proc:verify-seats:cloud     # the override map really is published — nothing else checks prod
# …and the derived loaders that go stale with the corpus — the full list is Step 3:
pnpm run db:load:annexes:pg:cloud          # MANDATORY (CLAUDE.md) — orphaned annex rows
pnpm run db:load:employer-links:pg:cloud   # also needs declarations PHASE 1
pnpm run db:load:grant-links:pg:cloud      # needs contracts + tenders + fund_projects (no declarations)
git add data/procurement/ tests/fixtures/procurement/
git commit -m "procurement: ingest"

# ЦПРС builder register, on a cprs_register watcher flip (Step 5b) — --refresh or nothing is fetched
pnpm run cprs:ingest --apply --refresh && pnpm run db:load:cprs:pg && pnpm run db:load:cprs:pg:cloud

# Backfill from a cutoff
pnpm run procurement:ingest --since 2026-01-01

# Process one specific bundle (debug)
pnpm run procurement:ingest --bundle <UUID>

# Dry run (parse, validate, no writes)
pnpm run procurement:ingest --dry-run
```
