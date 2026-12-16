# Judiciary hub v1: `/judiciary` becomes a sector dashboard

**Status: PLAN, 2026-12-16. §0 is OPEN: the operator decides D1–D6 before `/implement-plan`
runs.** The "default proposed" column is what the tiers below assume. P0 (§2.1) was
repaired on production and its cause fixed on 2026-12-16.

**Templates**
- Shipped code, closest first: `src/screens/health/*`, `src/screens/edu/*`,
  `scripts/db/gen_{health,edu}/hub_stats.ts`. `/water` and `/culture` are the precedents for a
  hub on a short top-level path.
- Plans, deleted from the tree but readable in git:
  `git show 690387f7c9:docs/plans/health-hub-v1.md`,
  `git show f4673e0e17:docs/plans/edu-hub-v1.md`.

**Governing skills.** `dashboard-hub` owns what is visible, `sector-dashboard` owns what is
countable, `audit-sectors` is the method for T8.

**How the figures were measured.** 2026-12-16, `tag='contract'`, local Postgres (5433) and Cloud
SQL (5434), both read-only, plus the bucket objects and the live API.

**What is different from health and education.** There is no generic page to replace. `/judiciary`
is a bespoke page that stacks ten tiles about cases and declarations. It shows the sector's
budget nowhere, and its procurement only as a list of links. Most of this plan splits that stack
into sub-pages and brings in the money that now lives on `/awarder/121513231`.

---

## 0. Decisions (STOP: operator's call)

| id | question | options and measured impact | default proposed |
| --- | --- | --- | --- |
| **D1** | **URL.** | (a) keep `/judiciary` and add sub-pages under it; (b) move to `/sector/justice`. (b) needs redirects and touches the prerender, sitemap, 560 `/court` pages (280 bodies × 2 languages) and the AI links. | **(a).** Same as `/water` and `/culture`. `/court/:bodyCode` is unchanged. |
| **D2** | **Roster: „Прокурорска колегия" (`181090533`).** It is absent from all our lists. 3 contracts and 2 tenders, 2024–2025. Its number and name sit beside `181092349` „Съдийска колегия", which we already fold into ВСС. That it is the matching ВСС college is an inference from those two facts; `tr_companies` has no row for it. | Adding it: **+€229,005**, procurement €215,376,363 → €215,605,368, 57 → 58 buyers. The budget headline does not move. | Add it as a ВСС alias, after checking BULSTAT. |
| **D3** | **Universe.** Justice-ministry bodies and the Constitutional Court are outside the judiciary (чл. 147 КРБ for the Court). | Four ministry-side buyers hold **€803.7M** of contracts: ДП „Фонд затворно дело" €504.7M, ГД „Изпълнение на наказанията" €240.0M, the ministry €31.4M, ГД „Охрана" €27.7M. The Constitutional Court has €6.1M. Including the ministry side would make the judiciary about a fifth of its own total. | Keep them **out**. List them as „adjacent", with their own figure, never summed. |
| **D4** | **Cost per case: nominal or real?** The tile says ×2.6 since 2018. Prices rose about ×1.39 over the same years (annual means of our quarterly HICP series), so the real rise is about **×1.87**. | (a) nominal only, as today; (b) both. | **(b).** Lead with the euro figure and print both multiples. |
| **D5** | **`VssPack` on `/awarder/121513231`.** | (a) the hub reuses its tiles and the pack stays; (b) move them. | **(a)** for v1, as health did with НЗОК. |
| **D6** | **Named magistrates on the hub.** The current page prints 38 names from the Inspectorate's lists and the top 8 company holders. | (a) names only on `/judiciary/magistrates`; the hub shows counts; (b) keep names on the front page. | **(a).** They are not elected officials, and a front page adds prominence the source does not. |

---

## 1. Measured baseline

### Money

| figure | value | basis |
| --- | --- | --- |
| Judiciary budget 2026 | **€762,033,000** | adopted law, ДВ 69/2026-07-31 |
| 2025 / 2018 | €707.8M / €302.2M | adopted law |
| of which courts, 2026 | €382,568,000 (50.2%) | „Съдилища на РБ" line |
| of which prosecution, 2026 | €269,005,400 (35.3%) | includes the investigation service |
| own revenue ÷ spending | 19.6% (2018) → 11.0% (2025) → **8.7%** (2026) | fees, fines, property, other |
| Procurement, 2011-01-28 → 2026-12-04 | **€215,376,363**, 1,670 contracts, 57 buyers | 60-EIK roster, awarder side |
| EU grants (ИСУН) | €61,165,236 over 27 projects, 10 bodies; €52.8M paid | grant basis, EIK-exact |

There is no budget **execution** for the judiciary in our data: every `budget_admin_fact` row for
the node has a planned figure and a NULL executed one. Copy must say „приет бюджет" (adopted
budget), never „похарчени" (spent).

### Procurement by level

| level | buyers | contracts | € |
| --- | --- | --- | --- |
| ВСС (with its alias) | 2 | 235 | €92.3M |
| Prosecution (with its alias) | 2 | 902 | €65.9M |
| ВАС + ВКС | 2 | 135 | €25.0M |
| 52 courts on the roster (49 have contracts) | 49 | 281 | €23.8M |
| НИП + ИВСС | 2 | 117 | €8.4M |

- IT (CPV 30/32/48/72) is €76.1M, 35% of the total. Energy (09) is €39.0M, 18%.
- The top contractor is ТЕЛЕЛИНК at 5.2%. No contracts between roster members, none with itself.
- No framework-ceiling rows, so the health hub's framework split is not needed.

### One-bidder share, same window on both sides

| window | judiciary | everyone else | judiciary rows with a known bidder count |
| --- | --- | --- | --- |
| all years | 31.8% | 41.8% | 935 of 1,670 (**56%**) |
| 2020 onwards | 32.4% | 44.1% | 725 |
| 2025 | 45.2% | 45.1% | 115 |
| 52nd parliament | 38.6% | 48.5% | 44 |

Better than average over time, and level with it in 2025. The bidder count is known for only 41.8%
of the prosecution's rows, so the coverage has to be printed beside the rate.

### Courts (2025)

544,541 filed, 544,035 resolved (99.9%), 129,536 pending, 81% inside three months, 2,260 judge
posts. Cases per judge per month („за разглеждане"), median by tier: district outside oblast
centres 46.8, district in oblast centres 45.3, administrative 13.4, regional 11.7, appellate 7.0,
military 5.8.

### People

3,134 magistrates on the current bench: 1,543 in courts, 1,003 in prosecution offices, 193 in
investigation, **395 with no body we can name** (381 have no court recorded, 14 an unmapped one).
190 declare a company: 330 entries, 224 matched to an EIK.

---

## 2. Audit findings

### 2.1 P0: production was missing data that local has (REPAIRED and cause FIXED 2026-12-16)

**A1. Magistrate filing details are blank on Cloud SQL.**

| | local | Cloud SQL |
| --- | --- | --- |
| `magistrate_filing.kind` filled | 36,995 of 37,023 | **0** |
| `period_year` / `form_version` filled | 23,285 / 33,631 | **0 / 0** |
| `magistrate.real_estate_count_parsed` filled | 3,587 of 3,594 | **0** |

The live `/api/db/magistrate-by-name` returns `"kind": null` for filings that local types as
`annual`. On production, `/person` cards therefore cannot show a declared-property count or say
what type a declaration is. Nothing is red: row counts match and the data tests only read local.

- **Cause.** `db:load:magistrates:pg:cloud` truncates these tables, and
  `db:load:magistrate-filing-assets:pg:cloud` refills the document facts. The publish trace for
  2026-12-09 (`20261208T234041Z-64fb`) runs the first and not the second. The `update-persons`
  handler (`scripts/pipeline/registry/handlers/parliament_people.ts:386`) lists only the first;
  the `update-judiciary` handler lists both.
- **Repaired 2026-12-16** with `pnpm run db:load:magistrate-filing-assets:pg:cloud`. Cloud SQL
  now matches local on every row of the table above, and the live API returns the types. The table
  shows the state before the repair.
- **Cause fixed 2026-12-16**: the roster loader carries the facts across its reload, and
  `update-persons` publishes the asset loader on the same trigger, with a gate on both.

### 2.2 Numbers that are wrong, missing or misleading

- **A2. The 2026 budget is missing from the judiciary's own file.** `/governance/sectors` shows
  **€762.0M (2026)**, while `data/budget/vss/budget.json` stops at 2025 (€707.8M), so the ВСС pack
  shows the older year. `scripts/budget/__write_judiciary.ts` still says „2026 is a draft with no
  cached law". The law is cached (`law-245041.html.gz`) and I read all eight body lines from it;
  they sum to exactly €762,033.0 thousand. The 2026 table is in **thousand euro**; the parser
  assumes leva and would divide by 1.95583.
- **A3. The sector tile's headline appears nowhere on the page it opens.** A reader clicks €762M
  and lands on a page with no budget figure.
- **A4. The declaration calendar treats the register's folder as the document type.** It claims
  to show annual declarations only and to leave change declarations out. Among filings whose type
  we have read, **6,120 of 24,583 annual declarations (25%)** sit in the „change" folder. Effects:
  - May share: 65.9% on the page, 62.9% when counted by document type;
  - the per-year „annual" series is a folder artefact. For 2020, current-roster filings show
    1,835 by folder and 3,244 by document.
  - Type is readable from 2020 only. 2017–2018 have no typed annual filing and 2019 has 336.
- **A5. „Магистрати: 5,579" is every name that filed since 2017**, not the bench. The bench is
  3,134. The two need different labels.
- **A6. The finder offers abolished courts as if they were open.** 182 court bodies = 178 with
  2025 workload + ВКС + ВАС + 2 specialised courts whose workload series ends in 2021.
- **A7. The map's #1 court is partly a denominator effect.** РС Омуртаг reads 89.05 cases per
  judge, on 13.7 person-months for 3 posts (a full year is 36). The next court is at 61.8. Two
  courts are below 60% of their post-months. Keep the figure, print the person-months.
- **A8. Name-only links.** The tiles link to `/person/<raw name>`.
  - Inspectorate lists: 13 of 38 names match no active person, and 1 matches more than one.
  - Company holders: 6 of 190 match more than one person, although every magistrate has an exact
    `person_role` reference we could link by.
- **A9. Scope gap not visible at the top.** „Съдебна власт" has no caseload for ВКС, ВАС or the
  prosecution, which takes 35% of the budget. Only a footnote says so.

### 2.3 Stale text

- Body count: 280 in the database; comments say 279 and 283.
- `vssReferenceData.ts` header: 59 EIKs, 1,642 contracts, €203.3M, 51 courts. Now 60, 1,670,
  €215.4M, 52. (The count readers see is derived and correct.)
- `VssPack` comments say fees cover a „double-digit share"; it was 8.2% in 2024 and is 8.7% in
  2026. `institutions.ts` hardcodes „около 87%" for courts plus prosecution; 2026 is 85.5%.
- `MagistrateHoldingsBrowseScreen` says 208 holders; it is 190.
- The bucket still holds old copies of `declarations.json` and `magistrate_holdings.json`. The app
  reads both from Postgres and sync excludes them, so they are frozen public files about named
  judges.

### 2.4 Checked and clean

- **Caseload, all 8 years:** tiers sum to totals; pending = start + filed − resolved; resolved =
  on merits + terminated; printed percentages and loads recompute.
- **Per-court load against caseload, all 8 years:** judges, person-months and cases agree within
  rounding (2021 differs by one judge, from half-posts).
- **Year to year:** opening stock differs from the previous closing stock by 3 to 333 cases. The
  ВСС restates it; worth a caption, not a fix.
- **Budget file, 2018–2025:** bodies sum to the total, revenue lines sum to revenue, and all years
  equal the sector tile's node.
- **Local against Cloud SQL:** procurement results are identical line for line; magistrate, body
  and court-load counts are equal. A1 is the only difference found.
- **Bucket against local:** `caseload.json`, `court_load.json`, `budget.json` and
  `sector_stats.json` are byte-identical.
- **Existing gates:** 36 of 36 pass in the justice, judicial-body and roster suites. The justice
  sweep cannot see D2, because its name pattern has no „колегия".

---

## 3. Target shape

```
/judiciary               hub (unscoped)
/judiciary/courts        #flow · #map · #workload · #tiers · #cost              (own year picker)
/judiciary/money         #budget · #bodies · #self-financing · #funds           (budget-year picker)
/judiciary/procurement   #spine · #competition · #categories · #contractors
                         · #top-contracts · #bodies                             (?pscope, ?universe)
/judiciary/magistrates   #companies (existing table) · #calendar · #lists       (no period)
/court/:bodyCode         unchanged
```

- Fragment ids are this set only. The registry test checks every `#fragment` a tile emits.
- `?universe=<vss|prosecution|supreme|courts|institutes>` on `/procurement` only, validated on
  read.
- Pages without a period control resolve an inbound `pscope` and show „без период".
- The caseload year control stays page-local: those tables are annual and lag the parliament
  scope.
- Tiles are moved, not forked.

### Head

- **Breadcrumb:** Управление › Сектори › Съдебна власт.
- **Deck:** „Колко струва правосъдието, колко дела минават през съдилищата и какво купува
  съдебната власт." (What justice costs, how many cases the courts handle, and what the judiciary
  buys.) `seoDescription` is a separate sentence.

| # | value | basis line | links to |
| --- | --- | --- | --- |
| 1 | **€762,0 млн.** | „приет бюджет за 2026 г., всички органи" | `/judiciary/money#budget` |
| 2 | **544 541 дела** | „постъпили през 2025 г.; свършени 99,9% от тях · без ВКС и ВАС" | `/judiciary/courts#flow` |
| 3 | **€663 на дело** | „бюджет на съдилищата ÷ свършени дела, 2025 · ×2,6 от 2018 г., ×1,9 след инфлация" | `/judiciary/courts#cost` |
| 4 | **€215,4 млн. поръчки** | „договори 2011–2026 · 31,8% с една оферта при 41,8% за останалите · броят оферти е известен за 56%" | `/judiciary/procurement?pscope=all` |

- `kpiNote`: the four use different bases and years and are never summed.
- KPI 1 must equal `sector_stats.json` `all.justice`.
- **Evidence rail:** the five busiest courts by cases per judge, each with its person-months (A7),
  linking to `/court/:bodyCode`. No people on the rail (D6).
- **Finder:** bodies (abolished ones labelled), magistrates through the existing person search,
  companies and contracts.

### Bands (4 / 4 / 4)

| band | tiles → destination |
| --- | --- |
| **Съдилищата** (the courts) | case flow → `/courts#flow`; workload map → `#map`; on time, by tier → `#tiers`; cost per case → `#cost` |
| **Парите** (the money) | budget by body → `/money#bodies`; self-financing → `#self-financing`; EU projects → `#funds`; what it buys → `/procurement?pscope=all#categories` |
| **Магистратите и контролът** (magistrates and oversight) | declared companies (count) → `/magistrates#companies`; when they file → `#calendar`; Inspectorate lists (count) → `#lists`; competition → `/procurement?pscope=all#competition` |

---

## 4. Tiers

### T0: corrections (ships and deploys alone)
1. **A1. DONE 2026-12-16.** `scripts/db/lib/magistrate_filing_facts.ts`, the `update-persons`
   publish list, the handler gate in `coverage.test.ts`, and an exact count gate in
   `magistrate_filing_assets.data.test.ts`.
2. **A2.** Teach `__write_judiciary.ts` the law's unit per year (thousand leva to 2025, thousand
   euro from 2026), add 2026, widen the `BGN`-only types. Regenerate `budget.json`.
3. **D2.** Roster entry; add „колегия" to the sweep pattern; regenerate
   `functions/generated/procurement_query.js` (the `?sector=judiciary` filter keeps the old
   roster until `deploy:db`).
4. Stale text (§2.3).

### T1: declarations by document type (A4, A5)
- Build the calendar from `magistrate_filing.kind = 'annual'`, from 2020 on.
- ⚠ That table covers current-roster names only (37,023 of 51,041 filings). Either state that
  population in the caption or extend the typed crawl. Never mix the two populations in one chart.
- Label 5,579 „имена, подавали от 2017 г. насам" and 3,134 „действащи магистрати".

### T2: hub blob
- `scripts/db/gen_judiciary/hub_stats.ts` → `data/judiciary/derived/hub_stats.json`. The scoped
  bucket sync excludes two named files under `judiciary/`, not the folder, so the path is
  publishable.
- Contents: the KPI pairs un-divided with years; bidder coverage; the ex-member national baseline
  from `national_competition(NULL, NULL)`; per-universe totals; rail; finder index; counts for the
  magistrates band.
- Inputs: `contracts`, `fund_projects`, `court_load`, `judicial_body*`, `magistrate*`, and the
  committed caseload, budget and HICP files.
- Register in `REFRESH_GENERATORS` with `bucketPath`. Chain slot: right after
  `db:load:judicial-bodies:pg` (step 39), the last input; that also follows
  `db:gen-sector-stats` (34), which KPI 1 must equal. Add the order pair.

### T3: hub, sub-pages and page layer, in ONE commit
- `src/lib/judiciaryPaths.ts` (import-free), `judiciaryRegistry.ts`, `judiciaryScenes.tsx`,
  `judiciaryHubFigures.ts`, `JudiciaryPageFrame`, the hub and three new screens;
  `MagistrateHoldingsBrowseScreen` grows into the magistrates page.
- Routes, prerender, both sitemap lists and an og image per page, in two languages. Add the hub to
  `HUB_SCREENS` in `hubHead.gates.test.ts`.
- Re-point inbound links: `UnitCostMethodologyScreen` (cost per case → `/judiciary/courts#cost`),
  `ai/render/links.ts`, `scripts/data_map/model.ts`, `scripts/llms/buildIndex.ts`, the `/court`
  prerender.
- The og capture anchors on `data-og="judiciary-caseload"`, which leaves the hub in this split.
- `/en` titles name the bodies in English. Compare runtime and prerendered `<title>`/`<h1>`.

### T4: courts page
Flow, map, workload, tiers and cost. Person-months in the map popup (A7), both multiples on the
cost tile (D4), and the scope sentence at the top (A9).

### T5: money and procurement pages
- Budget by body and by year, self-financing, ИСУН grants.
- Procurement over the roster with `?universe`, same-window competition with bidder coverage,
  contractors grouped by EIK, and the adjacent bodies as a labelled line (D3).

### T6: magistrates page and links (A8)
- Link holders through the `person_role` slug. Inspectorate names link only when exactly one
  magistrate record matches; otherwise plain text.
- Keep every existing caveat sentence. The lists stay verbatim.

### T7: reload, publish and shipping order
1. Add a `judiciary-hub-stats` post-step in `scripts/pipeline/registry/post_steps.ts`, following
   procurement, funds, judiciary and persons reloads. Name the blob's sync in `update-judiciary`
   and `process-watch-report`.
2. `bucket:sync:paths judiciary/derived/hub_stats.json budget/vss/budget.json`, then
   `db:check-generated`.
3. `deploy:db` (roster filter), `deploy`, `deploy:db`, `SKIP_PREDEPLOY=1 deploy`.
4. Delete the two frozen bucket objects (§2.3) by an explicit `gsutil rm`, with operator approval.

### T8: gates (last, separate) + `/audit-sectors` pass
- KPI 1 = `sector_stats` justice = node = `budget.json`, for the same latest year. Today's gate
  compares only the years both files share, which is how A2 stayed green.
- Budget bodies sum to the total for every year, and 2026 equals €762,033,000 (catches the unit).
- After a magistrates reload, `kind` and `real_estate_count_parsed` keep their fill rate.
- A read-only Cloud SQL probe of those two fill rates in the publish step. A1 was invisible
  because every data test pins local.
- Calendar counts re-derive from `kind`, and differ from the folder count (non-vacuity).
- KPI 4 and its baseline share one window; bidder coverage is present in the blob.
- No hub tile or rail renders a magistrate's name (D6).
- Every `?universe` and `#fragment` a tile emits is read by its destination.
- Break each gate once by hand and watch it fail.

---

## 5. Not in v1
- Prosecution, ВКС and ВАС caseload. They publish separate reports we do not ingest. This is the
  largest content gap, and the best candidate for v2.
- Budget execution (needs the ВСС's own execution reports).
- EU comparison of courts. Eurostat's public-order function also covers police and prisons, so it
  cannot stand in; the Council of Europe's CEPEJ data would need its own ingest.
- Moving `VssPack` off the awarder page (D5).
- Justice-ministry and prison procurement as its own page (€803.7M, D3).
