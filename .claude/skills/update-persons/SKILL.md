---
name: update-persons
description: Rebuild the unified person-identity layer (Postgres `person`/`person_role`/`person_alias`/`person_review_candidate` + the `candidate_person`/`person_election_stats` electoral tables + the serving fns in 082/084/085) that powers the `/person/{slug}` profile page, the merged `/candidate/:id` electoral block, and the `personProfile`/`personConnections`/`person_elections` AI tools. It resolves EVERY people dataset — MPs, CIK candidates, ЕРИК donors, executive & municipal officials, magistrates (ИВСС), TR company officers/owners (bridged), the curated identity-adjudication registry (data/person/link_overrides.json), OFAC/EU sanctions register (data/person/sanctions.json), ДС/COMDOS findings (ds_announcement, migration 203 — the Комисия по досиетата decision corpus, with a manual hold list in data/person/ds.json), and регулатори / независими органи register (data/person/regulators.json) — to ONE stable person_id via `scripts/person/resolve_persons.ts` (+ `scripts/db/load_person_elections_pg.ts` for the per-election stats). Use when the daily watch report flags any of its UPSTREAM sources as changed (`ivss_declarations`, `cacbg_officials`, `cacbg_local`, `egov_commerce`, `cik_results`, `erik_campaign_financing`, `person_link_overrides`, `ofac_sanctions`, `comdos_ds`, or `regulator_rosters`), when the user asks to refresh person profiles / свързани лица / sanctions / ДС досиета / регулатори, to add a verified identity decision, sanctions designee, ДС affiliation, or regulator seat, or after a fresh git clone if the `person` table is empty. Read-only re-derivation — it never mutates its source datasets, only the person_* tables.
allowed-tools:
  - Read
  - Bash
  - Edit
  - Write
---

# Update Persons skill (the identity spine)

<!-- pipeline-pointer:start (generated from the registry; edit scripts/pipeline/registry) -->
> **Pipeline:** handler [`update-persons`](../../../docs/pipeline-handlers.md#update-persons) runs this unattended — `pnpm run pipeline:ingest --only update-persons`. The registry holds its commands, gates and publish set; this runbook covers what a script cannot do (operator steps, judgement calls, troubleshooting). When a step fails, start from the repair packet the run writes, not from the procedure below.
<!-- pipeline-pointer:end -->

The person layer sits ABOVE nine people datasets and resolves them to one stable
`person_id`. It is a pure, idempotent
**re-derivation** — `scripts/person/resolve_persons.ts` reads the already-ingested
sources, blocks + clusters them, and rebuilds the `person_*` tables with deterministic
slugs. Nothing here re-ingests a source; each source is refreshed by its OWN skill.

## When to run

Re-resolve whenever a source that FEEDS the person layer changed, so the profiles don't
go stale:

| Upstream watcher | Ingested by | What it feeds the person layer |
|---|---|---|
| `ivss_declarations` | `update-judiciary` | magistrates + magistrate_company (Bridge A) |
| `cacbg_officials` / `cacbg_local` | `update-officials` | executive + municipal officials |
| `egov_commerce` | `tr-daily-refresh` | TR officers/owners (Bridge A + B) + company names + procurement join |
| `cik_results` | election ingest | NS candidates (by-slug shards) |
| `cik_local` / `CIK local-elections bundles` | `update-local-elections` | local mayors + councillors (elected office holders) |
| `erik_campaign_financing` | `update-financing` | ЕРИК donors |
| `parliament_mps` | `parliament-scrape` | the MP gold key (Tier 0) |
| `person_link_overrides` | **this skill (curated)** | audited merge/split decisions that apply after automatic identity tiers |
| `ofac_sanctions` | **this skill (curated)** | the OFAC/EU sanctions facet |
| `comdos_ds` | **this skill (curated)** | the ДС/COMDOS affiliation facet |
| `regulator_rosters` | **this skill (curated)** | the `regulator` "кой решава" facet (independent-body seats) |

It is safe (and cheap, ~10s) to re-run after ANY of these; a rebuild yields identical
person_ids/slugs when nothing changed (verified idempotent).

## The identity-adjudication registry (data/person/link_overrides.json)

This committed registry is the reproducibility layer for manual identity decisions. A database
row in `person_link_override` remains available as an emergency hotfix, but intended durable
decisions belong in this file so fresh local, CI and Cloud SQL resolves agree. Every entry requires
an audit note, operator, decision date and evidence array; the resolver validates and deduplicates
it against DB hotfixes before touching the person tables. Ref merges must name exact source refs and
must not be broadened into a same-name heuristic. After editing it, run the full person chain below.

## How to run

`db:resolve:persons` SKIPS the resolve when nothing it reads has moved since the last one
on that database (mark `resolve-persons` in `pipeline_input_mark`: its code, schema files,
the input tables' content, and four curated files — `data/person/ds.json`,
`link_overrides.json`, `regulators.json`, `sanctions.json`; a NEW curated file must be added
to `RESOLVE_FILE_ROOTS` in `resolve_persons.ts` or editing it will not rebuild). It prints why it
skipped; `--force` (or `FORCE_REBUILD=1`) resolves anyway. The repair chain below still
runs either way.

```bash
pnpm run db:resolve:persons        # applies 081+085+082-084 schema + resolves + rebuilds person_*
pnpm run db:load:declarations:pg   # phase 1 rewrites declaration.subject_ref after roster re-slugging
pnpm run db:load:declarations:pg --resolve  # phase 2 restores declaration.person_id
pnpm run db:load:company-politicians:pg  # re-keys company_politicians.person_id — the resolve renumbered it
pnpm run db:load:official-candidate-links:pg  # restores the official/candidate projection
pnpm run db:load:person-elections:pg  # loads candidate_person + person_election_stats (the merged /candidate block)
pnpm run db:load:council:pg        # restores council_vote.person_id (resolve clears it via ON DELETE SET NULL)
pnpm run db:load:persons-browse:pg
pnpm run db:gen-declarations-hub-stats # refreshes committed counts copied from person_browse_table
pnpm run db:load:person-search:pg  # refreshes the combined-search person tier
pnpm run db:load:graph:pg          # refreshes graph nodes, edges and person payloads last
pnpm run data:local-person-refresh # re-stamps local-election bundles with the surviving slug
pnpm run test:person               # the §7a gold-set + hermetic matcher tests
pnpm run test:data                 # PG invariants incl. person_resolve.data.test.ts (zero-false-public-merge, tr-bridge licensing, connections public-safety)
```

The resolver self-applies its schema (081 core, **085 electoral tables — must precede 082**,
082 profile/search fns, 083 review queue, 084 person↔person edges), so it also bootstraps a
fresh/empty DB. The `candidate_person`/`person_election_stats` ROWS are then filled by the
separate `db:load:person-elections:pg` loader (which re-applies 085 idempotently and reads the
per-election CIK shards) — always run it AFTER the resolve. Both are wired into `db:refresh` in
that order. (085 must be created before 082 because 082's `person_search` reads
`person_election_stats` in a LANGUAGE-sql body validated at CREATE time.)

## The sanctions register (data/person/sanctions.json) — manually curated

`ofac_sanctions` has no clean machine-readable BG-filtered feed, so the register is
hand-maintained, exactly like `transparency_cpi` / `wiki_governments`. Each entry is an
OFFICIAL government designation (OFAC Global Magnitsky / EU) verified at the official
source: **https://sanctionssearch.ofac.treas.gov/** .

DEFAMATION RULE (non-negotiable): an entry attaches to a person ONLY via a stable
disambiguator — `mpId` (→ a Tier-0 gold merge onto that MP). A name-ambiguous designee
(several same-named people in the layer) MUST stay `resolved:false` (documented, not
attached) so no wrong same-named person is ever publicly accused. To add a designee:

1. Verify the designation at sanctionssearch.ofac.treas.gov (program, authority, date).
2. Find the person: `psql … -c "SELECT slug, display_name FROM person WHERE display_name ILIKE '%<name>%'"`.
   - If they are an MP and unique → add `"mpId": <id>` and `"resolved": true`.
   - If the name is ambiguous / not an MP → add the entry with `"resolved": false` and a
     `note`; it will be HELD (the resolver logs `held N name-ambiguous sanction(s)`).
3. `pnpm run db:resolve:persons` and confirm the profile shows the red "Санкции" tile
   (e.g. `/person/mp-5100` for Delyan Peevski → US Global Magnitsky, OFAC, 2021-06-02).

## The regulator register — the Court-of-Audit feed now covers most of it

`data/person/regulators.json` was written on the premise that no machine-readable
roster of the independent bodies exists. That is no longer true. Since the
executive ingest widened to the whole Сметна палата register
(`scripts/officials/categorise.ts`), the register itself supplies **188**
regulator declarants — 25 Конституционен съд, 17 КРС, 16 КЕВР, 15 БНБ, 15 ЦИК,
14 КЗД, 14 КОНПИ, 13 КЗК, 13 СЕМ, 10 НБКСРС, 10 КФН, 9 Сметна палата — with a
statutory filing obligation behind them and a declaration per person. **26 of the
34 curated seats appear in it** (the other 8 differ only by married/hyphenated
surname form).

Keep both, for different jobs:

- **The register is the membership source.** It is broader, refreshes with every
  ingest, and cannot go stale by neglect. These people arrive as `official_exec`
  roles with `role='regulator'` (or `central_bank` / `audit_court`).
- **The curated file is the SEAT source.** It is the only place that records
  *which* seat — chair vs deputy vs member (`constitutional_court_chair`) —
  which the register does not publish. That detail drives the `pp_reg_seat_*`
  labels.

So when refreshing: do not hand-add a member the register already carries; do
add or correct a `seat` where the distinction matters. The accuracy rule below
still governs the curated file.

## The ДС/COMDOS facet — derived from the Commission's decisions, plus a manual hold list

The `ds` facet is no longer hand-curated. It comes from `ds_announcement` (migration 203),
the Commission's own decision documents crawled and parsed into the committed
`data/comdos/` corpus. Each row is an OFFICIAL state
finding of established affiliation (a публичен акт, not our claim). When the watcher flags
`comdos_ds`, the `update-persons` pipeline handler does all of this unattended (since
2026-11-22) — the commands below are the manual equivalent, in the order it runs them:

```bash
pnpm run comdos:crawl --refresh  # re-reads the archive index; fetches only new decisions + documents
pnpm run comdos:parse          # → data/comdos/decisions.json + persons.jsonl (commit both)
pnpm run db:load:ds:pg         # db:refresh runs this just before db:resolve:persons
pnpm run db:resolve:persons    # + the repair chain CLAUDE.md lists
```

Cloud side: the handler's publish set carries `pnpm run db:load:ds:pg:cloud` on a
`comdos_ds` flip, ordered BEFORE `db:resolve:persons:cloud` by CLOUD_ORDER. Run by hand, keep
that order. ⚠️ Without `--refresh` the crawl never re-reads the archive index, so it finds no
new decision and the parse rewrites the same corpus — a silent no-op. A database without 203 attaches NOTHING and the resolver says so
(`ds_announcement absent`) — fail-closed is the only safe direction for this facet.

DEFAMATION RULE (non-negotiable): `scripts/person/dsJoin.ts` attaches an announcement ONLY to
a parliament MP (the Tier-0 gold key) whose folded name AND exact birth date both match the
decision, and only when that pair names exactly ONE MP. Everyone else in the corpus is a
lead, never a role. `ds_mp_join.data.test.ts` runs the same query, including a mutation
check that a one-day birth-date shift attaches nobody.

`data/person/ds.json` is now only the MANUAL HOLD list: a name there is never attached,
however the join resolves. To hold or release a person, edit `held` and re-resolve. The
list is EMPTY since 2026-11-22: the three earlier holds (Каракачанов, Местан, Адил) came from
the Wikisource transcription of decision № 14, whose birth dates did not match the MPs; the
Commission's own documents print dates that DO match, and the owner released them. Holding
or releasing someone is a human decision, not a data fix — the gate never requires the list
to be non-empty.

Never store or render a recruiting / handling officer's name (plan §4 rule 4): the parser
discards that field and `comdos:parse` refuses to write if any row still carries one.

## The regulators register (data/person/regulators.json) — manually curated

`regulator_rosters` has no unified feed — each independent body publishes its own roster —
so the register is hand-maintained (like `sanctions.json`), covering the Конституционен съд,
Сметна палата, КФН, БНБ (Управителен съвет), СЕМ, КЗК and the Омбудсман. Each entry is a
PUBLIC-RECORD seat verified against the body's OFFICIAL page (the per-entry `url`).

ACCURACY RULE (same discipline as sanctions, though a regulator seat is a NEUTRAL civic
office, not an accusation): an entry attaches ONLY via a stable disambiguator — an `mpId`
(→ a Tier-0 gold merge onto that MP) OR a name confirmed globally-unique in the person
layer. To add / refresh a member:

1. Get the current roster from the body's official page (see each entry's `url`).
2. Resolve the person: if they are (or were) an MP, prefer `"mpId": <id>` (grep
   `data/parliament/index.json` for the full name). Otherwise add `"resolved": true` and,
   after resolving, CONFIRM the minted person is `namesake_risk <= 1`:
   `psql … -c "SELECT slug, namesake_risk FROM person WHERE display_name = '<name>'"`.
   If the name is NOT unique (namesake_risk > 1, or several same-named people) → flip the
   entry to `"resolved": false` with a `note`; it is HELD (`held N name-ambiguous
   regulator seat(s)`) and never attached.
3. `pnpm run db:resolve:persons` and confirm the profile shows the neutral "Регулатори /
   независими органи" tile + the `Регулатор` facet chip (e.g. `/person/pavlina-panova-…`).
   Seat labels live under the `pp_reg_seat_<seat>` i18n keys — add a new seat there.

## Local-election /person links (bundles + prerender)

`db:resolve:persons` (re)assigns person slugs, which invalidates the `personSlug` baked onto
the local-election bundles. After ANY re-resolve, re-stamp + rebuild + publish, or the local
dashboards (settlement / município / national list / chmi feed) keep linking to stale slugs:

```bash
pnpm run data:local-person-refresh   # decorate personSlug from LOCAL person_role + rebuild rollups/trends/chmi
pnpm run bucket:sync                  # the bundles + trends are gitignored → bucket-only
```

**For a PROD publish, stamp from the SERVING database, not local Postgres.** Local and Cloud SQL
person slugs diverge (CLAUDE.md: ~640 local-only slugs), and `bucket:sync` serves prod — so a
bundle stamped from local would bake slugs prod cannot serve. Use the cloud variant (same 5434
proxy the `:cloud` resolves use), exactly as `person:slugs:cloud` mints the prerender manifest
from Cloud SQL:

```bash
pnpm run data:local-person-refresh:cloud   # decorate from Cloud SQL, then rebuild the local artifacts
pnpm run bucket:sync
```

`emit_prerender_slugs` (the `person:slugs` step below) also now folds municipal officials +
village/район mayors into the /person prerender + sitemap set — a deliberate, staging-measured
addition on top of the exec cap. **Measure the
`dist/` file count after `pnpm run build` before shipping to prod** — the local-officials
set adds ~30k files.

## Publishing to production (Cloud SQL)

The `person_*` tables are Postgres-only, so `db:resolve:persons` above updates only LOCAL
Postgres. The live `/person` page + `personProfile`/`personConnections` AI tools read the
`db` Cloud Function against **Cloud SQL**, so a change is not public until you re-resolve
against the cloud proxy:

```bash
# The resolver reads its PG sources (magistrate / official_roster / tr_person_roles /
# contracts) from whatever DATABASE_URL points at, so those must ALREADY be loaded on
# Cloud SQL (db:load:magistrates:pg:cloud, db:load:tr:pg:cloud, db:load:pg:cloud) first.
# THREE prerequisites FIRST — the resolver READS all of them. The two dimensions publish
# blanks rather than failing, so neither omission surfaces until someone looks at prod;
# tr_name_fold_people is the exception and THROWS, which is the good failure but wastes
# the whole resolve if you discover it at the end.
# The place dimension: 082_person_api.sql JOINs place_dim for the mir/obshtina label on
# every role. Skipping it publishes ~76,500 roles with placeLabel: null — and because the
# ~2,700 judicial roles resolve via judicial_body instead and KEEP their label, the damage
# looks partial rather than total. Cheap and idempotent: run it unconditionally rather than
# reasoning about whether settlements.json/municipalities.json moved.
pnpm run db:load:place-dim:pg:cloud
# The judicial dimension: db:resolve:persons reads judicial_body_alias to give every
# magistrate their court. Skipping it publishes ~2,700 magistrates with no institution.
pnpm run db:load:judicial-bodies:pg:cloud
# Bridge B's evidence table. `db:resolve:persons` REFUSES to run without it — it throws
# naming this command — because Bridge B needs positive proof that a name belongs to ONE
# registry person, and an empty table would mint nothing and empty every public figure's
# company list. That is the good failure, but on Cloud SQL it aborts a ~5 min resolve, so
# load it first. Input is the committed data/person/tr_name_fold_people.tsv.
pnpm run db:load:tr-name-fold-people:pg:cloud
# Verify ALL THREE landed before resolving — after the resolve it is too late to tell:
#   select count(*) from place_dim;            -- must be non-zero (~5,700)
#   select count(*) from judicial_body_alias;  -- must be non-zero (~530)
#   select count(*) from tr_name_fold_people;  -- must be non-zero (the resolve throws on 0)
pnpm run db:resolve:persons:cloud            # applies 081+115+116+085+082-084 + rebuilds person_* on Cloud SQL
# ~5 min on Cloud SQL, measured 2026-08-05 (~124k persons) — NOT the "multi-hour" CLAUDE.md
# claims. Worth knowing: the multi-hour belief is why this resolve gets left out of chains
# it belongs in.
# MANDATORY after the resolve: 115 drops person_role.place, which forces the municipal
# roster matview to be dropped with it. Only `--resolve` re-applies 102 and rebuilds it.
# BOTH phases, phase 1 FIRST. Phase 1 rewrites declaration.subject_ref (the officials slug
# for the exec/muni tiers); --resolve only JOINs person_role.ref = subject_ref and fills
# person_id — it NEVER rewrites the ref. After a roster re-slug, running only --resolve
# leaves the stale ref joining to nothing: that filing keeps a NULL person_id and the person
# drops off /person and out of the "с декларация" facet while every row count reconciles.
# --resolve prints `N/total still NULL`; a single-digit N against ~48k reads as ordinary
# residue, which is how 1 of 47,983 was missed on 2026-07-31.
pnpm run db:load:declarations:pg:cloud               # phase 1 — rewrites subject_ref
pnpm run db:load:declarations:pg:cloud --resolve
# MANDATORY: company_politicians STORES person_id, which the resolve just renumbered. Skip
# this and every procurement link on /person and /connections names the neighbouring
# ordinal's person (849 of 1,001 rows when it happened locally, 2026-10-21). The graph
# loader below refuses on that drift, so a skipped step fails loudly rather than shipping.
pnpm run db:load:company-politicians:pg:cloud
pnpm run db:load:official-candidate-links:pg:cloud  # re-decorates + REFRESHes that matview
pnpm run db:load:person-elections:pg:cloud   # loads candidate_person + person_election_stats on Cloud SQL
# MANDATORY after every resolve: deleting/rebuilding person fires council_vote.person_id's
# ON DELETE SET NULL. Without this reload every named council vote loses attribution at 200.
pnpm run db:load:council:pg:cloud
# LAST — it folds everything above (plus place_dim + contracts) into the /persons browser
# matview (120). Run it after any of them changes; see the two-trigger note below.
pnpm run db:load:persons-browse:pg:cloud
# The committed declarations hub snapshot copies its people count from person_browse_table.
# Read the SERVING projection, commit the result, then bucket-sync it.
DATABASE_URL=postgres://postgres@127.0.0.1:5434/electionsbg pnpm run db:gen-declarations-hub-stats
# The combined-search ranked index (126). Standalone — nothing on the cloud side runs it.
# Its route degrades a MISSING table to empty tiers, so a first deploy never 500s, but a
# STALE table serves the previous vintage at a 200.
pnpm run db:load:person-search:pg:cloud
# THE CONNECTIONS GRAPH reads person_browse facets (above) + the tr / persons / procurement
# layers, so it re-derives LAST. It applies 127/128/129 and rebuilds graph_* + graph_payloads
# behind /connections + person_connections(). Stale ⇒ /connections + the /person "Свързани
# лица" tile serve the previous vintage. Same SECOND-trigger note as persons-browse: a
# procurement reload also moves company money on the graph's company nodes.
pnpm run db:load:graph:pg:cloud
# The officials re-slug maps, then the prerender manifest. The maps UPSERT, so each dated
# map composes; add a line here whenever a new one lands. They must precede person:slugs —
# the continuity half of the selection calls officials_person_slug(), which falls through to
# person_slug_retired, so with the maps unloaded a re-slugged official resolves to nothing
# and silently drops out of the prerender set.
pnpm run person:slug-redirects:cloud raw_data/person/officials_reslug_2026_07_24.json
pnpm run person:slug-redirects:cloud raw_data/person/officials_reslug_2026_07_29.json
# data/person/prerender_slugs.json — the ONE artifact that must be minted from the SERVING
# database, never local docker (emit_prerender_slugs.ts refuses local unless --local).
# person_slug_lock accumulates per database, so the two sides hand the same people different
# slugs; a locally-minted manifest names people prod cannot serve. COMMIT the result.
pnpm run person:slugs:cloud
```

ALL of these are required. The resolver rebuilds the identity/roles/connections layer;
`person-elections` fills the electoral tables behind the merged `/candidate` block, and
publishing without it leaves `/candidate/:id` and the header search's party badge
stale/empty on prod.

**`db:load:persons-browse:pg:cloud` has a SECOND trigger that has nothing to do with this
skill.** `person_browse_table` computes `public_money_eur` from `contracts`, so a
**procurement** reload (`db:load:pg:cloud`) also makes it stale — the money column on
`/persons` then disagrees with `/procurement/contracts` and nothing fails. `update-procurement`
carries the same note; re-run this one loader after either family is published.

**Stopping after `db:resolve:persons:cloud` leaves Cloud SQL with NO municipal roster.**
`db_routes.js` catches the missing relation and degrades to an empty list, so `/governance`
and the officials search go silently blank rather than erroring — nothing alerts you. The
drop is one-time (guarded on the legacy column existing), but the window has to be closed
in the same session. On a
FRESH Cloud SQL (person tables absent), `db:resolve:persons:cloud` now self-bootstraps the
right order (085 before 082); if you ever hit `relation "person_election_stats" does not exist`
on an older checkout, apply `085_person_elections.sql` by hand first, then re-run.

The route layer (`functions/db_routes.js` person-profile / person-lookup / person-connections)
ships with the normal `pnpm run deploy` (functions deploy) — until that deploy runs, prod
returns `{"error":"unknown db route"}` for the person routes.

CAVEAT (like `reference_contracts_reload_lock`): the resolver TRUNCATE+COPYs `person_*`, so
`/person` briefly 500s during the ~10s cloud rebuild. It is small and fast enough that a
staging-swap isn't warranted, but don't run it during a traffic spike.

## After running

`db:resolve:persons` stamps `state/ingest/update-persons.json` itself, with the person /
role / alias counts and whether it hit local or cloud — there is no marker step to
remember. (It used to be a hand-rolled `node -e` that wrote the marker under a shorter
name; the orchestrator looks up `state/ingest/<skill>.json`, so that marker was never
found and this skill was queued on every single run.)

It also appends a `/data/updates` row — the person tables are Postgres-only and write
nothing under `data/`, so the orchestrator's `git diff --stat data/` gate would otherwise
never see this layer. Both are skipped when the derivation resolves zero persons (a fresh
clone or a wrong `DATABASE_URL`): a marker claiming success there would make the
orchestrator skip the layer silently. `db:resolve:persons:cloud` passes `--no-stamp` — the
marker answers "when was the LOCAL layer last rebuilt", so a cloud-only publish must not
advance it. Pass it yourself for a scratch run (`pnpm run db:resolve:persons --no-stamp`,
note the `--`).

Under `/process-watch-report` the orchestrator stamps the same file again in its step 5, so
the committed summary there is the orchestrator's rather than this script's — same
timestamp semantics either way.

To re-stamp by hand — e.g. after a run that only did the person-elections load — use the
shared CLI every other skill uses:

```bash
pnpm exec tsx scripts/stamp-ingest.ts update-persons --summary "<one line>"
```

Then commit the changed curated register(s) — `data/person/link_overrides.json` /
`data/person/sanctions.json` / `data/person/ds.json` / `data/person/regulators.json` (if edited). The person_* tables are
Postgres-only (no serving JSON, no `recordIngestBatch`), so there is nothing else to commit.
