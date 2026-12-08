// Curated model for the public "Data map" diagram (/data/map).
//
// The diagram is GENERATED, not drawn: source groups reference watcher ids
// from scripts/watch/sources (label/url/cadence/freshness are pulled from the
// registry + state/watch at build time), and build_manifest.ts fails the
// build if a watcher source is missing from the grouping below — so a newly
// watched source must be placed on the map before it can ship.
//
// Node id convention: "src:<id>" | "ds:<id>" | "f:<id>".
// Tags drive the view chips (VIEWS below) — a node is visible in a view when
// it carries the view's tag.

export type Lang = { bg: string; en: string };

export type Origin = "state" | "eu" | "intl" | "community";

/**
 * A known operational caveat about a source — a CF-wall, a weak name-only
 * join, a historical/frozen register, and the like. Not a data-quality TODO
 * list: only caveats a reader of the served figures should actually know
 * about.
 */
export type SourceIssue = { label: Lang; note: Lang };

export interface SourceGroupDef {
  id: string;
  label: Lang;
  detail: Lang;
  desc: Lang;
  url: string;
  origin: Origin;
  /** Watcher source ids (scripts/watch/sources). Each id maps to exactly one group. */
  members: string[];
  /** Static inputs with no watcher (geo boundaries, one-off census files…). */
  extras?: { label: Lang; url: string }[];
  /** update-* skills that ingest this group — used to overlay live freshness
   *  from data-changes.json at runtime. */
  skills?: string[];
  tags: string[];
  /**
   * Intended to surface as a warning chip on /data/sources and/or
   * /data/map — not yet rendered by either as of this field's introduction.
   * See SourceIssue for what belongs here.
   */
  issue?: SourceIssue;
}

/**
 * Watcher sources that are deliberately NOT on the map, with the reason.
 *
 * The map's contract is "every node feeds something": `build_manifest` fails any
 * node with no edge, and edges only run source→dataset→feature. A watcher that
 * ingests NOTHING therefore has no honest place on it — putting it in a group
 * would claim it feeds that group's datasets, and giving it its own group would
 * require inventing a dataset node, on the one page whose entire purpose is to
 * show what data we actually hold.
 *
 * So such a source is listed here instead, and `build_manifest` exempts it from
 * the placement check — while still failing if it ALSO appears in a group, so
 * the two can never disagree.
 *
 * This list is meant to stay tiny, and it holds TWO kinds of entry — the
 * difference being whether the exemption is temporary:
 *
 *  - "no downstream YET" — the source is watched ahead of an ingest that does
 *    not exist yet. The moment one exists, delete the entry and place the
 *    source properly (the "also in a group" check will force the issue).
 *  - a MAINTENANCE probe — the source watches something already on the map and
 *    fires so an operator RE-RUNS a loader over data we already hold. It reads
 *    no publisher, so it has no origin, no url and nothing to ingest, and it
 *    will never acquire a dataset node. Deleting such an entry is not a
 *    milestone to wait for; the group it would otherwise join would claim a
 *    publisher we do not read.
 */
export const WATCH_ONLY_SOURCES: Record<string, string> = {
  person_link_overrides:
    "Repository-local maintenance trigger, not a publisher: hashes the audited " +
    "data/person/link_overrides.json registry so a changed identity decision queues " +
    "update-persons. Its person dataset and public surfaces are already represented on " +
    "the map; adding a source node would falsely claim an external origin.",
  rnfl_insolvency:
    "РНФЛ (личен фалит) went live 2026-08-03 EMPTY and has no list, search or " +
    "export endpoint — every read route is a lookup keyed by file number or a " +
    "personal identifier. Nothing is ingested, no table or loader exists, and " +
    "the source maps to no skill: a flip means an operator reads " +
    "docs/plans/rnfl-insolvency-v1.md §T2 and decides. Remove this entry when " +
    "T2/T3 build the aggregate indicator the plan describes.",
  // A MAINTENANCE probe, not an ingest — permanently exempt. It fetches nothing:
  // the window set is a pure function of the current year and the committed
  // elections.json, both already on the map (the procurement corpus rides
  // src:aop/src:eop, the election calendar src:cik). A flip means the per-scope
  // precomputes (119/122/123/124) no longer cover every window, so a `?pscope=`
  // option serves an EMPTY page until `db:load:procurement-scopes:pg:cloud` runs
  // — a re-derivation over data we already hold, which is exactly what has no
  // dataset node of its own. Placing it in a source group would assert that some
  // publisher emits it, and none does.
  procurement_scope_windows:
    "The Jan-1 / new-election scope rollover (cloud-deploy-speed-v1 §v2-g). " +
    "Ingests nothing and reads no publisher — it re-derives the window set from " +
    "the calendar and the committed src/data/json/elections.json, then names the " +
    "loader to re-run. Its downstream, the procurement corpus, is already on the " +
    "map under src:aop / src:eop; this source adds no data to it. Permanent — do " +
    "not remove this entry expecting a dataset to appear.",
  tender_document_route:
    "A CANARY on our own /api/db/tender-document route, not a publisher: it asks " +
    "whether the deployed function still turns a document id into a signed ЦАИС " +
    "download, and its signal is the error streak, not a flip. It ingests nothing " +
    "and feeds no dataset; the ЦАИС dossier corpus it guards is already on the map " +
    "under src:eop. Permanent — do not remove this entry expecting a dataset.",
};

/**
 * "bucket" — readers fetch JSON from the GCS tree at `path`.
 * "pg"     — readers hit /api/db/*; any data/ tree is a LOAD SOURCE, not
 *            something served, so `path` must be absent.
 * "both"   — a served JSON tree AND owned relations.
 */
export type DatasetServing = "bucket" | "pg" | "both";

export interface DatasetDef {
  id: string;
  label: Lang;
  detail: Lang;
  desc: Lang;
  /**
   * Where the JSON a reader actually fetches lives. It used to mean three
   * different things: that, OR a PG load source `isExcluded` deliberately never
   * uploads (ds:procurement, ds:funds and ds:opencalls each carried one), OR
   * nothing at all for PG-only datasets. So the map told a reader "the data is
   * at data/funds/" about a tree that is never published. `serving` is what
   * disambiguates it, and validateDatasetServing() enforces the pairing.
   */
  path?: string;
  /** What a reader actually fetches. */
  serving: DatasetServing;
  /**
   * The Postgres relations this node OWNS — required when `serving` is "pg" or
   * "both". Exactly one dataset may claim a given relation.
   */
  tables?: string[];
  tags: string[];
}

export interface FeatureDef {
  id: string;
  label: Lang;
  detail: Lang;
  desc: Lang;
  /** Internal route ("/budget") or absolute href for external surfaces. */
  route?: string;
  href?: string;
  tags: string[];
}

export interface ViewDef {
  id: string;
  label: Lang;
  tag: string | null; // null = everything
}

export interface TourDef {
  id: string;
  title: Lang;
  steps: { node: string; text: Lang }[];
}

/**
 * Maps the data paths the AI assistant reads (every `fetchData("...")` in
 * ai/, extracted by build_manifest.ts) to dataset nodes. First match wins;
 * `null` ignores the path (internal artifacts). Template expressions are
 * normalised to `{expr}` before matching, so per-election trees keep their
 * variable name (`/{election}/…` vs `/{cycle}/…`).
 *
 * The build FAILS on an unmatched path — adding a tool that reads a new
 * dataset forces a rule (and thereby an edge) here.
 */
/**
 * The same projection for corpora the assistant reads through an /api/db route rather
 * than a data path: a quoted route literal in ai/ (`fetchDb("zdoi-search", …)`) derives
 * that dataset's AI edge. Listed only where the route is the assistant's ONLY reader,
 * so the edge would otherwise be missing; a route no tool names any more drops its edge.
 */
export const AI_DB_ROUTE_RULES: { route: string; dataset: string }[] = [
  { route: "zdoi-search", dataset: "zdoi" },
  { route: "entity-appropriations", dataset: "budget" },
];

export const AI_PATH_RULES: { pattern: RegExp; dataset: string | null }[] = [
  { pattern: /^\/ai\//, dataset: null }, // internal eval artifacts
  // ⚠ BEFORE THE `{cycle}` RULE, AND THE ORDER IS THE WHOLE POINT. `ai/tools/presidential.ts`
  // reads `/${pvrCycle}/…`; had it named the variable `cycle` — the obvious name, and the one
  // local elections already use — every presidential read would have matched the rule below and
  // been attributed to the LOCAL corpus. The build fails on an UNMATCHED path and never on a
  // wrongly matched one, so that edge would have been silently false on the published map.
  { pattern: /^\/\{pvrCycle\}\//, dataset: "presidential" },
  {
    pattern: /^\/\d{4}_\d{2}_\d{2}_pvr\//,
    dataset: "presidential",
  },
  { pattern: /^\/\{cycle\}\//, dataset: "local" },
  { pattern: /^\/local_chmi_history/, dataset: "local" },
  { pattern: /^\/\{e(lection|\.name)?\}\//, dataset: "elections" },
  {
    // Integrity fixtures use a concrete parliamentary contest instead of a
    // template expression. Keep this narrow so a dated local-election path is
    // not silently credited to the national corpus.
    pattern:
      /^\/\d{4}_\d{2}_\d{2}\/(national_summary\.json|municipalities\/by\/)/,
    dataset: "elections",
  },
  { pattern: /^\/transitions\//, dataset: "elections" },
  { pattern: /^\/transitions_local\//, dataset: "local" },
  { pattern: /^\/transitions_prevote\//, dataset: "local" },
  { pattern: /^\/transitions_presidential\//, dataset: "elections" },
  { pattern: /^\/local_place_trends\//, dataset: "local" },
  { pattern: /^\/cluster_persistence/, dataset: "elections" },
  { pattern: /^\/canonical_parties/, dataset: "elections" },
  { pattern: /^\/regions\//, dataset: "elections" },
  { pattern: /^\/sections\//, dataset: "elections" },
  { pattern: /^\/problem_sections_stats/, dataset: "elections" },
  { pattern: /^\/parliament\/companies/, dataset: "connections" },
  { pattern: /^\/parliament\//, dataset: "parliament" },
  { pattern: /^\/officials\//, dataset: "officials" },
  { pattern: /^\/judiciary\//, dataset: "judiciary" },
  { pattern: /^\/defense\//, dataset: "defense" },
  { pattern: /^\/security\//, dataset: "security" },
  { pattern: /^\/transport\//, dataset: "transport" },
  { pattern: /^\/energy\//, dataset: "energy" },
  { pattern: /^\/fuel\.json/, dataset: "prices" }, // fuelPrices tool → consumption cost-of-living (EC Weekly Oil Bulletin)
  // /sector/environment reads waste.json (Eurostat recycling/per-capita indicators);
  // its other data rides existing datasets (air→localgov, funds→funds, procurement→
  // procurement, cofog→macro). Attribute the env indicator series to `indicators`,
  // mirroring the `/tourism/` → indicators rule.
  { pattern: /^\/environment\//, dataset: "indicators" },
  { pattern: /^\/administration\//, dataset: "administration" },
  { pattern: /^\/social\//, dataset: "social" }, // АСП benefits + Eurostat poverty (benefits.json, poverty_impact.json)
  { pattern: /^\/water\//, dataset: "water" },
  { pattern: /^\/culture\//, dataset: "culture" },
  { pattern: /^\/tourism\//, dataset: "indicators" }, // Eurostat tourism nights (visitors.json)
  // BEFORE the generic /budget/ rule: ai/tools/nzok.ts fetches six
  // /budget/nzok/*.json literals, and first-match-wins would otherwise credit
  // every one of them to ds:budget — the same mis-attribution the keep_eu edge
  // made, one tier down.
  { pattern: /^\/budget\/nzok\//, dataset: "health" },
  { pattern: /^\/budget\//, dataset: "budget" },
  { pattern: /^\/customs\//, dataset: "budget" },
  // macro_fdi must precede the generic `macro` rule below (first match wins),
  // otherwise /macro_fdi.json would be attributed to ds:macro.
  { pattern: /^\/macro_fdi/, dataset: "macro_fdi" },
  {
    pattern: /^\/(macro|macro_peers|cofog|governments|debt-emissions)/,
    dataset: "macro",
  },
  {
    pattern: /^\/(indicators|regional|landuse|schools|education)/,
    dataset: "indicators",
  },
  {
    // `council` is deliberately NOT here. The council corpus is served from
    // Postgres (migration 160/161) — /api/db/council-overview, -muni and
    // -resolution — so no served path under /council/ exists to classify. The
    // durable shard tree data/council/<code>/<YYYY>/<id>.json is still
    // committed, but as the LOADER'S INPUT rather than as anything a reader
    // fetches.
    pattern: /^\/(air|municipal_transparency|local_taxes)\//,
    dataset: "localgov",
  },
  { pattern: /^\/(census|grao_population)/, dataset: "demographics" },
  { pattern: /^\/prices\//, dataset: "prices" },
  { pattern: /^\/polls\//, dataset: "polls" },
  { pattern: /^\/procurement\//, dataset: "procurement" },
  { pattern: /^\/ngo\//, dataset: "ngo" },
  { pattern: /^\/funds\//, dataset: "funds" },
  { pattern: /^\/opencalls\//, dataset: "opencalls" },
  // The per-município "recent activity" feed (data/myarea/alerts/) is a derived
  // place-governance digest — built from council/procurement/funds/budget data
  // that already feed AI on their own edges. The model has no dataset→dataset
  // edge, so we attribute the AI fetch to the place-governance dataset.
  { pattern: /^\/myarea\//, dataset: "localgov" },
  { pattern: /^\/financing\//, dataset: "financing" },
  { pattern: /^\/(municipalities|settlements|ekatte)/, dataset: "geo" },
  { pattern: /^\/(maps\/|regions_map)/, dataset: "geo" },
];

export const SOURCE_GROUPS: SourceGroupDef[] = [
  {
    id: "water",
    label: { bg: "Води · ВиК сектор", en: "Water · ВиК sector" },
    detail: {
      bg: "поръчки и почистване на реки",
      en: "procurement & river cleaning",
    },
    desc: {
      bg: "Обществените поръчки на ВиК операторите — регионалните дружества, общинските оператори, концесията за София, Напоителни системи и язовирите — и договорите за почистване и корекция на речни корита и дерета, изведени от регистъра на обществените поръчки (АОП/ЦАИС ЕОП); плюс водният режим и достъпът до водни услуги по данни на НСИ.",
      en: "Public procurement of the water operators — the regional companies, the municipal operators, the Sofia concession, the irrigation enterprise and the dams — plus contracts for cleaning and regulating riverbeds, derived from the public-procurement register (АОП/ЦАИС ЕОП); and water rationing and access to water services from NSI.",
    },
    url: "https://www.vikholding.bg/",
    origin: "state",
    members: ["nsi_water_stats"],
    extras: [
      {
        label: {
          bg: "АОП/ЦАИС ЕОП — обществени поръчки",
          en: "АОП/ЦАИС ЕОП — public procurement",
        },
        url: "https://www.eop.bg/",
      },
      {
        label: {
          bg: "КЕВР — регулиране на ВиК",
          en: "КЕВР — water regulation",
        },
        url: "https://www.dker.bg/bg/vik.html",
      },
      {
        label: {
          bg: "НСИ — Статистика на водите (воден режим)",
          en: "NSI — Water statistics (rationing)",
        },
        url: "https://www.nsi.bg/bg/content/2603",
      },
    ],
    // The operator procurement and the riverbed artifact are regenerated from
    // the contracts corpus, so update-procurement is what moves them.
    skills: ["update-procurement"],
    tags: ["fiscal"],
  },
  {
    id: "cik",
    label: { bg: "ЦИК", en: "Central Election Commission" },
    detail: {
      bg: "протоколи и резултати по секции",
      en: "section-level protocols and results",
    },
    desc: {
      bg: "Протоколите на секционните комисии и официалните резултати от results.cik.bg — за всички парламентарни избори от 2005 г., местните от 2007 г. и президентските от 2001 г. насам.",
      en: "Section-commission protocols and official results from results.cik.bg — every parliamentary election since 2005, local elections since 2007 and presidential elections since 2001.",
    },
    url: "https://results.cik.bg/",
    origin: "state",
    // ⚠ TWO SOURCES, ONE NODE. The `desc` above has claimed „президентските от 2001 г. насам"
    // since T4; `cik_presidential` is what actually watches them, and it is a separate id
    // because `process-watch-report` couples every `cik_results` flip to a loader that reads
    // the PARLIAMENTARY candidate files (plan T7.2). Listing only the first attributed
    // presidential coverage to a source that does not produce it, and nothing gates that —
    // `layouts.test.ts` checks layout tags, not source-id coverage.
    members: ["cik_results", "cik_presidential"],
    skills: ["update-local-elections", "update-presidential-elections"],
    tags: ["elections", "local"],
    issue: {
      label: { bg: "Проверка за сигурност", en: "Bot challenge" },
      note: {
        bg: "results.cik.bg сервира Cloudflare проверка на всеки автоматичен клиент, затова обхождането минава през видим браузър. Пакетите със секционни CSV файлове не се свалят така — за местните избори 2023 г. адресът им дори връща 404 — и остават ръчна стъпка.",
        en: "results.cik.bg serves a Cloudflare challenge to every automated client, so the crawl runs through a visible browser. The section-level CSV bundles do not come down that way — for the 2023 local elections their URL returns a 404 outright — and stay a manual step.",
      },
    },
  },
  {
    id: "parliament",
    label: { bg: "Народно събрание", en: "National Assembly" },
    detail: {
      bg: "поименни гласувания и профили",
      en: "roll-call votes and MP profiles",
    },
    desc: {
      bg: "Поименните гласувания от пленарните заседания, съставите и биографиите на народните представители от parliament.bg.",
      en: "Roll-call votes from plenary sittings plus MP rosters and biographies from parliament.bg.",
    },
    url: "https://www.parliament.bg/",
    origin: "state",
    members: ["parliament_votes", "parliament_mps"],
    skills: ["update-rollcall", "parliament-scrape"],
    tags: ["parliament"],
    issue: {
      label: { bg: "Само поименните гласувания", en: "Roll-call votes only" },
      note: {
        bg: "Народното събрание публикува кой как е гласувал единствено за поименните гласувания; останалите вотове оставят само общия резултат. Затова присъствието и лоялността се броят върху поименните гласувания, а не върху всичко, което залата е гласувала.",
        en: "The National Assembly publishes who voted how only for roll-call votes; every other vote leaves nothing but the aggregate result. So attendance and loyalty are counted over the roll calls, not over everything the chamber voted on.",
      },
    },
  },
  {
    id: "dv",
    label: { bg: "Държавен вестник", en: "State Gazette" },
    detail: {
      bg: "закон за бюджета, приложения и ПМС",
      en: "budget law, annexes and decrees",
    },
    desc: {
      bg: "Обнародваният Закон за държавния бюджет с чл. 53 (трансфери към общините), Приложение III — инвестиционната програма по проекти — и Приложение № 2 към чл. 110 — поименните приоритетни проекти с национално финансиране (законите за 2025 и 2026 г.). Постановленията на Министерския съвет за одобряване на допълнителни разходи и трансфери се четат от ДВ по номер на материал, от 2021 г. насам. Официалният раздел на ДВ се следи ежедневно за обнародване на целия бюджетен пакет — ЗДБРБ, ЗБДОО и ЗБНЗОК, както и удължителните закони и техните ЗИД.",
      en: "The promulgated State Budget Law with Article 53 municipal transfers, Annex III — the per-project investment programme — and Annex 2 to Art. 110 — the named priority projects with national financing (the 2025 and 2026 laws). Council of Ministers decrees approving additional spending and transfers are read from the gazette by material number, from 2021 on. The gazette's official section is watched daily for the promulgation of the whole budget package — the state budget law, the social-security fund budget and the health-fund budget, plus the interim bridging laws and their amendments.",
    },
    url: "https://dv.parliament.bg/",
    origin: "state",
    members: ["budget_law", "dv_investment_annex", "dv_laws"],
    skills: ["update-budget"],
    tags: ["fiscal"],
  },
  {
    id: "zdoi",
    label: { bg: "Платформа за достъп до обществена информация", en: "Access-to-information platform" }, // prettier-ignore
    detail: {
      bg: "заявления по ЗДОИ и отговори",
      en: "ЗДОИ requests and answers",
    },
    desc: {
      bg: "Заявленията за достъп до обществена информация, подадени през pitay.government.bg — институцията, предметът, статусът и решението ѝ. Данните за заявителя не се съхраняват. Заявления, подадени по пощата, по имейл или на място, не са в платформата.",
      en: "Access-to-information requests filed through pitay.government.bg — the institution, the subject, the status and its decision. Nothing about the requester is stored. Requests filed by post, e-mail or in person are not on the platform.",
    },
    url: "https://pitay.government.bg/",
    origin: "state",
    members: ["zdoi_pitay"],
    skills: ["update-zdoi"],
    tags: ["fiscal"],
  },
  {
    id: "sp",
    label: { bg: "Сметна палата", en: "National Audit Office" },
    detail: {
      bg: "декларации и партийно финансиране",
      en: "asset declarations and party financing",
    },
    desc: {
      bg: "Имуществените декларации на депутати, магистрати, кметове и съветници от register.cacbg.bg, плюс отчетите за финансиране на партиите и предизборните кампании.",
      en: "Asset and interest declarations of MPs, officials, mayors and councillors from register.cacbg.bg, plus party and campaign financing reports.",
    },
    url: "https://register.cacbg.bg/",
    origin: "state",
    members: [
      "smetna_palata",
      "financing_reports",
      "erik_campaign_financing",
      "cacbg_declarations",
      "cacbg_officials",
      "cacbg_local",
    ],
    skills: ["update-connections", "update-officials", "update-financing"],
    tags: ["parliament", "elections", "local"],
    issue: {
      label: {
        bg: "Непроверени стойности",
        en: "Unvalidated values",
      },
      note: {
        bg: "Регистърът публикува това, което деклараторът сам е попълнил, без да го проверява — изгубена запетая прави стойността 100 до 1000 пъти по-висока. Такива случаи се търсят със скрипт и се поправят през ръчно водена таблица с изключения.",
        en: "The register publishes whatever the declarant typed, unvalidated — one lost separator makes a figure 100 to 1,000 times too high. Such cases are hunted with a script and corrected through a hand-kept override table.",
      },
    },
  },
  {
    id: "ofac",
    label: { bg: "OFAC (санкции)", en: "OFAC (sanctions)" },
    detail: {
      bg: "санкции срещу български лица",
      en: "sanctions on Bulgarian individuals",
    },
    desc: {
      bg: "Списъкът на санкционираните лица (SDN) на Министерството на финансите на САЩ — българските физически лица под Global Magnitsky, отразени като официален източник в обединения профил на лицето (/person).",
      en: "The U.S. Treasury OFAC Specially Designated Nationals (SDN) list — Bulgarian individuals under Global Magnitsky, cited on the unified person profile (/person).",
    },
    url: "https://sanctionssearch.ofac.treas.gov/",
    origin: "intl",
    members: ["ofac_sanctions"],
    skills: ["update-persons"],
    tags: ["parliament", "elections", "local"],
  },
  {
    id: "comdos",
    label: { bg: "Комисия по досиетата", en: "Dossier Commission" },
    detail: {
      bg: "принадлежност към Държавна сигурност",
      en: "affiliation to State Security",
    },
    desc: {
      bg: "Официалните решения на Комисията за разкриване на документите и обявяване на принадлежност на български граждани към Държавна сигурност и разузнавателните служби на БНА (comdos.bg) — установена принадлежност на заемали публична длъжност лица (народни представители, кметове, магистрати, банкери, медии). comdos.bg няма насипна емисия — само търсене по лице и решения; затова регистърът се курира ръчно от публикуваните решения и всяко лице се свързва само по стабилен идентификатор (депутатски mpId + рождена дата), за да не се посочи погрешно съименник. Отразени в обединения профил на лицето (/person).",
      en: "The official decisions of the Commission for Disclosure of Documents and Declaration of Affiliation of Bulgarian Citizens to State Security and the Intelligence Services of the BNA (comdos.bg) — established affiliation of public-office holders (MPs, mayors, magistrates, bankers, media). comdos.bg has no bulk feed — only a per-person search and решения — so the register is hand-curated from the published decisions, and every person attaches only via a stable disambiguator (the MP mpId + birth date) so no same-named person is wrongly implicated. Cited on the unified person profile (/person).",
    },
    url: "https://comdos.bg/",
    origin: "state",
    members: ["comdos_ds"],
    skills: ["update-persons"],
    tags: ["parliament", "elections", "local"],
    issue: {
      label: { bg: "Ръчно поддържан регистър", en: "Hand-curated register" },
      note: {
        bg: "Комисията няма масов експорт или API — само търсачка по отделно лице. Затова списъкът се води на ръка и всяко свързване с конкретен човек се проверява поотделно: да се назове грешен съименник е тежко обвинение.",
        en: "The Commission publishes no bulk export and no API — only a per-person search form. So the list is kept by hand and every attachment to a named individual is verified one at a time: naming the wrong same-named person is a grave accusation.",
      },
    },
  },
  {
    id: "regulators",
    label: {
      bg: "Регулаторни / независими органи",
      en: "Regulatory / independent bodies",
    },
    detail: {
      bg: "състави на независимите органи",
      en: "rosters of the independent bodies",
    },
    desc: {
      bg: "Курирани състави на независимите / регулаторни органи — Конституционен съд, Сметна палата, КФН, БНБ (Управителен съвет), СЕМ, КЗК и Омбудсман — слоят „кой решава“. Всяко място е публичен запис, свързан с обединения профил на лицето (/person) чрез депутатски идентификатор или потвърдено уникално име.",
      en: "Curated rosters of the independent / regulatory bodies — the Constitutional Court, Court of Audit, Financial Supervision Commission, BNB Governing Council, Council for Electronic Media, Competition Protection Commission and the Ombudsman — the 'who decides' layer, each seat a public record cited on the unified person profile (/person).",
    },
    url: "https://www.constcourt.bg/bg/composition",
    origin: "state",
    members: ["regulator_rosters"],
    skills: ["update-persons"],
    tags: ["parliament", "elections", "local"],
    issue: {
      label: { bg: "Няма общ източник", en: "No single feed" },
      note: {
        bg: "Всеки орган публикува състава си на собствения си сайт — общ регистър няма, затова списъкът се води на ръка. Автоматично се следи само съставът на Конституционния съд; смените в останалите органи излизат наяве при периодичен преглед.",
        en: "Each body publishes its own composition on its own site — there is no common register, so the list is kept by hand. Only the Constitutional Court's composition is watched automatically; changes at the other bodies surface on a periodic review.",
      },
    },
  },
  {
    id: "egov",
    label: { bg: "data.egov.bg", en: "data.egov.bg" },
    detail: {
      bg: "портал за отворени данни",
      en: "the national open-data portal",
    },
    desc: {
      bg: "Националният портал за отворени данни: обществени поръчки (АОП), Търговски регистър, касово изпълнение на бюджета, общински бюджети, резултати от матурите (ДЗИ) и от НВО в 7. клас (по училища — захранват /education и картоните /school), регистърът на институциите на МОН (ЕИК→EKATTE връзка, която локализира училищата и детските градини като възложители на поръчки), качество на въздуха (ИАОС) и пощенски кодове.",
      en: "The national open-data portal: public procurement (OCDS), the Commerce Registry, budget cash execution, municipal budgets, matura (ДЗИ) and 7th-grade НВО exam results by school (feeding /education and the /school report cards), the МОН institution register (the ЕИК→EKATTE crosswalk that geo-locates schools and kindergartens as procurement buyers), air quality and postcodes.",
    },
    url: "https://data.egov.bg/",
    origin: "state",
    members: [
      "egov_procurement",
      "egov_commerce",
      "egov_budget_execution",
      "egov_municipal_execution",
      "bgpost_postcodes",
      "indicators_mon_dzi",
      "indicators_mon_nvo",
      "mon_ri_register",
      "iaos_air_quality",
    ],
    skills: [
      "update-procurement",
      "update-connections",
      "update-budget",
      "update-indicators",
      "update-schools",
      "update-air-quality",
    ],
    tags: ["fiscal", "parliament", "indicators", "local"],
    issue: {
      label: { bg: "Блокиран извън България", en: "Blocked outside Bulgaria" },
      note: {
        bg: "Порталът отказва достъп от IP адреси извън България, а напоследък блокира и VPN доставчиците — включително български. Спира се целият портал наведнъж (десетина набора, от Търговския регистър до матурите) и не може да се открие нов период; блокадата е траела и по няколко седмици.",
        en: "The portal refuses IP addresses outside Bulgaria, and has progressively blocked VPN providers too — Bulgarian ones included. It goes down as a whole (a dozen datasets, from the Commerce Registry to the matura results) and no new period can be discovered while it is; outages have run for weeks.",
      },
    },
  },
  {
    id: "eop",
    label: { bg: "ЦАИС ЕОП", en: "CAIS EOP (e-procurement)" },
    detail: {
      bg: "пълна емисия отворени данни за поръчките",
      en: "the full procurement open-data feed",
    },
    desc: {
      bg: "Дневната емисия отворени данни на ЦАИС ЕОП (storage.eop.bg): договори (допълват OCDS емисията на АОП с ~900 малки възложители — предимно училища и детски градини — и са единственият източник за 2024–2025 г., които АОП не публикува в OCDS), поръчки (захранват тендер-СТАДИЙНИЯ корпус — прогнозна стойност, обособени позиции, статус — на /procurement/tenders + детайла /tenders/:унп, плюс място на изпълнение по NUTS за локализиране на възложителите) и OCDS обявления (адреси на страните).",
      en: "ЦАИС ЕОП's daily open-data feed (storage.eop.bg): contracts (supplement АОП's OCDS export with ~900 small buyers — mostly schools and kindergartens — and are the sole source for 2024–2025, which АОП doesn't publish in OCDS), tenders (drive the tender-STAGE corpus — estimated value, lots, status — on /procurement/tenders + the /tenders/:unp detail page, plus place-of-performance NUTS for buyer geo-location) and OCDS announcements (party addresses).",
    },
    url: "https://storage.eop.bg/",
    origin: "state",
    members: ["eop_procurement"],
    skills: ["update-procurement"],
    tags: ["fiscal"],
  },
  {
    id: "aop",
    label: { bg: "АОП — черен списък", en: "AOP debarment register" },
    detail: {
      bg: "регистър на отстранените изпълнители",
      en: "the debarred-suppliers register",
    },
    desc: {
      bg: "Регистърът „Стопански субекти с нарушения“ на Агенцията по обществени поръчки (www2.aop.bg) — лица с влязла в сила забрана да участват в обществени поръчки. Захранва маркера „в черен списък“ на оценката на риска. Отделен източник, обхождан директно от сайта на АОП, а не от data.egov.bg.",
      en: 'The Public Procurement Agency\'s "Стопански субекти с нарушения" register (www2.aop.bg) — operators barred from public procurement after a final ruling. Drives the "debarred" flag on the contract risk score. A separate source scraped directly from the АОП site, not data.egov.bg.',
    },
    url: "https://www2.aop.bg/stopanski-subekti/stopanski-subekti-s-narusheniya/",
    origin: "state",
    members: ["aop_debarred"],
    skills: ["update-procurement"],
    tags: ["fiscal"],
    issue: {
      label: { bg: "Много кратък списък", en: "A very short list" },
      note: {
        bg: "В регистъра стоят обикновено между един и пет субекта с влязла в сила забрана. Затова „не е в черния списък“ важи почти за всички изпълнители и само по себе си не казва нищо за тях.",
        en: "The register typically holds between one and five operators under a final ban at any time. So “not debarred” is true of almost every contractor and says nothing about them on its own.",
      },
    },
  },
  {
    id: "kzk",
    label: {
      bg: "КЗК — жалби и решения по ЗОП",
      en: "CPC procurement appeals & decisions",
    },
    detail: {
      bg: "регистрите на жалбите и на актовете пред КЗК",
      en: "the appeals and decisions registers",
    },
    desc: {
      bg: "Публичните електронни регистри на Комисията за защита на конкуренцията (reg.cpc.bg). Два регистъра: този на жалбите дава всяка жалба срещу обществена поръчка с нейния УНП и статус (спряно/приключено/…), а отделният регистър на актовете дава произнасянето по същество (уважена/отхвърлена) и решението по временната мярка. Двата се свързват по жалбоподател + ответник + година; жалбата се свързва точно към търга по УНП и показва „обжалвана“/„спряна“ на страницата на процедурата, а уважената жалба влиза в индекса за корупционен риск. Ръчни обхождания с браузър (изискват българска свързаност).",
      en: "The Competition Protection Commission's public registers (reg.cpc.bg). TWO arms: the complaints register gives every appeal against a public-procurement procedure with its УНП and status (suspended/concluded/…), and the separate decisions register gives the merits outcome (upheld/rejected) and the temporary-measure ruling. The two are joined on complainant + respondent + year; the appeal joins to the tender by exact УНП and drives the “under appeal” / “suspended” markers on the procedure page, while an upheld outcome feeds the contract corruption-risk index. Manual headed-browser crawls (need a Bulgarian connection).",
    },
    // The group covers TWO registers; `url` takes one, so it points at the intake
    // arm. The decisions register is
    // https://reg.cpc.bg/AllResolutions.aspx?dt=2&ot=2 — linked in full on
    // /data/sources (DataSources.tsx, `procurement_kzk_decisions_source`), whose
    // copy is the long-form twin of the `desc` above. Edit them together.
    url: "https://reg.cpc.bg/AllComplaints.aspx?dt=2",
    origin: "state",
    members: ["kzk_appeals", "kzk_decisions"],
    // Manual, headed-Playwright ingests — scripts/procurement/kzk_appeals.ts for the
    // intake arm (Step 1) and scripts/procurement/kzk_decisions.ts for the merits arm
    // (Step 1b). Not part of update-procurement's automated flow, but both arms are
    // owned by one skill, which the orchestrator invokes on either watcher flip.
    skills: ["update-kzk-appeals"],
    tags: ["fiscal"],
    issue: {
      label: { bg: "Два отделни регистъра", en: "Two separate registers" },
      note: {
        bg: "Регистърът на жалбите и регистърът на решенията се обхождат поотделно на ръка — веднъж се разсинхронизираха за 5 седмици незабелязано.",
        en: "The complaints register and the decisions register are crawled separately by hand — they once drifted out of sync for 5 weeks unnoticed.",
      },
    },
  },
  {
    id: "isun",
    label: { bg: "ИСУН 2020", en: "ISUN (EU funds register)" },
    detail: {
      bg: "бенефициенти и проекти по еврофондове",
      en: "EU-funds beneficiaries and projects",
    },
    desc: {
      bg: "Публичният регистър на еврофондовете — всички договори, бенефициенти и проекти по оперативните програми и ПВУ от 2020.eufunds.bg.",
      en: "The public EU-funds register — every contract, beneficiary and project across operational programmes and the RRF, from 2020.eufunds.bg.",
    },
    url: "https://2020.eufunds.bg/",
    origin: "state",
    members: ["isun_eu_funds", "isun_eu_funds_projects"],
    skills: ["update-funds"],
    tags: ["fiscal", "local"],
    issue: {
      label: {
        bg: "Блокира автоматични клиенти",
        en: "Blocks automated clients",
      },
      note: {
        bg: "Защитната стена пред портала отказва всеки Node клиент, каквито и хедъри да прати, и отделно отказва всяка заявка с Referer — минава само curl без Referer. Има и отделно ограничение по честота, което спира сваляния за часове.",
        en: "The firewall in front of the portal refuses every Node client whatever headers it sends, and separately refuses any request carrying a Referer — only curl with no Referer gets through. A separate rate limit also stalls downloads for hours at a time.",
      },
    },
  },
  {
    id: "opencalls",
    label: { bg: "Отворени процедури", en: "Open calls" },
    detail: {
      bg: "по какво може да се кандидатства сега",
      en: "what you can apply for right now",
    },
    desc: {
      // Its own entry rather than a member of `isun`, for the reason keep.eu is: the register is
      // DISJOINT from the awarded corpus. ИСУН's /Active listing and ДФЗ's indicative schedule
      // describe procedures that have not produced a contract yet, so no query over the
      // beneficiary/project corpus would ever return them — and „има ли програма за мен" is the
      // question most readers actually arrive with, which the awarded corpus cannot answer.
      bg: "Процедурите, по които все още може да се кандидатства — активните покани в ИСУН 2020 и проектите на насоки за обществено обсъждане, индикативния график на приемите по Стратегическия план на ДФ „Земеделие“, конкурсите на Агенцията за хората с увреждания, сроковете за кандидатстване, обявени от Агенцията по заетостта, и част от поканите по трансграничните програми (Interreg). Статусът не се съхранява: изчислява се при всяка заявка спрямо крайния срок, така че изтекла процедура не може да се покаже като отворена.",
      en: "The procedures you can still apply to — the live calls in ИСУН 2020 and the draft guidance out for public consultation, the indicative intake schedule under the ДФЗ CAP Strategic Plan, the grant competitions of the Agency for People with Disabilities, the application windows the Employment Agency announces, and part of the cross-border Interreg calls. Status is never stored: it is derived per request from the closing date, so an expired procedure cannot be shown as open.",
    },
    url: "https://eumis2020.government.bg/bg/s/Procedure/Active",
    origin: "state",
    members: [
      "isun_procedures",
      "sp2023_indicative",
      "interreg_calls",
      "ahu_calls",
    ],
    skills: ["update-open-calls"],
    tags: ["fiscal", "local"],
    issue: {
      label: { bg: "Непълно покритие", en: "Partial coverage" },
      note: {
        bg: "Шестте трансгранични програми се четат от сайтовете им; програма, която не отговаря при обхождането, се отчита като недостъпна, а не като „0 покани“. Агенцията по заетостта обявява повечето приеми без краен срок — те не влизат в регистъра.",
        en: "The six cross-border programmes are read from their own sites; a programme that does not answer during a crawl is counted as unreachable, never as „0 calls“. The Employment Agency announces most intakes with no closing date — those are not in the register.",
      },
    },
  },
  {
    id: "keep_eu",
    label: { bg: "keep.eu (INTERACT)", en: "keep.eu (INTERACT)" },
    detail: {
      bg: "трансгранични проекти по Interreg",
      en: "Interreg cross-border projects",
    },
    desc: {
      // Its own entry rather than a member of `isun`, because the whole point is
      // that the two corpora are disjoint: Interreg runs on Jems, not on ИСУН,
      // so no ИСУН query would ever return these — and since Interreg money is
      // cross-border by definition, the gap fell entirely on border
      // municipalities.
      bg: "Базата на INTERACT за програмите Interreg — проекти, партньорства и бюджети по трансграничното сътрудничество. Interreg не минава през ИСУН (управлява се на Jems), затова тези проекти липсват в останалата част от корпуса с европейски средства.",
      en: "INTERACT's database for the Interreg programmes — cross-border projects, partnerships and budgets. Interreg does not run through ИСУН (it is managed on Jems), which is why these projects are absent from the rest of the EU-funds corpus.",
    },
    url: "https://keep.eu/",
    // Not "state": INTERACT is the Interreg programmes' own coordination body,
    // an EU-level institution rather than a Bulgarian authority.
    origin: "eu",
    members: ["keep_eu_interreg"],
    skills: ["update-funds"],
    tags: ["fiscal", "local"],
    issue: {
      label: {
        bg: "Частично засичане на промени",
        en: "Partial change detection",
      },
      note: {
        bg: "Само 11 от 22-те програми публикуват дата на последно внасяне на данните, а keep.eu пренаписва цели програми наведнъж — затова „без промяна“ значи „никоя от единайсетте не е мръднала“, не „нищо не се е променило“. Заглавията са предимно на английски.",
        en: "Only 11 of the 22 programmes publish a data-import date, and keep.eu rewrites whole programmes at once — so “unchanged” means “none of the eleven moved”, not “nothing moved”. The titles are mostly English-only.",
      },
    },
  },
  {
    id: "dfz",
    label: { bg: "ДФ „Земеделие“", en: "State Fund Agriculture" },
    detail: {
      bg: "изплатени земеделски субсидии",
      en: "paid farm subsidies",
    },
    desc: {
      bg: "Разплащателната агенция по ОСП — всички изплатени субсидии (директни плащания, пазарни мерки и развитие на селските райони) по бенефициент, схема и област, публикувани на data.egov.bg.",
      en: "The CAP paying agency — every paid subsidy (direct payments, market measures and rural development) by beneficiary, scheme and region, published on data.egov.bg.",
    },
    url: "https://www.dfz.bg/",
    origin: "state",
    members: ["dfz_subsidies"],
    skills: ["update-agri"],
    tags: ["fiscal"],
    issue: {
      label: {
        bg: "Липсва ЕИК за новите години",
        en: "No company ID after 2023",
      },
      note: {
        bg: "Отвореният портал стига до финансова 2023 г.; 2024 и 2025 г. идват от интерактивния регистър СЕУ, който няма колона с ЕИК. Бенефициентите там се възстановяват по име спрямо по-старите години, така че част от тях остават несвързани с фирма.",
        en: "The open-data portal stops at financial year 2023; 2024 and 2025 come from the СЕУ interactive register, which carries no company-ID column. Beneficiaries there are recovered by name against the earlier years, so some stay unattached to a company.",
      },
    },
  },
  {
    id: "ec_fts",
    label: {
      bg: "ЕК — Система за финансова прозрачност",
      en: "EC Financial Transparency System",
    },
    detail: {
      bg: "получатели на пряко управлявани средства от ЕС",
      en: "recipients of directly-managed EU funds",
    },
    desc: {
      bg: "Годишните набори данни на Системата за финансова прозрачност (FTS) на Европейската комисия — получателите на пряко управляваните бюджетни средства на ЕС (Horizon, Erasmus, CERV, LIFE и др.), с флаг за НПО и ДДС номер. Захранва профила „Външно финансиране“ на организациите с нестопанска цел (допълва ИСУН, който покрива средствата при споделено управление).",
      en: "The European Commission's Financial Transparency System annual datasets — recipients of directly-managed EU budget funds (Horizon, Erasmus, CERV, LIFE, etc.), with an NGO flag and VAT number. Feeds the NGO 'external funding' profile (complements ISUN, which covers shared-management funds).",
    },
    url: "https://ec.europa.eu/budget/financial-transparency-system/",
    origin: "eu",
    members: ["ec_fts"],
    tags: ["fiscal"],
  },
  {
    id: "ministries",
    label: { bg: "Министерства и агенции", en: "Ministries and agencies" },
    detail: {
      bg: "МФ, НАП, Митници, НОИ, МРРБ, ИИСДА",
      en: "MoF, NRA, Customs, NSSI, NHIF, MRDPW, IISDA",
    },
    desc: {
      bg: "Отчети за изпълнението на програмните бюджети, месечните бюлетини на МФ (вкл. бюлетина „Държавен дълг“ — сигнал за нови еврооблигации), годишните отчети на НАП и Агенция „Митници“, фондовете на НОИ, бюджета и плащанията на НЗОК (болнична помощ, лекарства, единични цени на лекарства, отчетени дейности и цени на клинични пътеки по НРД), финансовите показатели на болниците (ЕЕОФ, МЗ), годишните приходи на частните болници от ГФО в Търговския регистър, общинските проекти в ИПОП (МРРБ) и регистрите на администрацията (ИИСДА).",
      en: "Programme-budget execution reports, MoF monthly bulletins (incl. the government-debt bulletin — the new-Eurobond signal), NRA and Customs annual reports, NSSI social-security funds, NHIF (НЗОК) budget + payments (hospital care, drugs, per-hospital drug unit prices, reported clinical-pathway activity and НРД pathway tariffs), the МЗ hospital financial indicators (ЕЕОФ), private-hospital annual revenue from ГФО in the Commerce Register, MRDPW's municipal project register (IPOP) and the state-administration registers (IISDA).",
    },
    url: "https://www.minfin.bg/",
    origin: "state",
    extras: [
      {
        label: {
          bg: "Търговски регистър — ГФО на частните болници (годишни приходи)",
          en: "Commerce Register — private-hospital annual accounts (ГФО revenue)",
        },
        url: "https://portal.registryagency.bg/",
      },
    ],
    members: [
      "minfin_mreports",
      "minfin_eurobond",
      "minfin_program_otchet",
      "mfa_program_otchet",
      "ministry_execution_reports",
      "customs_revenue",
      "customs_excise_register",
      "nap_annual",
      "nssi_b1",
      "nssi_yearbook",
      "kfn_pensions",
      "nzok_hospital_bmp",
      "nzok_drug_quarterly",
      "nzok_drug_unit_prices",
      "nzok_execution_b1",
      "nzok_activities",
      "nzok_nrd_tariffs",
      "mh_eeof_quarterly",
      "policy_baseline_local",
      "ipop_mrrb",
      "iisda_doklad",
      "iisda_mayors",
      "municipal_fiscal_due",
    ],
    skills: [
      "update-budget",
      "update-noi",
      "update-nzok",
      "update-macro",
      "update-municipal-contacts",
    ],
    tags: ["fiscal", "local"],
    issue: {
      label: { bg: "Ръчно сваляне", en: "Downloaded by hand" },
      note: {
        bg: "minfin.bg сервира интерактивна Cloudflare проверка на всеки автоматичен клиент, затова фискалният резерв, просрочията, касовото салдо и общинските финансови показатели се свалят на ръка или през архива на Wayback — а от края на 2024 г. и архивните копия са същата проверка. Тези редове могат да изостават с месеци.",
        en: "minfin.bg serves an interactive Cloudflare challenge to every automated client, so the fiscal reserve, arrears, cash balance and municipal financial indicators are downloaded by hand or read through the Wayback Machine — and from late 2024 even the archived captures are that same challenge. Those series can lag by months.",
      },
    },
  },
  {
    id: "municipalities",
    label: { bg: "Общински администрации", en: "Municipal administrations" },
    detail: {
      bg: "капиталови програми, протоколи, наредби",
      en: "capital programmes, minutes, ordinances",
    },
    desc: {
      bg: "Капиталовите програми на 26 областни града, протоколите с решения на общинските съвети и наредбите за местните данъци и такси — направо от сайтовете на общините.",
      en: "Capital programmes of 26 oblast-centre cities, municipal-council resolution minutes and local-tax ordinances — scraped directly from municipal websites.",
    },
    url: "https://www.namrb.org/",
    origin: "state",
    members: ["capital_programs", "council_minutes", "municipal_naredba"],
    skills: ["update-budget", "update-council-minutes", "update-local-taxes"],
    tags: ["local", "fiscal"],
    issue: {
      label: { bg: "Ограничения при обхождане", en: "Crawl throttling" },
      note: {
        bg: "Повтарящи се обхождания на протоколи биват блокирани от част от общинските сайтове; няколко капиталови бюджета изискват OCR стъпка преди парсване.",
        en: "Repeated council-minutes crawls get blocked by some municipal hosts; a few capital-budget documents need an OCR pass before parsing.",
      },
    },
  },
  {
    id: "nsi",
    label: { bg: "НСИ", en: "National Statistical Institute" },
    detail: {
      bg: "население, преброяване, територия",
      en: "population, census, land use",
    },
    desc: {
      bg: "Население по общини, естествен прираст и миграция, Преброяване 2021, балансът на територията и регионалните отворени данни (болнични легла, обща смъртност, ЧПИ, музеи).",
      en: "Municipal population, vital statistics and migration, Census 2021, the land-use balance and regional open data (hospital beds, crude death rate, FDI, museums).",
    },
    url: "https://www.nsi.bg/",
    origin: "state",
    members: [
      "indicators_nsi_pop",
      "indicators_nsi_vital",
      "nsi_landuse",
      "nsi_regional",
    ],
    extras: [
      {
        label: { bg: "Преброяване 2021", en: "Census 2021" },
        url: "https://census2021.bg/",
      },
      {
        label: { bg: "ЕКАТТЕ класификатор", en: "EKATTE classifier" },
        url: "https://www.nsi.bg/nrnm/ekatte/regions",
      },
    ],
    skills: [
      "update-indicators",
      "update-landuse",
      "update-regional",
      "update-census",
    ],
    tags: ["indicators"],
    issue: {
      label: { bg: "CF защита (частично)", en: "Cloudflare-walled (partial)" },
      note: {
        bg: "Регионалният браузър на НСИ е зад Cloudflare — същите показатели се изтеглят вместо това през Eurostat NUTS3 API.",
        en: "NSI's regional data browser sits behind Cloudflare — the same figures are pulled instead through the Eurostat NUTS3 API.",
      },
    },
  },
  {
    id: "az",
    label: { bg: "Агенция по заетостта", en: "Employment Agency" },
    detail: {
      bg: "регистрирана безработица по общини",
      en: "registered unemployment by municipality",
    },
    desc: {
      bg: "Годишните таблици за регистрирана и продължителна безработица по общини от az.government.bg.",
      en: "Annual registered and long-term unemployment tables by municipality from az.government.bg.",
    },
    url: "https://www.az.government.bg/stats/4/",
    origin: "state",
    members: ["indicators_az"],
    skills: ["update-indicators", "update-regional"],
    tags: ["indicators"],
  },
  {
    id: "grao",
    label: { bg: "ГРАО", en: "Civil Registration (GRAO)" },
    detail: {
      bg: "адресна регистрация по населени места",
      en: "address registration by settlement",
    },
    desc: {
      bg: "Тримесечните таблици „по постоянен и настоящ адрес“ за всяко населено място — независим от НСИ поглед върху населението.",
      en: "Quarterly permanent/current address tables for every settlement — a population view independent of the statistics institute.",
    },
    url: "https://www.grao.bg/tables.html",
    origin: "state",
    members: ["grao"],
    skills: ["update-grao"],
    tags: ["indicators"],
    issue: {
      label: {
        bg: "Адресни регистрации, не жители",
        en: "Addresses, not residents",
      },
      note: {
        bg: "Таблицата брои хора с адресна регистрация, а не реално живеещи. Разликата между постоянен и настоящ адрес е сама по себе си показателна — селата с многократно повече постоянни от настоящи регистрации. Файлът няма кодове по ЕКАТТЕ и населените места се свързват по име.",
        en: "The table counts people with an address registration, not people living there. The gap between permanent and current address is itself the signal — villages with many times more permanent than current registrations. The file carries no EKATTE codes, so settlements are matched by name.",
      },
    },
  },
  {
    id: "eurostat",
    label: { bg: "Евростат и ЕК", en: "Eurostat and the EC" },
    detail: {
      bg: "макро, регионални и ЕС серии",
      en: "macro, regional and EU series",
    },
    desc: {
      bg: "Тримесечни и годишни серии: БВП, инфлация, СИЛК неравенство, COFOG разходи, COICOP потребление, ценови равнища на храните (PLI, за /consumption/eu), NUTS 3 регионални данни и бюджетът на ЕС по държави. Плюс проучванията Евробарометър на Европейската комисия за доверие в институциите (национално правителство, парламент, ЕС) — зад тайла „Доверие в правителството“ на /indicators.",
      en: "Quarterly and annual series: GDP, inflation, SILC inequality, COFOG spending, COICOP consumption, food price level indices (PLI, for /consumption/eu), NUTS 3 regional data and the EU budget per member state. Plus the European Commission's Eurobarometer surveys of institutional trust (national government, parliament, EU) — behind the 'trust in government' tile on /indicators.",
    },
    url: "https://ec.europa.eu/eurostat/",
    origin: "eu",
    members: [
      "eurostat",
      "eurostat_policy",
      "eurostat_regional",
      "eurostat_tourism",
      "eurostat_tourism_annual",
      "eurostat_env",
      "eurostat_food_pli",
      "ec_budget_per_ms",
      "eurobarometer",
    ],
    skills: ["update-macro", "update-regional", "update-budget"],
    tags: ["indicators", "fiscal", "prices"],
  },
  {
    id: "eu_policy_anchors",
    label: {
      bg: "ЕС, НАТО, МВФ — политики",
      en: "EU, NATO, IMF policy anchors",
    },
    detail: {
      bg: "данъчни ставки в ЕС, отбрана, прогноза на ЕК, ДДС несъбираемост, МВФ",
      en: "EU tax rates, defence shares, EC forecast, VAT gap, IMF",
    },
    desc: {
      bg: "Котвите на данъчния симулатор: ставките в държавите от ЕС зад сравнителите „Като в…“ по отделните лостове и зад бутоните за избор на цяла държава (PwC Worldwide Tax Summaries за ДДС/ДДФЛ/корпоративен; Tax Foundation за акцизите на горива и цигари и ЕК TEDB за спиртните напитки и виното; базите на ОИСР за данъците и за семейството за праговете, необлагаемите минимуми и платения отпуск зад лостовете за необлагаем минимум/скоби/майчинство), дяловете за отбрана от компендиума на НАТО, прогнозата на ЕК за България, върху която стъпва 5-годишната проекция на салдото и дълга, плюс котвите на динамичния (поведенчески) режим — докладът на ЕК за несъбраното ДДС и МВФ изданията зад фискалните мултипликатори. Котвите за хазарта (GGR) и виното са по данни на бранша и НАП. Стойностите живеят като константи с източници в кода на симулатора и се обновяват ръчно при сигнал от наблюдателя.",
      en: "The tax simulator's anchors: EU member-state rates behind both the per-lever \"Like in…\" comparators and the whole-country quick-select profiles (PwC Worldwide Tax Summaries for VAT/PIT/corporate; Tax Foundation for fuel & cigarette excises and the EC TEDB for spirits/wine; the OECD Tax & Family databases for the income-threshold, allowance and paid-leave inputs behind the tax-free-minimum/bracket/maternity levers), defence shares from the NATO expenditure compendium, the EC forecast for Bulgaria that the 5-year balance/debt projection is built on, plus the dynamic (behavioral) mode's anchors — the EC VAT gap report and the IMF vintages behind the fiscal multipliers. The gambling (GGR) and wine bases are industry/НАП-reported. The values live as sourced constants in the simulator code and are updated manually when the watcher flags a change.",
    },
    url: "https://taxsummaries.pwc.com/quick-charts/value-added-tax-vat-rates",
    origin: "intl",
    members: [
      "eu_tax_rates",
      "eu_excise_rates",
      "eu_alcohol_excise",
      "oecd_pit_params",
      "oecd_family_leave",
      "nato_defence",
      "ec_forecast_bg",
      "ec_vat_gap",
      "imf_weo_bg",
    ],
    skills: [],
    tags: ["fiscal"],
  },
  {
    id: "bg_fiscal_anchors",
    label: { bg: "Фискални котви (БГ)", en: "BG fiscal anchors" },
    detail: {
      bg: "НСИ EDP нотификация, Фискален съвет, АПИ пътни такси",
      en: "НСИ EDP notification, Fiscal Council, АПИ road charges",
    },
    desc: {
      bg: "Българските котви на данъчния симулатор: EDP нотификацията на НСИ (дефицит/дълг/БВП — началната точка на 5-годишната проекция), публикациите на Фискалния съвет, срещу които симулаторът сверява оценките си (включително калибрацията на дивидентния лост в динамичния режим), и годишните приходи от пътни такси на АПИ (винетки + тол — базата на лоста за пътни такси). Всички водят до ръчна редакция на константи с източници в кода.",
      en: "The tax simulator's Bulgarian anchors: the НСИ EDP notification (deficit/debt/GDP — the starting point of the 5-year projection), the Fiscal Council publications the simulator benchmarks against (including the dividend lever's calibration in dynamic mode), and АПИ's annual road-charge revenue (vignettes + toll — the base of the road-charge lever). All map to manual edits of sourced constants in code.",
    },
    url: "https://www.nsi.bg/bg/content/2432/",
    origin: "state",
    members: ["nsi_edp", "fiscal_council_bg", "api_road_charges"],
    skills: [],
    tags: ["fiscal"],
  },
  {
    id: "intl",
    label: { bg: "Международни индекси", en: "International indices" },
    detail: {
      bg: "Световна банка WGI, Transparency CPI",
      en: "World Bank WGI, Transparency CPI",
    },
    desc: {
      bg: "Индикаторите за управление на Световната банка (шест измерения) и Индексът за възприятие на корупцията на Transparency International.",
      en: "The World Bank's Worldwide Governance Indicators (six dimensions) and Transparency International's Corruption Perceptions Index.",
    },
    url: "https://databank.worldbank.org/source/worldwide-governance-indicators",
    origin: "intl",
    members: ["worldbank_wgi", "transparency_cpi"],
    skills: ["update-macro"],
    tags: ["indicators"],
  },
  {
    id: "bnb",
    label: { bg: "БНБ", en: "Bulgarian National Bank" },
    detail: {
      bg: "аукциони на ДЦК, месечни ПЧИ",
      en: "ДЦК auctions, monthly FDI",
    },
    desc: {
      bg: "Резултатите от аукционите за държавни ценни книжа (вътрешният държавен дълг и доходността по емисиите) и месечните потоци на преките чуждестранни инвестиции по платежния баланс (РПБ6) — общо, дялов капитал, реинвестирана печалба и дългови инструменти.",
      en: "Government securities auction results (domestic sovereign debt issuance and yields) and monthly foreign-direct-investment flows from the balance of payments (BPM6) — total, equity, reinvested earnings and debt instruments.",
    },
    url: "https://www.bnb.bg/Statistics/StExternalSector/index.htm",
    origin: "state",
    members: ["bnb_auctions", "bnb_fdi"],
    skills: ["update-macro"],
    tags: ["fiscal", "indicators"],
  },
  {
    id: "kzp",
    label: { bg: "КЗП „Колко струва“", en: "CPC price monitor" },
    detail: {
      bg: "1,45 млн. цени дневно от 207 вериги",
      en: "1.45M daily prices from 207 chains",
    },
    desc: {
      bg: "Дневният отворен файл на kolkostruva.bg — индивидуалните цени на 101 продукта от потребителската кошница във всички големи търговски вериги, от въвеждането на еврото насам.",
      en: "The daily open-data file from kolkostruva.bg — individual prices for the 101-product consumer basket across all major retail chains, since euro adoption.",
    },
    url: "https://kolkostruva.bg/opendata",
    origin: "state",
    members: ["kzp_prices"],
    skills: ["update-prices"],
    tags: ["prices"],
    issue: {
      label: {
        bg: "Кратък прозорец на публикуване",
        en: "Short publication window",
      },
      note: {
        bg: "Порталът предлага само последните около 14 дни. Пропуснат ден не може да се навакса от източника — историята оцелява само защото я архивираме сами при всяко сваляне.",
        en: "The portal offers only the last ~14 days. A missed day cannot be recovered from the source — the history survives only because we archive each download ourselves.",
      },
    },
  },
  {
    id: "oil_bulletin",
    label: { bg: "ЕК — Седмичен нефтен бюлетин", en: "EC Weekly Oil Bulletin" },
    detail: {
      bg: "цени на горивата BG спрямо ЕС и съседите",
      en: "BG vs EU & neighbour fuel prices",
    },
    desc: {
      bg: "Консолидираната история на потребителските цени на горивата (бензин А95 и дизел, с ДДС) — България спрямо средното за ЕС и съседните държави (Румъния, Гърция, Унгария, Хърватия), седмично от 2005 г. Захранва страницата „Горива“ (/consumption/fuel) в изгледа „Потребление“.",
      en: "The consolidated history of consumer fuel prices (petrol 95 & diesel, incl. VAT) — Bulgaria vs the EU average and its neighbours (Romania, Greece, Hungary, Croatia), weekly since 2005. Powers the Fuel page (/consumption/fuel) in the Consumption view.",
    },
    url: "https://energy.ec.europa.eu/data-and-analysis/weekly-oil-bulletin_en",
    origin: "eu",
    members: ["ec_oil_bulletin"],
    tags: ["prices"],
  },
  {
    id: "tibg",
    label: {
      bg: "Прозрачност без граници",
      en: "Transparency International BG",
    },
    detail: {
      bg: "индекс на местния интегритет (LISI)",
      en: "Local Integrity System Index (LISI)",
    },
    desc: {
      bg: "Годишният Индекс на местната система за почтеност — композитна оценка за прозрачност на 27-те областни центъра.",
      en: "The annual Local Integrity System Index — a composite transparency score for the 27 oblast-centre municipalities.",
    },
    url: "https://lisi.transparency.bg/",
    origin: "intl",
    members: ["ti_bg_lisi"],
    skills: ["update-transparency-lisi"],
    tags: ["local"],
    issue: {
      label: {
        bg: "Ръчно пренасяни стойности",
        en: "Hand-transcribed figures",
      },
      note: {
        bg: "Индекс на неправителствена организация, а не официален регистър. Таблото е приложение, от което 27-те оценки се пренасят на ръка след всяко ново издание.",
        en: "An index published by a non-governmental organisation, not an official register. The dashboard is an app from which the 27 scores are transcribed by hand after each new edition.",
      },
    },
  },
  {
    id: "vss",
    label: { bg: "ВСС · съдебна статистика", en: "ВСС · court statistics" },
    detail: {
      bg: "движение на делата и натовареност",
      en: "case movement and workload",
    },
    desc: {
      bg: "Годишните „Обобщени статистически таблици за дейността на съдилищата“ на Висшия съдебен съвет — постъпили, свършени и висящи дела, срокове и натовареност на съдиите, по съдебен ред (Приложение № 1) и по конкретен съд за картата на натовареността (Приложение № 2). Публикуват се само като PDF. Плюс регистъра на имуществените декларации на магистратите и списъците на ИВСС за неизрядни декларации, както и декларираните от магистрати дружества (целият състав, кръстосан с поръчките и с политици през общи управители). Забележка: регистърът на ИВСС се публикува на гол IP адрес по нешифрован HTTP (без TLS), затова обхождането му се прави от доверена мрежа и всяка промяна в имената се преглежда ръчно преди публикуване.",
      en: "The Supreme Judicial Council's annual summary statistical tables on the activity of the courts — cases filed, resolved and pending, delays and judges' workload, by court tier (Приложение № 1) and by individual court for the per-court workload map (Приложение № 2). Published as PDFs only. Plus the magistrates' asset-declaration register and the Inspectorate's non-compliance lists, and the companies magistrates declare (the full roster, cross-linked to procurement and — through shared officers — to politicians). Note: the Inspectorate's register is served from a bare IP over unencrypted HTTP (no TLS), so the crawl is run from a trusted network and every change to the named individuals is reviewed by hand before publication.",
    },
    url: "https://vss.justice.bg/page/view/1082",
    origin: "state",
    members: ["vss_court_statistics", "ivss_declarations"],
    skills: ["update-judiciary"],
    tags: ["fiscal"],
    issue: {
      label: { bg: "Незащитена връзка", en: "Unencrypted transport" },
      note: {
        bg: "Регистърът на ИВСС се обхожда по нешифрован HTTP от доверена мрежа; всяка промяна в имената се преглежда на ръка преди публикуване.",
        en: "The Inspectorate's register is crawled over unencrypted HTTP from a trusted network; every change to named individuals is reviewed by hand before publishing.",
      },
    },
  },
  {
    id: "defense",
    label: { bg: "НАТО · МО · МИ · отбрана", en: "NATO · МО · МИ · defense" },
    detail: {
      bg: "разходи, износ, готовност",
      en: "spending, exports, readiness",
    },
    desc: {
      bg: "Данни за отбраната от три източника: годишният доклад на НАТО „Defence Expenditure of NATO Countries“ (дял от БВП и разпределението техника/личен състав), годишният доклад на Министерството на икономиката за износа на отбранителна продукция, и докладът за състоянието на отбраната на МО (готовност, личен състав). Публикуват се само като PDF; поддържат се като малки .json файлове в data/defense/. Придобиването на F-16/Stryker е по US FMS и не е в регистъра на поръчките.",
      en: "Defence data from three sources: NATO's annual Defence Expenditure of NATO Countries (share of GDP and the equipment/personnel split), the Ministry of Economy's annual arms-export control report, and the МО state-of-defence report (readiness, personnel). Published as PDFs only; maintained as small .json files under data/defense/. F-16/Stryker acquisition is via US FMS and not in the procurement register.",
    },
    url: "https://www.nato.int/cps/en/natohq/news_216897.htm",
    origin: "state",
    members: ["nato_defexp", "mod_defense_report", "moe_arms_exports"],
    skills: ["update-defense"],
    tags: ["fiscal", "indicators"],
    issue: {
      label: { bg: "Отчет през огледало", en: "Report read through a mirror" },
      note: {
        bg: "Годишният отчет на Министерството на икономиката за износа на продукти, свързани с отбраната, се следи през националните доклади на SIPRI — сайтът на министерството блокира автоматични клиенти.",
        en: "The Ministry of Economy's annual report on the export of defence-related products is tracked through SIPRI's national reports — the ministry's own site blocks automated clients.",
      },
    },
  },
  {
    id: "energy",
    label: { bg: "Ember · Eurostat · GEM · енергетика", en: "Ember · Eurostat · GEM · energy" }, // prettier-ignore
    detail: {
      bg: "производство, цени, централи",
      en: "generation, prices, plants",
    },
    desc: {
      bg: "Физическата картина на енергетиката до парите: производственият микс на тока (ядрена, въглища, ВЕИ), нетният износ и въглеродният интензитет от Ember (Yearly Electricity Data, CC BY 4.0), цените на тока и природния газ за домакинствата спрямо ЕС и съседите от Eurostat (nrg_pc_204 и nrg_pc_202 — за страниците /consumption/electricity и /consumption/gas), и регистър на електроцентралите (мощност и собственост) — куриран от Global Energy Monitor. Поддържат се като .json в data/energy/. Обществените поръчки на групата на БЕХ идват от корпуса на договорите, не оттук.",
      en: "The physical picture of energy beside the money: the electricity generation mix (nuclear, coal, renewables), net exports and carbon intensity from Ember (Yearly Electricity Data, CC BY 4.0), the household electricity AND natural-gas prices vs the EU and neighbours from Eurostat (nrg_pc_204 and nrg_pc_202 — powering /consumption/electricity and /consumption/gas), and a power-plant registry (capacity and ownership) curated from Global Energy Monitor. Maintained as .json under data/energy/. The БЕХ group's procurement comes from the contracts corpus, not here.",
    },
    url: "https://ember-energy.org/data/",
    origin: "intl",
    members: ["ember_generation", "eurostat_energy_prices"],
    skills: ["update-energy"],
    tags: ["indicators", "prices"],
  },
  {
    id: "security",
    label: { bg: "Eurostat · МВР · пътна безопасност", en: "Eurostat · МВР · road safety" }, // prettier-ignore
    detail: {
      bg: "жертви на пътя (изход)",
      en: "road deaths (outcome)",
    },
    desc: {
      bg: "Изходният слой до парите на МВР: националните жертви на пътя по години от Eurostat (sdg_11_40) — изходът, който Пътна полиция (КАТ) и покупката на патрулни автомобили трябва да подобрят (708 връх 2015 → 478 през 2024, −32%). Поддържа се като малък .json в data/security/. Обществените поръчки на групата на МВР (~75 структури, ~€1.9 млрд.) идват от корпуса на договорите, не оттук; разсейката разход-срещу-престъпност преизползва data/regional.json.",
      en: "The outcome layer beside МВР's money: national road-traffic deaths by year from Eurostat (sdg_11_40) — the outcome the traffic police (КАТ) and patrol-car procurement are meant to improve (708 peak 2015 → 478 in 2024, −32%). Maintained as a small .json under data/security/. The МВР group's procurement (~75 units, ~€1.9bn) comes from the contracts corpus, not here; the spend-vs-crime scatter reuses data/regional.json.",
    },
    url: "https://ec.europa.eu/eurostat/databrowser/view/sdg_11_40/default/table",
    origin: "intl",
    members: ["eurostat_road_safety"],
    skills: [],
    tags: ["indicators"],
  },
  {
    id: "transport",
    label: { bg: "Eurostat · железници · субсидия", en: "Eurostat · rail · subsidy" }, // prettier-ignore
    detail: {
      bg: "жп пътници (знаменател)",
      en: "rail passengers (denominator)",
    },
    desc: {
      bg: "Данните за железопътната субсидия до парите на транспорта: жп пътниците от Eurostat (rail_pa_total) — знаменателят на „субсидия на пътник“ — сдвоени с държавната субсидия за БДЖ/НКЖИ от Закона за държавния бюджет (data/transport/). Субсидията се парсва от вече кешираните ЗДБ HTML файлове (rides the budget_law watcher). Обществените поръчки на транспортната група идват от корпуса на договорите, не оттук.",
      en: "The rail-subsidy data beside the transport money: rail passengers from Eurostat (rail_pa_total) — the denominator of 'subsidy per passenger' — paired with the state subsidy to БДЖ/НКЖИ from the State Budget Law (data/transport/). The subsidy is parsed from the already-cached ЗДБ HTML (rides the budget_law watcher). The transport group's procurement comes from the contracts corpus, not here.",
    },
    url: "https://ec.europa.eu/eurostat/databrowser/view/rail_pa_total/default/table",
    origin: "intl",
    members: ["eurostat_rail"],
    skills: [],
    tags: ["indicators"],
  },
  {
    id: "vaccines",
    label: { bg: "НЗИС · ИАЛ · НЦЗПБ · ваксини", en: "НЗИС · IAL · NCIPD · vaccines" }, // prettier-ignore
    detail: {
      bg: "записани ваксини, недостиг, грип",
      en: "shots recorded, shortage, flu",
    },
    desc: {
      bg: "Ваксините срещу грип: записаните ваксини по месец, област, възраст и ваксина от информационното приложение на НЗИС и дневния брояч на his.bg, седмичният списък за недостиг на ИАЛ (СЕСПА), седмичната заболяемост и вирусологията на НЦЗПБ и вносът на ваксини и обхватът 65+ от Евростат. Обявените количества по сезон са ръчно подбрани, с източник на всяко число.",
      en: "The flu vaccines: shots recorded by month, oblast, age and vaccine from the НЗИС info-app and the his.bg daily counter, the IAL weekly shortage list (СЕСПА), NCIPD weekly incidence and virology, and Eurostat vaccine imports and 65+ coverage. The announced doses per season are curated, with a source on every figure.",
    },
    url: "https://his.bg/",
    origin: "state",
    members: [
      "his_immunizations_daily",
      "his_immunization_app",
      "ial_shortage_list",
      "ncipd_flu_weekly",
      "eurostat_vaccine_trade",
      "eurostat_flu_coverage",
    ],
    skills: [],
    tags: ["fiscal"],
  },
  {
    id: "administration",
    label: { bg: "ИИСДА · Eurostat · администрация", en: "IISDA · Eurostat · administration" }, // prettier-ignore
    detail: {
      bg: "щат, услуги, е-управление",
      en: "workforce, services, e-gov",
    },
    desc: {
      bg: "Държавната администрация като институция: административните услуги от Административния регистър (ИИСДА, ~2 668 услуги), използването на електронно управление спрямо ЕС от Eurostat (isoc_ciegi_ac), дигиталните умения на гражданите (isoc_sk_dskl_i21) и показателите за административно обслужване от годишния Доклад за състоянието на администрацията. Численост, структури и разход идват от Доклада (personnel.json) и COFOG.",
      en: "The state administration as an institution: the administrative-services register (IISDA, ~2,668 services), e-government use vs the EU from Eurostat (isoc_ciegi_ac), citizen digital skills (isoc_sk_dskl_i21), and the service-quality metrics from the annual Report on the State of the Administration. Headcount, structures and cost come from the Report (personnel.json) and COFOG.",
    },
    url: "https://iisda.government.bg/",
    origin: "state",
    members: ["iisda_services", "eurostat_egov", "eurostat_digital_skills"],
    skills: ["update-administration"],
    tags: ["fiscal", "indicators"],
    issue: {
      label: { bg: "Регистър без API", en: "A register with no API" },
      note: {
        bg: "ИИСДА няма отворен интерфейс — каталогът на административните услуги се вади от страницата за листване на регистъра. Броят е на регистрирани услуги, не на реално заявени или дигитализирани.",
        en: "ИИСДА exposes no open interface — the catalogue of administrative services is read off the register's own paging screen. The count is of services on the register, not of services actually requested or digitised.",
      },
    },
  },
  {
    id: "social",
    label: { bg: "АСП · МТСП · Eurostat", en: "АСП · МТСП · Eurostat" },
    detail: {
      bg: "помощи, бюджет по вид, бедност",
      en: "benefits, budget by type, poverty",
    },
    desc: {
      bg: "Социалното подпомагане: помощите, които Агенцията за социално подпомагане (АСП) плаща на домакинствата — детски надбавки, помощи за хора с увреждания, целева помощ за отопление, ГМД (национално/годишно, от годишния отчет на АСП), бюджетът на МТСП по вид помощ (Закон за държавния бюджет) и ефектът на трансферите върху бедността спрямо ЕС (Eurostat ilc_li10/ilc_li02). Пенсиите (НОИ) са отделен източник.",
      en: "Social assistance: the benefits the Agency for Social Assistance (АСП) pays households — child allowances, disability support, targeted heating aid, guaranteed minimum income (national/annual, from the АСП annual report), the МТСП budget by benefit type (State Budget Law), and the poverty-reduction effect of transfers vs the EU (Eurostat ilc_li10/ilc_li02). Pensions (НОИ) are a separate source.",
    },
    url: "https://asp.government.bg/",
    origin: "state",
    members: ["asp_benefits", "git_inspections"],
    skills: ["update-social"],
    tags: ["fiscal", "indicators"],
    issue: {
      label: {
        bg: "Само национално и годишно",
        en: "National and annual only",
      },
      note: {
        bg: "АСП публикува помощите единствено в годишния отчет за дейността (PDF). Няма набор по области или по месеци, затова разбивка под национално ниво не е възможна от този източник.",
        en: "АСП publishes benefit figures only inside its annual activity report (a PDF). There is no dataset by oblast or by month, so no sub-national breakdown is possible from this source.",
      },
    },
  },
  {
    id: "adfi",
    label: {
      bg: "АДФИ · финансови инспекции",
      en: "ADFI · financial inspections",
    },
    detail: {
      bg: "кой е бил инспектиран и на какво основание",
      en: "who has been inspected, and under what power",
    },
    desc: {
      bg: "Агенцията за държавна финансова инспекция публикува доклад за всяка възложена инспекция. 1 965 инспекции на 1 279 органа от 9.2.2024 г. насам, с правното основание по ЗДФИ и датата. Обектът е свободен текст без ЕИК, затова свързването с корпуса е по ИМЕ и отказва при двусмислие — приписването на инспекция на грешна община е обвинение. По-ранните инспекции са публикувани само като PDF без колона за обекта, затова „няма инспекция“ означава „няма от февруари 2024“, никога „никога не е инспектиран“.",
      en: 'The State Financial Inspection Agency publishes a report for every inspection it orders. 1,965 inspections of 1,279 bodies since 9 Feb 2024, each with its statutory basis and date. The subject is free text with no ЕИК, so the join to our corpus is by NAME and refuses on ambiguity — attributing an inspection to the wrong municipality is an accusation. Earlier inspections are published as bare PDFs with no subject column, so „no inspection found" means „none since February 2024", never „never inspected".',
    },
    url: "https://adfi.minfin.bg/bg/34",
    origin: "state",
    members: ["adfi_inspections"],
    skills: ["update-procurement"],
    tags: ["fiscal"],
    issue: {
      label: { bg: "Свързване по име", en: "Name-only matching" },
      note: {
        bg: "Обектът на инспекция е свободен текст без ЕИК — свързването се отказва при двусмислие; за периода преди 09.02.2024 г. „няма инспекция“ означава само „няма оттогава“.",
        en: "The inspection subject is free text with no company ID — the match refuses on ambiguity; before 2024-02-09 “no inspection” only ever means “none since then”.",
      },
    },
  },
  {
    id: "ted",
    label: {
      bg: "TED · обявления над прага",
      en: "TED · above-threshold notices",
    },
    detail: {
      bg: "какво България публикува в ЕС",
      en: "what Bulgaria publishes to the EU",
    },
    desc: {
      bg: "Tenders Electronic Daily — публикацията на ЕС за обществени поръчки над европейския праг. 217 525 български обявления (2016→), 99.8% с ЕИК на възложителя, който се свързва пряко с националния корпус. Служи за проверка на пълнотата: обявление тук без съответствие у нас е или пропуск в нашия ингест, или поръчка, която не е стигнала до националния регистър. Ранните години са натрупване на индекса на TED, не тенденция.",
      en: "Tenders Electronic Daily — the EU's publication of record for procurement above the European threshold. 217,525 Bulgarian notices (2016→), 99.8% carrying a buyer ЕИК that joins the national corpus directly. It exists as a completeness check: a notice here with no national counterpart is either a gap in our ingest or a procedure that never reached the Bulgarian register. The early years are TED's index deepening, not a trend.",
    },
    url: "https://ted.europa.eu/",
    origin: "eu",
    members: ["ted_bg"],
    skills: ["update-procurement"],
    tags: ["fiscal"],
    issue: {
      label: { bg: "Растящ индекс", en: "Index still filling in" },
      note: {
        bg: "2015 г. показва 0 обявления, 2016 г. — 4 687 срещу ~17 000 през 2019 г.; това е дълбочината на индекса на TED, не спад в активността.",
        en: "2015 shows 0 notices, 2016 shows 4,687 against ~17,000 in 2019 — that is TED's own index deepening, not a drop in activity.",
      },
    },
  },
  {
    id: "cprs",
    label: {
      bg: "ЦПРС · регистър на строителя",
      en: "CPRS · builders register",
    },
    detail: {
      bg: "кой е лицензиран за какво строителство",
      en: "who is licensed for which construction class",
    },
    desc: {
      bg: "Централният професионален регистър на строителя (Камара на строителите в България) — 106 508 лиценза на 8 379 фирми по 49 класа строежи, с номер и дата на протокола на КСБ. Датата е същественото: тя прави проверимо дали изпълнителят е притежавал изисквания клас към датата на възлагане — проверка за допустимост по ЗОП, която другаде в българския уеб не може да се направи. NULL дата означава „регистърът не казва кога“, никога „нелицензиран“.",
      en: 'The Central Professional Register of Builders (Bulgarian Construction Chamber) — 106,508 licences held by 8,379 firms across 49 construction classes, each with its КСБ protocol number and date. The date is the point: it makes „did this contractor hold the required class on the award date?" checkable — the ЗОП eligibility test, answerable nowhere else on the Bulgarian web. A NULL date means „the register does not say when", never „not licensed".',
    },
    url: "https://register.ksb.bg/",
    origin: "state",
    members: ["cprs_register"],
    skills: ["update-procurement"],
    // "fiscal", like every other procurement source (aop / eop / kzk / egov). `tags` name
    // a VIEW of the map, not the subject area — there is no "procurement" view, and the
    // one that shows the money flows is "fiscal".
    tags: ["fiscal"],
    issue: {
      label: { bg: "Непълни дати", en: "Incomplete dates" },
      note: {
        bg: "Липсваща дата на протокол на КСБ означава „регистърът не казва кога“, никога „нелицензиран“.",
        en: "A missing КСБ protocol date means “the register does not say when”, never “not licensed”.",
      },
    },
  },
  {
    id: "aop_experts",
    label: {
      bg: "АОП · външни експерти",
      en: "AOP · external experts",
    },
    detail: {
      bg: "кой е бил одобрен да оценява поръчки",
      en: "who was approved to evaluate tenders",
    },
    desc: {
      bg: "Списъкът на АОП с външни експерти по чл. 232а, ал. 2 ЗОП в редакцията от 2019–2020 г. (разпоредбата вече е отменена; действащият списък е по чл. 229, ал. 1, т. 17) — хората, които възложител може да включи в комисия. ⚠️ Регистърът е ИСТОРИЧЕСКИ: 88 експерти, нито един с валидност днес — последната изтича на 1.1.2023 г., а нов експерт не е вписван от 1.1.2020 г. Отговаря на „кой е бил одобрен между 2017 и 2023“, никога на „кой е на разположение сега“. Регистърът публикува само собствено и фамилно име, а нашият слой за самоличност държи три, така че свързването е по-слабо от всяко друго тук: 58 от 88 съвпадат с човек, но само 25 еднозначно — останалите 33 се ОТКАЗВАТ, а не се степенуват, защото да посочиш грешен човек като одобрен експерт е обвинение.",
      en: 'The АОП list of external experts under art. 232a(2) of the Public Procurement Act as worded in 2019–2020 (since repealed; the current list sits under art. 229(1)(17)) — people a contracting authority may co-opt onto an evaluation committee. ⚠️ The register is HISTORICAL: 88 experts and not one still valid, the newest validity having ended 2023-01-01 with nobody added since 2020-01-01. It answers „who was approved between 2017 and 2023", never „who is available now". It publishes given + family name only while our identity layer holds three, so the link is weaker than anything else here: 58 of 88 match a person but only 25 match exactly one — the other 33 are REFUSED rather than graded, because naming the wrong individual as a state-approved expert is an accusation.',
    },
    url: "https://www.aop.bg/ets.php",
    origin: "state",
    members: ["aop_experts"],
    skills: ["update-procurement"],
    // "fiscal" — see the ЦПРС group above: `tags` name a VIEW of the map, and
    // there is no "procurement" one.
    tags: ["fiscal"],
    issue: {
      label: { bg: "Исторически регистър", en: "Historical register" },
      note: {
        bg: "Нито един от 88-те записа не е валиден днес; регистърът публикува само собствено и фамилно име, затова 33 от 88 съвпадения се отказват, вместо да се степенуват.",
        en: "Not one of the 88 entries is valid today; the register publishes only a given and family name, so 33 of 88 matches are refused rather than graded.",
      },
    },
  },
  {
    id: "isun_clean_delivery",
    label: {
      bg: "ИСУН · без финансова корекция",
      en: "ISUN · no financial correction",
    },
    detail: {
      bg: "кои европроекти са приключили чисто",
      en: "which EU projects ended clean",
    },
    desc: {
      bg: "Двата списъка на ИСУН за европроекти, приключили без наложена финансова корекция: 9 940 проекта и 32 420 бенефициента с общо 41 530 договора, приключени В СРОК. ⚠️ Това е списък на ПОСТИЖЕНИЕ, а не допълнението на „има корекция“ — отсъствието не означава корекция: проектът може да е приключил със закъснение, да е прекратен или още да е в проверка, а индивидуалните нередности отиват в системата IMS на OLAF и не са публични. Изваждането на този списък от корпуса би приписало корекция на 41 126 проекта — обвинение срещу хиляди назовани фирми.",
      en: "The two ИСУН lists of EU projects that ended with no financial correction imposed: 9,940 projects and 32,420 beneficiaries holding 41,530 contracts completed ON TIME. ⚠️ It is an ACHIEVEMENT list, not the complement of „was corrected\" — absence is not a correction: a project may have finished late, been terminated, or still be under verification, and individual irregularities go to OLAF's IMS, which is confidential. Subtracting this list from the corpus would assert a correction against 41,126 projects — an accusation against thousands of named companies.",
    },
    url: "https://2020.eufunds.bg/bg/0/0/ExecutedContracts?ShowRes=True",
    origin: "state",
    members: ["isun_clean_delivery"],
    skills: ["update-funds"],
    // "fiscal", matching the funds dataset it qualifies — `tags` are views, and
    // there is no "funds" view either.
    tags: ["fiscal"],
    issue: {
      label: { bg: "Регистър на постижение", en: "An achievement register" },
      note: {
        bg: "Регистърът изброява само проекти, приключили без наложена финансова корекция, и обратен списък няма никъде — данните за нередности отиват в конфиденциалната система на OLAF. Проект може да липсва тук, защото е закъснял, бил е прекратен или още се проверява.",
        en: "The register lists only projects that ended with no financial correction imposed, and no reverse list is published anywhere — irregularity records go to OLAF's confidential IMS. A project can be missing here because it finished late, was terminated, or is still under review.",
      },
    },
  },
  {
    id: "culture",
    label: { bg: "Култура · НФЦ, НФК, МК", en: "Culture · NFC, NCF, Ministry" },
    detail: {
      bg: "филмови субсидии, грантове и регистър на ДКИ",
      en: "film subsidies, grants and the state-institute register",
    },
    desc: {
      bg: "Единният публичен регистър на финансираните филми и сериали на Изпълнителна агенция „Национален филмов център“ — държавната субсидия за игрално, документално и анимационно кино по проект и продуцент, 2014–2025. Публикува се като .xls файлове по година; сумите са в лева, конвертирани в евро по фиксирания курс. Групата носи и регистъра на държавните културни институти на Министерството на културата — списъкът на театрите, оперите, филхармониите и училищата по изкуствата, на които МК е принципал, с директор и седалище за всеки; той не съдържа пари и служи за проверка на секторния регистър.",
      en: "The National Film Center's public register of financed films and series — the state subsidy for feature, documentary and animation film by project and producer, 2014–2025. Published as per-year .xls files; amounts are in leva, converted to euro at the fixed rate. The group also carries the Ministry of Culture's register of state cultural institutes — the theatres, operas, philharmonics and art schools МК is the principal of, each with a director and a seat. It contains no money; it exists to check the sector register against the ministry's own listing.",
    },
    url: "https://www.nfc.bg/статистика-публичен-регистър/единен-публичен-регистър/",
    origin: "state",
    members: [
      "nfc_film_register",
      "ncf_grant_results",
      "nfc_commissions",
      "mc_dki_register",
    ],
    skills: ["update-culture"],
    tags: ["fiscal"],
    issue: {
      label: { bg: "Слабо свързване по име", en: "Weak name-based matching" },
      note: {
        bg: "Регистърът на МК за държавните културни институти няма ЕИК колона — свързва се по доказателство, не по автоматичен списък; разпознават се около 70 от 74.",
        en: "The Ministry of Culture's state-institute register carries no company-ID column — matched by evidence, not an automatic list; roughly 70 of 74 resolve.",
      },
    },
  },
  {
    id: "ipi",
    label: { bg: "ИПИ · 265 общини", en: "IME · 265 municipalities" },
    detail: {
      bg: "местни данъци и такси",
      en: "local tax rates",
    },
    desc: {
      bg: "Петте индикатора за местни данъци на Института за пазарна икономика — данък върху имоти на юридически лица, възмезден превоз, превозни средства и патентни данъци за всички 265 общини.",
      en: "The Institute for Market Economics' five local-tax indicators — property, transfer, vehicle and patent taxes across all 265 municipalities.",
    },
    url: "https://www.265obshtini.bg/",
    origin: "community",
    members: ["ipi_local_taxes"],
    skills: ["update-local-taxes"],
    tags: ["local"],
    issue: {
      label: { bg: "Неофициален източник", en: "Not an official publisher" },
      note: {
        bg: "Индекс на Института за пазарна икономика — общностно поддържан, не първичен държавен регистър; цитиран като независима оценка.",
        en: "An index from the Institute for Market Economics — community-maintained, not a primary government register; cited as an independent estimate.",
      },
    },
  },
  {
    id: "pollsters",
    label: { bg: "Социологически агенции", en: "Polling agencies" },
    detail: {
      bg: "проучвания директно от агенциите",
      en: "polls straight from the agencies",
    },
    desc: {
      bg: "Осемте наблюдавани социологически агенции — Тренд, Алфа Рисърч, Маркет ЛИНКС, Сова Харис, Мяра, Глобал Метрикс и Галъп Интернешънъл Болкан (собствен сайт + Google News за пресата, тъй като сайтът ѝ е недостъпен) — плюс откриване през Google News за агенциите без сайт (Медиана, АФИС, ЦАМ, Екзакта, Барометър България, ИМП, Online Solutions). Всяко проучване се заключва към собствената публикация на агенцията; Уикипедия служи само за проверка (виж групата по-долу).",
      en: "The eight watched polling-agency sources — Trend, Alpha Research, Market Links, Sova Harris, Myara, Global Metrics and Gallup International Balkan (own site + a Google News press query, since its own site is unreachable) — plus Google News discovery for the agencies with no website at all (Mediana, AFIS, CAM, Exacta, Barometer Bulgaria, IMP, Online Solutions). Every poll is locked to the agency's own publication; Wikipedia is cross-check only (see the group below).",
    },
    url: "https://alpharesearch.bg/",
    origin: "community",
    members: [
      "polls_trend",
      "polls_alpha_research",
      "polls_market_links",
      "polls_sova_harris",
      "polls_myara",
      "polls_global_metrics",
      "polls_gallup",
      "polls_press",
    ],
    skills: ["update-polls"],
    tags: ["elections", "indicators"],
  },
  {
    id: "wiki",
    label: { bg: "Уикипедия", en: "Wikipedia" },
    detail: {
      bg: "социология и хронология на кабинетите",
      en: "polls and cabinet chronology",
    },
    desc: {
      bg: "Социологическите проучвания, събрани в българската Уикипедия, и хронологията на правителствата — проверени срещу сайтовете на агенциите и официални източници.",
      en: "Opinion polls collected on Bulgarian Wikipedia and the cabinet chronology — cross-checked against pollster websites and official sources.",
    },
    url: "https://bg.wikipedia.org/",
    origin: "community",
    members: ["wiki_polls", "wiki_governments"],
    skills: ["update-polls"],
    tags: ["elections", "indicators"],
    issue: {
      label: { bg: "Неофициален източник", en: "Not an official publisher" },
      note: {
        bg: "Общностно поддържан регистър — всяко число се сверява срещу сайта на анкетиращата агенция или официален източник преди публикуване.",
        en: "A community-maintained register — every figure is cross-checked against the polling agency's own site or an official source before publishing.",
      },
    },
  },
  {
    id: "geo",
    label: { bg: "Геоданни и граници", en: "Geodata and boundaries" },
    detail: {
      bg: "ГИС контури, локации, ЕКАТТЕ",
      en: "GIS boundaries, locations, EKATTE",
    },
    desc: {
      bg: "Контурите на области, общини и населени места (Bulgaria-geocoding), районите на София (Sofiaplan) и координатите на населените места — основата на всички карти.",
      en: "Region, municipality and settlement boundaries (Bulgaria-geocoding), Sofia districts (Sofiaplan) and settlement coordinates — the base layer for every map.",
    },
    url: "https://github.com/yurukov/Bulgaria-geocoding",
    origin: "community",
    members: [],
    extras: [
      {
        label: {
          bg: "Bulgaria-geocoding (Юруков)",
          en: "Bulgaria-geocoding (Yurukov)",
        },
        url: "https://github.com/yurukov/Bulgaria-geocoding",
      },
      {
        label: { bg: "Sofiaplan API", en: "Sofiaplan API" },
        url: "https://sofiaplan.bg/api/",
      },
    ],
    skills: [],
    tags: ["elections", "local", "indicators"],
    issue: {
      label: { bg: "Без публикуван цикъл", en: "No published release cadence" },
      note: {
        bg: "Общностни GitHub хранилища без официален график на издания — следят се за промени, не за конкретна дата на обновяване.",
        en: "Community GitHub repositories with no formal release schedule — watched for changes, not for a specific update date.",
      },
    },
  },
];

/**
 * Relations deliberately owned by NO dataset node. Rule 5 (the coverage gate)
 * fails on any public relation that is neither claimed via `DatasetDef.tables`
 * nor listed here — so a new corpus cannot land without someone deciding where
 * it belongs. That gate is what surfaced ds:health: 15 НЗОК relations claimed
 * by nobody, on a map where the health watchers sat in a 23-source
 * src:ministries group whose dataset edges are Pensions, Budget, Municipal
 * fiscal, Macro and Local government.
 *
 * Only two kinds of relation belong here. A CORPUS with no node does not —
 * that is a missing dataset, and the whole point of the gate is to make
 * someone add it.
 */
/**
 * LATERAL links: dataset ↔ dataset relationships, rendered beside the lineage
 * graph and NEVER fed to ELK. Measured: 15 lateral edges in the layout graph
 * shatter the dataset tier from one column into five and double the width
 * (1602 → 3192px), because ELK routes an intra-partition edge by promoting one
 * endpoint into a new layer — which is the lane metaphor the map is built on.
 *
 * Curated, not derived. A pg_catalog FK sweep would cover the money half of the
 * corpus and silently omit the elections half; three datasets still have no
 * Postgres side at all, and `place_dim` would derive as a hub linking
 * everything to everything.
 */
export type JoinKey =
  | "eik"
  | "person_id"
  | "ekatte"
  | "procedure"
  | "programme";

export interface LinkDef {
  /** Dataset ids without the `ds:` prefix, stored in sorted order. */
  a: string;
  b: string;
  note: Lang;
  /**
   * "join" (default) — the two share a key.
   * "boundary" — real relationship, NO shared key, and the point is that the
   * two must not be merged. Renders with no key chip and no overlap.
   */
  kind?: "join" | "boundary";
  /** Required for a join, absent for a boundary. */
  key?: JoinKey;
  /** Both sides in Postgres → the build measures the overlap and stamps it. */
  measure?: {
    /** "table.column" on each side. */
    left: string;
    right: string;
    /** SQL applied to BOTH sides before comparing; `$1` is the column. */
    normalise?: string;
    /**
     * Predicate narrowing a side to the rows the link is ACTUALLY about.
     * Without it a link into `person_role` measures "does this person exist in
     * the person layer" — that table holds a row per candidate and per
     * declarant, so the overlap came back at exactly 100% and the map would
     * have published "29,711 candidates also hold company roles" (truth:
     * 7,340). A true count, a false sentence.
     */
    leftWhere?: string;
    rightWhere?: string;
    /** What the overlap is a share OF, when the key is sparse. */
    of?: Lang;
  };
}

export const LINKS: LinkDef[] = [
  {
    a: "connections",
    b: "procurement",
    key: "eik",
    note: {
      bg: "кой изпълнител на обществени поръчки е фирма от Търговския регистър",
      en: "which procurement contractors are companies in the Commerce Registry",
    },
    measure: { left: "contracts.contractor_eik", right: "tr_companies.uic" },
  },
  {
    a: "funds",
    b: "procurement",
    key: "eik",
    note: {
      bg: "кой е получил и обществени поръчки, и европейски средства",
      en: "who received both public contracts and EU funds",
    },
    measure: {
      left: "contracts.contractor_eik",
      right: "fund_beneficiaries.eik",
    },
  },
  {
    a: "connections",
    b: "funds",
    key: "eik",
    note: {
      bg: "бенефициентите по еврофондове като фирми в регистъра",
      en: "EU-funds beneficiaries as registered companies",
    },
    measure: { left: "fund_beneficiaries.eik", right: "tr_companies.uic" },
  },
  {
    a: "agri",
    b: "procurement",
    key: "eik",
    note: {
      bg: "кой взема и земеделски субсидии, и обществени поръчки",
      en: "who takes both farm subsidies and public contracts",
    },
    measure: {
      left: "contracts.contractor_eik",
      right: "agri_beneficiary.eik",
    },
  },
  {
    a: "agri",
    b: "connections",
    key: "eik",
    note: {
      bg: "земеделските бенефициенти като фирми в регистъра",
      en: "farm-subsidy beneficiaries as registered companies",
    },
    measure: { left: "agri_beneficiary.eik", right: "tr_companies.uic" },
  },
  {
    a: "health",
    b: "procurement",
    key: "eik",
    note: {
      bg: "болниците, които НЗОК плаща, като възложители на поръчки",
      en: "the hospitals the health fund pays, as procurement buyers",
    },
    measure: {
      left: "nzok_hospital_payments.eik",
      right: "contracts.awarder_eik",
    },
  },
  {
    a: "connections",
    b: "health",
    key: "eik",
    note: {
      bg: "болниците като фирми в Търговския регистър",
      en: "hospitals as companies in the Commerce Registry",
    },
    measure: { left: "nzok_hospital_payments.eik", right: "tr_companies.uic" },
  },
  {
    a: "connections",
    b: "interreg",
    key: "eik",
    note: {
      bg: "българските партньори по Interreg като фирми в регистъра",
      en: "Bulgarian Interreg partners as registered companies",
    },
    measure: { left: "interreg_partners.eik", right: "tr_companies.uic" },
  },
  {
    a: "interreg",
    b: "procurement",
    key: "eik",
    note: {
      bg: "партньори по Interreg, които печелят и обществени поръчки",
      en: "Interreg partners who also win public contracts",
    },
    measure: {
      left: "interreg_partners.eik",
      right: "contracts.contractor_eik",
    },
  },
  {
    a: "funds",
    b: "interreg",
    kind: "boundary",
    note: {
      bg: "трансгранични пари, публикувани отделно — двете суми никога не се събират",
      en: "cross-border money, published separately — never add the two totals",
    },
  },
  {
    a: "funds",
    b: "opencalls",
    key: "procedure",
    note: {
      bg: "какво се е случило с кандидатствалите по същата процедура преди",
      en: "what happened to everyone who applied to this same procedure before",
    },
    measure: { left: "open_calls.code", right: "fund_fit.procedure_code" },
  },
  {
    a: "funds",
    b: "opencalls",
    key: "programme",
    note: {
      bg: "отворените приеми и вече договореното по същата програма",
      en: "open calls and what the same programme has already contracted",
    },
    // ИСУН's awarded corpus prefixes the 4-digit period (2021BG16RFPR001)
    // and the open-calls crawl does not (BG16FFPR002). Without this the pair
    // measures 0 of 14 and reads as a dead link; with it, 12 of 14.
    measure: {
      left: "open_calls.programme_code",
      right: "fund_projects.program_code",
      normalise: "regexp_replace($1, '^[0-9]{4}', '')",
    },
  },
  {
    a: "geo",
    b: "interreg",
    key: "ekatte",
    note: {
      bg: "къде в страната стъпват трансграничните проекти",
      en: "where in the country the cross-border projects land",
    },
    measure: {
      left: "interreg_partners.ekatte",
      right: "place_dim.code",
      of: {
        bg: "от партньорските редове с разпознато място",
        en: "of the partner rows with a resolved place",
      },
    },
  },
  {
    a: "geo",
    b: "procurement",
    key: "ekatte",
    note: {
      bg: "в кое населено място е седалището на възложителя",
      en: "which settlement a contracting authority is seated in",
    },
    measure: { left: "awarder_seats.ekatte", right: "place_dim.code" },
  },
  {
    a: "connections",
    b: "geo",
    key: "ekatte",
    note: {
      bg: "къде са регистрирани фирмите",
      en: "where companies are registered",
    },
    measure: {
      left: "tr_company_place.ekatte",
      right: "place_dim.code",
      of: {
        bg: "от фирмите с разпознато седалище",
        en: "of the companies with a resolved seat",
      },
    },
  },
  {
    a: "connections",
    b: "officials",
    key: "person_id",
    note: {
      bg: "кой деклариращ се води и в Търговския регистър",
      en: "which declaring officials also appear in the Commerce Registry",
    },
    measure: {
      left: "declaration.person_id",
      right: "person_role.person_id",
      // Registry roles only: unscoped, person_role holds a row for every
      // declarant, so the join answers itself.
      rightWhere: "source IN ('tr','ngo')",
    },
  },
  {
    a: "elections",
    b: "officials",
    key: "person_id",
    note: {
      bg: "кой кандидат после заема публична длъжност",
      en: "which candidates later hold public office",
    },
    measure: {
      left: "candidate_person.person_id",
      right: "declaration.person_id",
    },
  },
  {
    a: "connections",
    b: "elections",
    key: "person_id",
    note: {
      bg: "кой кандидат участва и във фирми",
      en: "which candidates also hold company roles",
    },
    measure: {
      left: "candidate_person.person_id",
      right: "person_role.person_id",
      rightWhere: "source IN ('tr','ngo')",
    },
  },
];

export const UNCLAIMED: Record<string, string> = {
  // ── scratch and staging: a human's working copy, or a load's landing zone ──
  _pid_before: "one-off before/after snapshot from a person-id migration",
  _pp_bak: "hand-made backup taken during a payloads rebuild",
  _pwy_before: "one-off before/after snapshot from a person_wealth_year change",
  _shard_keys: "scratch key list from a shard reconciliation",
  tmp_all_slugs: "scratch, from a person-slug audit",
  tmp_rank_slugs: "scratch, from a person-slug audit",
  price_stage: "UNLOGGED staging table for the daily price load",
  pipeline_input_mark:
    "ingest plumbing — per-database marks that let a nightly step skip work whose inputs did not move (migration 211); holds no corpus data",
  tender_dossier_load_mark:
    "ingest plumbing — the watermark db:load:tender-dossier:pg --incremental reads (the last crawl time + PROJECTION_VERSION it projected); holds no corpus data",
  agri_subsidies_stage:
    "UNLOGGED staging table for the ДФЗ subsidies load — same shape as price_stage, dropped when the load commits",
  contracts_stage:
    "UNLOGGED staging table for the contracts merge — dropped when the load commits, so its presence means one is in flight or was interrupted",

  // ── ingest plumbing: about HOW data arrived, not about any dataset ─────────
  rollcall_query_revisions: "legislative source and identity revision tokens",
  rollcall_query_meta:
    "legislative topic catalog and source date-quality policy",
  funding_query_revisions:
    "cross-corpus funding query revision tokens; invalidate results after source refresh",
  funding_query_meta:
    "funding catalog version and publication evidence bookkeeping",
  procurement_query_revisions: "cross-corpus procurement query revision tokens",
  procurement_tender_risk_meta:
    "tender risk projection version and source-revision bookkeeping",
  meta: "ingest bookkeeping (schema/corpus version markers)",
  ingest_batches: "per-load changelog rows behind recent_updates()",
  ingest_first_seen: "first-seen timestamps behind recent_updates()",
  changelog_days: "per-(source, day) coalesced ingest changelog",
  contract_first_seen: "first-seen timestamps for contracts, same changelog",
  mp_roster_meta: "roster vintage marker for the MP loader",

  // ── identity plumbing: the resolver's own state, spanning every people set ─
  person_slug_lock: "resolver state — which slug a mention has been locked to",
  person_slug_retired: "retired → active slug redirects for /person URLs",
  person_review_candidate: "resolver queue of unresolved identity candidates",
  person_link_evidence: "curated identity evidence, operator-entered",
  person_link_override: "curated identity overrides, operator-entered",
  person_source: "registry of the people datasets the resolver reads",

  // ── operator overrides ────────────────────────────────────────────────────
  price_product_overrides: "hand-curated product-clustering corrections",
};

export const DATASETS: DatasetDef[] = [
  {
    id: "water",
    label: { bg: "Води (ВиК)", en: "Water (ВиК)" },
    detail: { bg: "поръчки на ВиК сектора", en: "water-sector procurement" },
    desc: {
      bg: "Консолидираните обществени поръчки на всички ВиК оператори в сектора (по дружества и по функция), договорите за почистване на речни корита (по възложител, по години, най-големи) от АОП/ЦАИС ЕОП, и водният режим и достъпът до водни услуги (НСИ).",
      en: "The consolidated public procurement of every water operator in the sector (by operator and by function), the riverbed-cleaning contracts (by awarder, by year, largest) from the АОП/ЦАИС ЕОП register, and water rationing and access to water services (NSI).",
    },
    path: "data/water/",
    serving: "both",
    tables: ["water_operator_geo"],
    tags: ["fiscal"],
  },
  {
    id: "elections",
    label: { bg: "Национални избори", en: "National elections" },
    detail: {
      bg: "2005–2026, до ниво секция",
      en: "2005–2026, down to section level",
    },
    desc: {
      bg: "Резултатите от всеки парламентарен вот от 2005 г. насам — по секция, населено място, община и област, с машинно/хартиено разделение, преференции и деривирания рисков индекс. Нормализираните национални обобщения в Postgres включват и президентските турове.",
      en: "Every parliamentary vote since 2005 — by section, settlement, municipality and region, with machine/paper splits, preferences and the derived risk index. The normalized national summaries in Postgres also include presidential rounds.",
    },
    // `public/` is where these were BUILT to years ago; the served tree — and
    // what dataUrl() resolves — is data/{election}/. `ls public/20*` is empty.
    path: "data/{election}/",
    serving: "both",
    tables: [
      "candidate_person",
      "person_election_stats",
      "election_contest",
      "election_national_result",
    ],
    tags: ["elections"],
  },
  {
    id: "local",
    label: { bg: "Местни избори", en: "Local elections" },
    detail: {
      bg: "кметове и съвети, 2007–2026",
      en: "mayors and councils, 2007–2026",
    },
    desc: {
      bg: "Резултати за кметове и общински съвети от всички редовни цикли от 2007 г. насам плюс частичните и нови избори между тях. Данни по избирателни секции (за кмет и за съвет) захранват картите на секциите.",
      en: "Mayor and council results from every regular cycle since 2007 plus the partial and new elections in between. Per-polling-station data (both the mayor and council ballots) powers the section maps.",
    },
    path: "data/{cycle}_mi/",
    serving: "bucket",
    tags: ["local", "elections"],
  },
  {
    id: "presidential",
    label: { bg: "Президентски избори", en: "Presidential elections" },
    detail: {
      bg: "2001–2021, двата тура, до ниво секция",
      en: "2001–2021, both rounds, down to section level",
    },
    desc: {
      bg: "Резултатите от всеки президентски вот от 2001 г. насам — по секции, населени места, общини и области, за двата тура поотделно, с кандидатските двойки и тези, които ги издигат. Пет цикъла, всеки решен на балотаж.",
      en: "Every presidential vote since 2001 — by polling station, settlement, municipality and region, each round separately, with the candidate tickets and the bodies that nominated them. Five cycles, every one decided in a runoff.",
    },
    // ⚠ The FIVE publication formats behind this one path are the whole difficulty: 2001 is
    // a DOS-era MIK export, 2006 and 2011 are windows-1251, and 2011 rides a 28-oblast
    // section grid that does not join the parliamentary one.
    path: "data/{cycle}_pvr/",
    serving: "bucket",
    tags: ["elections"],
  },
  {
    id: "parliament",
    label: { bg: "Гласувания и депутати", en: "Votes and MPs" },
    detail: {
      bg: "поименни вотове, лоялност, присъствие",
      en: "roll calls, loyalty, attendance",
    },
    desc: {
      bg: "Всички поименни гласувания с деривирани метрики — лоялност към групата, присъствие, сходство между депутати и кохезия на групите.",
      en: "Every roll-call vote with derived metrics — party loyalty, attendance, MP similarity and group cohesion.",
    },
    path: "data/parliament/votes/",
    serving: "both",
    tables: [
      "mp_assets_rankings_table",
      "cabinets",
      "vote_item",
      "vote_cast",
      "vote_day",
      "mp_seat",
      "party_dim",
      "bill",
      "mp_attendance",
      "mp_dissent",
      "mp_similarity",
      "mp_vote_norm",
      "mp_loyalty",
      "party_cohesion",
      "party_cohesion_summary",
      "party_pair_break",
      "mp_roster",
      "mp_profile",
      "mp_profile_detail",
      "mp_car",
      "mp_cars_table",
    ],
    tags: ["parliament"],
  },
  {
    id: "connections",
    label: { bg: "Граф на връзките", en: "Connections graph" },
    detail: {
      bg: "депутати ↔ фирми ↔ длъжностни лица",
      en: "MPs ↔ companies ↔ officials",
    },
    desc: {
      bg: "Бизнес връзките между хора във властта и фирми — обща собственост (Търговски регистър) и обществени поръчки, изчислени на живо от графовия слой в Postgres.",
      en: "Business ties between people in power and companies — shared ownership (Commerce Registry) and public procurement, computed live from the Postgres graph engine.",
    },
    serving: "pg",
    tables: [
      "tr_companies",
      "tr_officers",
      "tr_person_roles",
      "tr_name_fold_people",
      "company_politicians",
      "company_public_money",
      "company_browse_table",
      "company_person_roles",
      "company_officer_counts",
      "officer_name_counts",
      "owner_name_counts",
      "company_founded",
      "company_nkid",
      "tr_announced_act",
      "tr_act_mode",
      "tr_announced_act_feed_file",
      "person",
      "person_role",
      "person_alias",
      "person_search",
      "person_browse_table",
      "ds_decision",
      "ds_announcement",
      "graph_edge",
      "graph_company_node",
      "graph_person_node",
      "graph_payloads",
    ],
    tags: ["parliament"],
  },
  {
    id: "officials",
    label: {
      bg: "Декларации на длъжностни лица",
      en: "Officials' declarations",
    },
    detail: {
      bg: "имущество на министри, кметове, съветници",
      en: "assets of ministers, mayors, councillors",
    },
    desc: {
      bg: "Декларираното имущество на членовете на кабинета, областните управители и общинския ешелон — кметове, председатели на съвети, съветници.",
      en: "Declared assets of cabinet members, governors and the municipal tier — mayors, council chairs, councillors.",
    },
    path: "data/officials/",
    serving: "both",
    tables: [
      "officials_rankings_table",
      "person_wealth_year",
      "person_cohort_wealth",
      "person_crypto_table",
      "person_abroad_table",
      "declaration",
      "declaration_asset",
      "declaration_employer_link",
      "declaration_event",
      "declaration_income",
      "declaration_obligation",
      "declaration_stake",
      "declaration_stake_company",
      "declaration_subject_alias",
      "official_candidate_link",
      "official_roster",
    ],
    tags: ["parliament", "local"],
  },
  {
    id: "financing",
    label: { bg: "Партийно финансиране", en: "Party financing" },
    detail: {
      bg: "приходи, разходи, дарители",
      en: "income, expenses, donors",
    },
    desc: {
      bg: "Декларираните приходи и разходи на партиите за всяка кампания и годишните им отчети — включително индивидуалните дарители.",
      en: "Declared party income and spending for every campaign plus annual reports — including individual donors.",
    },
    path: "data/financing/",
    serving: "bucket",
    tags: ["elections"],
  },
  {
    id: "procurement",
    label: { bg: "Обществени поръчки", en: "Public procurement" },
    detail: {
      bg: "договори, изпълнители, възложители",
      en: "contracts, contractors, awarders",
    },
    desc: {
      bg: "Всички договори от АОП (OCDS емисията) плюс попълване от ЦАИС ЕОП за малките възложители, които АОП пропуска — по месеци, изпълнители и възложители, с локализация до населено място и кръстосване с фирмите, свързани с депутати и длъжностни лица.",
      en: "Every procurement contract from АОП (the OCDS feed) plus a ЦАИС ЕОП gap-fill for the small contracting authorities АОП omits — by month, contractor and awarder, localised to settlement level and cross-referenced against companies tied to MPs and public officials.",
    },
    // "both", and the split is unusually fine-grained: data/procurement/ as a
    // whole is a Cloud SQL load source, but bucket_sync_paths.ts carves out an
    // allow-list inside it — roads.json, derived/{hub_stats,sector_stats,
    // mp_party}.json and projects/** are published and read by live hooks
    // (useProcurementHubStats, useSectorStats, useMpParty, useRoadGeometry,
    // useProjectFile, ai/tools/projectLifecycle.ts). So `path` names a served
    // subtree rather than the excluded root.
    serving: "both",
    path: "data/procurement/projects/",
    tables: [
      "appealed_ocids",
      "upheld_ocids",
      "buyer_appeal_stats",
      "awarder_seats",
      "awarder_totals",
      "awarder_search",
      "awarder_kindex_ranking",
      "awarder_risk_grade_ranking",
      "awarder_risk_grade_scoped",
      "contract_risk_cache",
      "contract_risk_meta",
      "contractor_rank",
      "contractor_scope_kpis",
      "contractor_search",
      "cpv_catalog",
      "debarred",
      "procurement_scopes",
      "procurement_payloads",
      "procurement_geo_payloads",
      "procurement_settlement_rank",
      "procurement_settlement_payloads",
      "procurement_by_settlement_cache",
      "procurement_risk_indexes_cache",
      "procurement_normalcy_cache",
      "procurement_ngo_foreign_link",
      "sector_contractor_stats",
      "dual_corpus_rankings_cache",
      "kzk_appeals_summary_cache",
      "tender_dossier",
      "tender_notice",
      "tender_announcement",
      "tender_buyer_profile",
      "tender_contract_item",
      "tender_document",
      "tender_document_text",
      "tender_search_text",
      "tender_normalcy_cache",
      "procurement_tender_risk_cache",
      "nace_cpv_allow",
      "nace_cpv_opinion",
      "nace_cpv_universal",
      "grant_contract_link",
      "contracts",
      "tenders",
      "procurement_annexes",
      "tender_subcontracting",
      "ted_notice",
      "ted_coverage",
      "adfi_inspection",
      "adfi_coverage",
      "cprs_firm",
      "cprs_licence",
      "aop_expert",
      "aop_expert_area",
      "aop_expert_coverage",
      "kzk_appeals",
      "kzk_decisions",
    ],
    tags: ["fiscal"],
  },
  {
    id: "ngo",
    label: {
      bg: "Организации с нестопанска цел",
      en: "Non-profit organisations",
    },
    detail: {
      bg: "ЮЛНЦ, управителни органи, публично и външно финансиране",
      en: "NPOs, governing bodies, public and external funding",
    },
    desc: {
      bg: "Регистърът на юридическите лица с нестопанска цел (сдружения, фондации, читалища) от общата база на Търговския регистър — управителни съвети, представляващи и настоятелства, цели и статут за обществена полза, гражданство на членовете, плюс полученото публично и външно финансиране (държавни субсидии, пряко управлявани средства от ЕС). Само в базата данни — сървира се от Postgres, без статични JSON файлове.",
      en: "The register of non-profit legal entities (associations, foundations, community centres) from the shared Commerce Registry database — management boards, representatives and boards of trustees, objectives and public-benefit status, member nationality, plus the public and external funding received (state subsidies, directly-managed EU funds). Database-only — served live from Postgres, no static JSON.",
    },
    serving: "both",
    path: "data/ngo/",
    tables: ["ngo_details", "ngo_funding", "ngo_signals", "ngo_board_links"],
    tags: ["fiscal", "parliament"],
  },
  {
    id: "funds",
    label: { bg: "Еврофондове", en: "EU funds" },
    detail: {
      bg: "бенефициенти, проекти, интегритет",
      en: "beneficiaries, projects, integrity",
    },
    desc: {
      bg: "Договорите и бенефициентите по еврофондовете с геокодирани проекти по общини и интегрити проверки срещу декларациите и черните списъци.",
      en: "EU-funds contracts and beneficiaries with geocoded projects per municipality and integrity checks against declarations and debarment lists.",
    },
    // `path` covers the ИСУН corpus only. data/funds/interreg/ sits inside this
    // directory but belongs to ds:interreg — a load source, not a served tree.
    serving: "pg",
    tables: [
      "funds_hub_stats_cache",
      "funding_isun_observations",
      "funding_programmes",
      "funding_themes",
      "funding_sectors",
      "fund_projects",
      "fund_beneficiaries",
      "fund_payloads",
      "fund_fit",
      "isun_clean_contract",
      "isun_clean_beneficiary",
      "isun_clean_delivery_coverage",
    ],
    tags: ["fiscal", "local"],
  },
  {
    // Its own node rather than a member of `funds`, for the same reason
    // src:keep_eu is its own source group: the two corpora are DISJOINT.
    // Interreg is managed on Jems, so fund_projects holds zero Interreg rows —
    // the ИСУН corpus cannot answer a question about cross-border money, and
    // the two totals measure different things (an ИСУН figure is a contract's
    // own value, an Interreg figure one partner's published budget). Until
    // 2026-08-31 src:keep_eu edged into ds:funds, which asserted the merge this
    // very source group's own `desc` says is impossible.
    id: "interreg",
    label: {
      bg: "Interreg (трансгранични)",
      en: "Interreg (cross-border)",
    },
    detail: {
      bg: "проекти и партньори по границата",
      en: "cross-border projects and partners",
    },
    desc: {
      bg: "Проектите, партньорствата и бюджетите по програмите Interreg, от базата на INTERACT (keep.eu). Interreg се управлява на Jems, а не през ИСУН — затова тези проекти липсват изцяло в корпуса на еврофондовете и двете суми никога не се събират. Понеже парите са трансгранични по дефиниция, липсата падаше изцяло върху граничните общини.",
      en: "Interreg projects, partnerships and budgets from INTERACT's keep.eu database. Interreg is managed on Jems rather than ИСУН, so these projects are absent from the EU-funds corpus entirely and the two totals are never added together. Because the money is cross-border by definition, that gap fell entirely on the border municipalities.",
    },
    // No `path`, and NOT because there is no JSON: data/funds/interreg/
    // {index,operations,partners}.json is committed (~11 MB). Those three files
    // are db:load:interreg:pg's INPUT, not something a reader fetches — no
    // dataUrl() call anywhere resolves them, and every surface reads
    // interreg_operations / interreg_partners / interreg_programmes (migration
    // 137) through /api/db/interreg-*. So the precedent is ds:municipal_fiscal
    // (a committed load source with no path), not ds:agri or ds:prices (which
    // genuinely have no JSON at all). `serving: "pg"` + `tables[]` below now
    // carry that distinction as data, where the build can check it.
    serving: "pg",
    tables: ["interreg_programmes", "interreg_operations", "interreg_partners"],
    tags: ["fiscal", "local"],
  },
  {
    id: "opencalls",
    label: { bg: "Отворени процедури", en: "Open calls" },
    detail: {
      bg: "краен срок, бюджет, кой може да кандидатства",
      en: "deadline, budget, who may apply",
    },
    desc: {
      bg: "Регистър на процедурите, приемащи проекти сега — с краен срок, бюджет и допустими кандидати, доколкото източникът ги публикува. Три отделни неща, които никога не се смесват: отворена процедура с публикуван краен срок, очакван прием по индикативен график (период, не срок) и проект на насоки за обсъждане (още не се кандидатства). Съхранява се в Postgres (open_calls); зареждащият никога не изтрива, така че затворените процедури остават като архив.",
      en: "A register of procedures currently accepting applications — with the deadline, budget and eligible applicants, as far as the source publishes them. Three separate things that are never mixed: an open call with a published deadline, an expected intake from an indicative schedule (a period, not a deadline), and draft guidance out for consultation (you cannot apply yet). Stored in Postgres (open_calls); the loader never deletes, so closed calls remain as an archive.",
    },
    serving: "pg",
    tables: ["open_calls", "open_calls_crawl"],
    tags: ["fiscal", "local"],
  },
  {
    id: "agri",
    label: { bg: "Земеделски субсидии", en: "Farm subsidies" },
    detail: {
      bg: "кой получава земеделските пари",
      en: "who receives farm money",
    },
    desc: {
      bg: "Изплатените субсидии от ДФ „Земеделие“ по бенефициент, схема и област — с концентрация, топ получатели и връзка към поръчки и еврофондове по ЕИК. Съхранява се директно в Postgres (agri_subsidies, agri_payloads).",
      en: "Subsidies paid by the State Fund Agriculture by beneficiary, scheme and region — with concentration, top recipients and an EIK link to procurement and EU funds. Stored directly in Postgres (agri_subsidies, agri_payloads).",
    },
    serving: "pg",
    tables: [
      "agri_subsidies",
      "agri_payloads",
      "agri_beneficiary",
      "agri_beneficiary_year",
      "agri_scheme_year",
      "agri_cross_programme",
      "agri_political_link",
      "agri_hub_stats_cache",
    ],
    tags: ["fiscal"],
  },
  {
    // The НЗОК corpus had no dataset node at all until 2026-08-31, and the
    // coverage gate (rule 5) is what surfaced it: 15 relations claimed by
    // nobody. Its watchers sit in src:ministries — a 23-source group whose
    // dataset edges are Pensions, State budget, Municipal fiscal, Macro and
    // Local government — so every hospital payment, drug price and clinical
    // activity was invisible on /data. Same shape as the ds:interreg gap.
    id: "health",
    label: { bg: "Здравеопазване (НЗОК)", en: "Health (НЗОК)" },
    detail: {
      bg: "плащания, лекарства, дейности",
      en: "payments, medicines, activity",
    },
    desc: {
      bg: "Какво плаща НЗОК и на кого — плащанията по болници за болнична помощ, реимбурсът на лекарства по INN и по опаковка, клиничната дейност по пътеки (случаи и ЗОЛ) и месечното касово изпълнение. От отчетите на НЗОК и МЗ.",
      en: "What the health fund pays and to whom — per-hospital payments for inpatient care, medicine reimbursement by INN and by pack, clinical activity per pathway (cases and insured patients), and monthly cash execution. From the НЗОК and МЗ reports.",
    },
    // "both": data/budget/nzok/{budget,execution,execution_history}.json are
    // bucket-served (src/data/budget/useBudget.tsx), while the hospital, drug
    // and activity screens read /api/db/nzok-*.
    serving: "both",
    path: "data/budget/nzok/",
    tables: [
      "nzok_hospital_payments",
      "nzok_hospital_geo",
      "nzok_hospital_financials",
      "nzok_payment_coverage",
      "nzok_drug_quarterly",
      "nzok_drug_overpay",
      "nzok_drug_overpay_by_inn",
      "nzok_drug_overpay_by_hospital",
      "nzok_drug_pack_stats",
      "nzok_pathway_tariffs",
      "nzok_activities",
      "nzok_activity_proc_periods",
      "nzok_activity_facility_periods",
      "nzok_activity_monthly",
      "nzok_eeof_nzok_parity",
    ],
    tags: ["fiscal"],
  },
  {
    id: "vaccines",
    label: { bg: "Ваксини срещу грип", en: "Flu vaccines" },
    detail: {
      bg: "кога, къде, недостиг, пари",
      en: "when, where, shortage, money",
    },
    desc: {
      bg: "Сезонът на ваксините срещу грип: записаните в НЗИС ваксини по месец и област спрямо миналия сезон, обявените количества, седмиците с ваксини в списъка за недостиг, заболяемостта, вносът и договорите на Министерството на здравеопазването.",
      en: "The flu-vaccine season: shots recorded by month and oblast against last season, the announced doses, the weeks vaccines sat on the shortage list, incidence, imports and the health ministry's contracts.",
    },
    serving: "pg",
    tables: [
      "his_vaccine_dim",
      "his_immunization_month",
      "his_immunization_daily",
      "ial_shortage_week",
      "flu_incidence_week",
      "flu_virology_week",
      "vaccine_trade_month",
      "flu_coverage_eu",
      "vaccine_season_plan",
      "vaccine_season_event",
      "vaccine_tender_dose",
      "vaccine_source_asof",
    ],
    tags: ["fiscal"],
  },
  {
    id: "judiciary",
    label: { bg: "Съдебна власт", en: "The judiciary" },
    detail: {
      bg: "дела, срокове, натовареност",
      en: "caseload, delays, workload",
    },
    desc: {
      bg: "Движението на делата в българските съдилища от 2018 г. насам — постъпили, свършени и висящи дела, дял решени в 3-месечния срок, брой съдии и двата официални показателя за натовареност (по щат и действителна), по съдебен ред и по конкретен съд (геокодирана карта на натовареността). Плюс регистъра на имуществените декларации на целия магистратски състав и декларираните от тях дружества, които се кръстосват с обществените поръчки и — през общи управители/съдружници — с политици.",
      en: "The movement of cases through Bulgaria's courts since 2018 — filed, resolved and pending, the share closed inside the three-month deadline, judge posts and both official workload measures (per post and actual), by court tier and by individual court (a geocoded workload map). Plus the full magistrate roster's asset-declaration index and the companies they declare, cross-linked to public procurement and — through shared officers — to politicians.",
    },
    path: "data/judiciary/",
    serving: "both",
    tables: [
      "judiciary_payloads",
      "judicial_body",
      "judicial_body_alias",
      "judicial_body_source_name",
      "court_load",
      "magistrate",
      "magistrate_company",
      "magistrate_filing",
      "magistrate_filing_asset",
      // STORAGE ONLY (202 grants app_readonly nothing) — claimed here so the map shows where
      // it lives, not because any page reads it.
      "magistrate_filing_money",
      "magistrate_filing_money_read",
    ],
    tags: ["fiscal"],
  },
  {
    id: "defense",
    label: { bg: "Отбрана", en: "Defense" },
    detail: {
      bg: "разходи, износ, готовност",
      en: "spending, exports, readiness",
    },
    desc: {
      bg: "Разходите на България за отбрана като дял от БВП (пътят към целта от 5%), разпределението техника срещу личен състав, големите програми (F-16, Stryker, патрулни кораби), рекордният износ на оръжие след 2022 г. и готовността на армията.",
      en: "Bulgaria's defence spending as a share of GDP (the road to the 5% target), the equipment-vs-personnel split, the flagship programs (F-16, Stryker, patrol ships), the record post-2022 arms exports and force readiness.",
    },
    path: "data/defense/",
    serving: "bucket",
    tags: ["fiscal", "indicators"],
  },
  {
    id: "energy",
    label: { bg: "Енергетика", en: "Energy" },
    detail: {
      bg: "производство, цени, централи",
      en: "generation, prices, plants",
    },
    desc: {
      bg: "Производственият микс на тока (ядрена, въглища, ВЕИ), нетният износ и въглеродният интензитет от Ember, цената на тока за домакинствата спрямо ЕС от Eurostat, и регистър на електроцентралите (мощност и собственост) от Global Energy Monitor. Поръчките на държавната енергийна група (БЕХ) идват от корпуса на договорите.",
      en: "The electricity generation mix (nuclear, coal, renewables), net exports and carbon intensity from Ember, the household electricity price vs the EU from Eurostat, and a power-plant registry (capacity and ownership) from Global Energy Monitor. The state energy group's (БЕХ) procurement comes from the contracts corpus.",
    },
    path: "data/energy/",
    serving: "bucket",
    tags: ["indicators", "prices"],
  },
  {
    id: "security",
    label: { bg: "Сигурност / МВР", en: "Security / МВР" },
    detail: {
      bg: "жертви на пътя (изход)",
      en: "road deaths (outcome)",
    },
    desc: {
      bg: "Изходният слой до парите на МВР: националните жертви на пътя по години от Eurostat (708 връх 2015 → 478 през 2024), сдвоени с покупката на патрулни автомобили от МВР. Обществените поръчки на групата на МВР (~75 структури, ~€1.9 млрд.) идват от корпуса на договорите; разсейката разход-срещу-престъпност преизползва data/regional.json.",
      en: "The outcome layer beside МВР's money: national road-traffic deaths by year from Eurostat (708 peak 2015 → 478 in 2024), paired with МВР patrol-car procurement. The МВР group's procurement (~75 units, ~€1.9bn) comes from the contracts corpus; the spend-vs-crime scatter reuses data/regional.json.",
    },
    path: "data/security/",
    serving: "both",
    tables: ["mvr_directorate_geo"],
    tags: ["indicators"],
  },
  {
    id: "transport",
    label: { bg: "Транспорт", en: "Transport" },
    detail: {
      bg: "жп субсидия и пътници",
      en: "rail subsidy & passengers",
    },
    desc: {
      bg: "Данните до парите на транспорта: държавната субсидия за железниците (БДЖ PSO + НКЖИ) от Закона за държавния бюджет и жп пътниците от Eurostat, за субсидията на пътник на /sector/transport/money. Обществените поръчки на структурите на МТС идват от корпуса на договорите, а обобщените числа на хъба /sector/transport — от data/transport/derived/hub_stats.json; пътната инфраструктура (АПИ) е отделен сектор.",
      en: "The data beside the transport money: the state rail subsidy (БДЖ PSO + НКЖИ) from the State Budget Law and rail passengers from Eurostat, for the subsidy per passenger on /sector/transport/money. The МТС bodies' procurement comes from the contracts corpus, and the /sector/transport hub's summary figures from data/transport/derived/hub_stats.json; road infrastructure (АПИ) is a separate sector.",
    },
    path: "data/transport/",
    serving: "both",
    tables: ["transport_project_link", "transport_facility_geo"],
    tags: ["indicators"],
  },
  {
    id: "administration",
    label: { bg: "Държавна администрация", en: "State administration" },
    detail: {
      bg: "щат, разход, услуги, е-управление",
      en: "workforce, cost, services, e-gov",
    },
    desc: {
      bg: "Административните услуги (ИИСДА, ~2 668), броят заявени електронни услуги през системата еФорми на МЕУ по месеци (само заявки и само тази система — месеците, които МЕУ не е публикувало, липсват, а не са нула), използването на е-управление спрямо ЕС (Eurostat), качеството на административното обслужване (сигнали, измерване на удовлетвореността — от годишния Доклад), плюс сгънатия page-context (щат, структури, разход, население). Поръчките за е-управление (групата ведомства в ADMIN_SECTOR_EIKS) идват от корпуса на договорите.",
      en: "The administrative-services register (IISDA, ~2,668), monthly e-service REQUEST counts through МЕУ's еФорми system (requests only, that one system only — months МЕУ has not published are missing, never zero), e-government use vs the EU (Eurostat), service quality (signals, satisfaction-measurement — from the annual Report), plus the folded page-context (workforce, structures, cost, population). e-government procurement (the body group in ADMIN_SECTOR_EIKS) comes from the contracts corpus.",
    },
    path: "data/administration/",
    serving: "both",
    tables: [
      "admin_services",
      "admin_service_requests",
      "admin_service_requests_month",
    ],
    tags: ["fiscal", "indicators"],
  },
  {
    id: "social",
    label: { bg: "Социално подпомагане", en: "Social assistance" },
    detail: {
      bg: "помощи, бюджет по вид, бедност",
      en: "benefits, budget by type, poverty",
    },
    desc: {
      bg: "Помощите на АСП по вид (детски надбавки, увреждания, отопление, ГМД — национално/годишно) и ефектът на социалните трансфери върху бедността спрямо ЕС (Eurostat ilc_li10/ilc_li02). Бюджетът на МТСП по вид помощ идва от бюджетното дърво; поръчките на групата — от корпуса на договорите. Пенсиите (НОИ) са отделен изглед.",
      en: "АСП benefits by type (child allowances, disability, heating aid, GMI — national/annual) and the poverty-reduction effect of social transfers vs the EU (Eurostat ilc_li10/ilc_li02). The МТСП budget by benefit type comes from the budget tree; the group's procurement from the contracts corpus. Pensions (НОИ) are a separate view.",
    },
    path: "data/social/",
    serving: "bucket",
    tags: ["fiscal", "indicators"],
  },
  {
    id: "culture",
    label: { bg: "Култура", en: "Culture" },
    detail: {
      bg: "филмови субсидии, продуценти",
      en: "film subsidies, producers",
    },
    desc: {
      bg: "Държавната субсидия на Националния филмов център за кино (2014–2025) — по вид (игрално, документално, анимационно), по продуцент и по година, с концентрацията на средствата у най-финансираните продуценти. Плюс успеваемостта на грантовете на НФК, културните институти по области, съставите на националните художествени комисии (кой решава за филмовите пари), и общинската и читалищна култура (Столична програма „Култура“ по направления и националната субсидия за читалища).",
      en: "The National Film Center's state subsidy for film (2014–2025) — by discipline (feature, documentary, animation), by producer and by year, with the concentration of money among the most-funded producers. Plus НФК grant success rates, the state cultural institutes by oblast, the national artistic-commission compositions (who decides the film money), and municipal & community-centre culture (Sofia's „Култура“ programme by direction and the national читалища subsidy).",
    },
    path: "data/culture/",
    serving: "bucket",
    tags: ["fiscal"],
  },
  {
    id: "pensions",
    label: { bg: "Пенсии (НОИ)", en: "Pensions (NSSI)" },
    detail: {
      bg: "разпределение, области, вноски",
      en: "distribution, oblasts, contributions",
    },
    desc: {
      bg: "Пенсионната система на България от статистическия годишник на НОИ — средна пенсия и плащания в брой по области, разпределението на пенсионерите по размер на пенсията (минимум и таван), и националните редове заплата–осигурителен доход–пенсия, плюс кой плаща разходите на ДОО (вноски срещу трансфер от бюджета). Включва и частните пенсионни фондове (стълбове 2 и 3) от КФН — нетни активи и осигурени лица по фонд.",
      en: "Bulgaria's pension system from the NSSI statistical yearbook — average pension and cash payments by oblast, the distribution of pensioners by pension size (minimum and cap), and the national wage–insurable-income–pension series, plus who pays for ДОО (contributions vs the state-budget transfer). Also the private pension funds (pillars 2 & 3) from КФН — net assets and insured persons per fund.",
    },
    path: "data/budget/noi/pensions.json",
    serving: "bucket",
    tags: ["fiscal"],
  },
  {
    id: "doo_fund_plan",
    label: { bg: "ДОО по фондове (ЗБДОО)", en: "ДОО by fund (ЗБДОО)" },
    detail: {
      bg: "планови приходи и трансфери по фондове",
      en: "planned revenue and transfers per fund",
    },
    desc: {
      bg: "Плановите приходи и трансфери по фондове от чл. 1–8 на Закона за бюджета на държавното обществено осигуряване — „Пенсии“, пенсии по чл. 69, пенсии несвързани с трудова дейност, ТЗПБ, ОЗМ и „Безработица“, плюс бюджета на самия НОИ. Това е ЗАКОНОВИЯТ план; касовото изпълнение идва отделно от месечния отчет B1 на НОИ. Заглавната сума е сбор на фондовете, а не консолидиран бюджет — вътрешните трансфери не са елиминирани, затова двете страни не се изваждат една от друга.",
      en: "Planned revenue and transfers per fund from art. 1–8 of the Social Security Budget Act — the Pensions fund, art. 69 (uniformed services) pensions, non-contributory pensions, work-injury, sickness & maternity and unemployment, plus НОИ's own budget. This is the LAW's plan; cash execution comes separately from НОИ's monthly B1 report. The headline is a sum of the fund lines, not a consolidated budget — inter-fund transfers are not eliminated, so the two sides are not netted against each other.",
    },
    path: "data/budget/noi/fund_plan.json",
    serving: "bucket",
    tags: ["fiscal"],
  },
  {
    id: "zbdoo_annexes",
    label: {
      bg: "МОД по дейности и ТЗПБ (ЗБДОО)",
      en: "Per-industry МОД floors & ТЗПБ rates",
    },
    detail: {
      bg: "744 клетки × 2 периода + 87 дейности",
      en: "744 cells × 2 periods + 87 activities",
    },
    desc: {
      bg: "Двете приложения на ЗБДОО, които определят стойности по икономическа дейност. Прил. 1/1А — минималният осигурителен доход по 86 дейности (КИД-2025) и 9 квалификационни групи професии, 744 попълнени клетки за всеки от двата периода на 2026 г. Прил. 2/2А — диференцираната вноска за фонд ТЗПБ по 87 дейности (0,4–1,1%). И двете са разделени на 1 януари – 31 юли и 1 август – 31 декември, защото бюджетът е приет през юли. Парсват се от обнародвания текст в ДВ, а не се въвеждат ръчно. Два файла: mod_schedule.json (МОД) и tzpb_rates.json (ТЗПБ).",
      en: "The two ЗБДОО annexes that set values per economic activity. Прил. 1/1А — the minimum insurable income across 86 КИД-2025 activities × 9 occupational qualification groups, 744 populated cells in each of 2026's two periods. Прил. 2/2А — the differentiated work-injury (ТЗПБ) contribution across 87 activities (0.4–1.1%). Both split into 1 January – 31 July and 1 August – 31 December, because the budget passed in July. Parsed from the promulgated ДВ text, not hand-keyed. Two files: mod_schedule.json (МОД) and tzpb_rates.json (ТЗПБ).",
    },
    // Two artifacts, one node. DatasetDef takes a single path and the
    // directory convention is unusable here (data/budget/noi/ also holds three
    // unrelated datasets), so `path` names the larger file and the description
    // names the sibling.
    path: "data/budget/noi/mod_schedule.json",
    serving: "bucket",
    tags: ["fiscal"],
  },
  {
    id: "fy2026_frame",
    label: { bg: "Фискална рамка 2026", en: "FY2026 fiscal frame" },
    // Month-agnostic on purpose: the artifact advances a month at a time and a
    // named month here goes stale silently (it said „до май" while the
    // artifact was already at June).
    detail: {
      bg: "месечно изпълнение, годишна оценка",
      en: "monthly execution, annualised",
    },
    desc: {
      bg: "Смесената фискална рамка за 2026 г. — пакетът е пълен, но закъснял: ЗБДОО и ЗБНЗОК са обнародвани на 28.07.2026 (ДВ бр. 68), ЗДБРБ — на 31.07.2026 (ДВ бр. 69), тоест държавната страна е вървяла по удължителен закон седем месеца от годината, която законът урежда. Всеки ред носи вида си: закон, удължителен закон, изпълнение (месечният отчет КФП, преизчислен на годишна база по сезонния профил на 2022–2025) или пренесена стойност от по-стара година. Балансът се ИЗВЕЖДА от трите страни (приходи − разходи − вноска в общия бюджет на ЕС, по тъждеството IV = I − II − III на самия отчет) — сезонността му не оцелява при изваждането, затова не се екстраполира сам и носи собствен диапазон. Планът стои до оценките, не на тяхно място: идва или от колоната „Закон“ на месечния отчет, или от чл. 1 на самия ЗДБРБ, а полето plan.source записва кой източник е използван. Изпълнението спрямо плана НЕ е пропорционално на месеците — то е силно изтеглено към края на годината.",
      en: "The mixed fiscal frame for 2026 — the package is complete but late: the ЗБДОО and ЗБНЗОК were promulgated on 28.07.2026 (ДВ бр. 68) and the ЗДБРБ on 31.07.2026 (ДВ бр. 69), so the state side ran on a bridging law for seven months of the year that law governs. Every line carries its kind: law, interim law, execution (monthly КФП annualised on the 2022–2025 seasonal profile) or a value carried from an older year. The balance is DERIVED from the three sides (revenue − expenditure − the EU budget contribution, the feed's own IV = I − II − III identity) — its own seasonality does not survive the subtraction, so it is never extrapolated directly and it carries a band of its own. The plan sits beside the estimates rather than replacing them: it comes either from the monthly report’s own „Закон“ column or from чл. 1 of the ЗДБРБ itself, and the plan.source field records which. Execution against the plan is NOT pro-rata — it is heavily back-loaded to the end of the year.",
    },
    path: "data/budget/derived/fy2026_frame.json",
    serving: "bucket",
    tags: ["fiscal"],
  },
  {
    id: "municipal_fiscal",
    label: {
      bg: "Финансови показатели на общините",
      en: "Municipal financial indicators",
    },
    detail: {
      bg: "поети ангажименти, задължения, просрочия",
      en: "commitments, obligations, arrears",
    },
    desc: {
      bg: "Тримесечните финансови показатели на всички 265 общини (ЗПФ чл. 130г ал. 2) — трите различни вида задължения, които публичните финанси разграничават: поети ангажименти за разходи (договорени, дължими през следващи бюджетни години), задължения за разходи (начислени, но още не просрочени) и просрочени задължения. МФ публикува и трите, но в публичния дебат се цитират почти само просрочията — а те са десетки пъти по-малки от поетите ангажименти (46 пъти към края на 2024 г.). Плюс приходите, разходите, салдото, наличните средства и дълга на всяка община, и критериите по чл. 130а за финансово затруднение. Сервира се от Postgres (municipal_fiscal).",
      en: "Quarterly financial indicators for all 265 municipalities (ЗПФ чл. 130г ал. 2) — the three distinct liability stocks Bulgarian public finance separates: contracted commitments falling due in later budget years, invoiced obligations not yet overdue, and overdue arrears. MoF publishes all three, but public debate cites almost only the arrears — which are tens of times smaller than the commitments (46× at end-2024). Plus each municipality's revenue, expenditure, balance, cash position and debt, and the чл. 130а financial-difficulty criteria. Served from Postgres (municipal_fiscal).",
    },
    // No `path`: Postgres-only, like ds:prices and ds:agri. The committed JSON
    // under data/budget/municipal_fiscal/ is the loader's input and is excluded
    // from bucket sync twice over, so naming it here would invite a reader of
    // /data to expect a download that does not exist.
    serving: "pg",
    tables: ["municipal_fiscal", "obshtina_population"],
    tags: ["fiscal", "local"],
  },
  {
    id: "budget",
    label: { bg: "Държавен бюджет", en: "State budget" },
    detail: {
      bg: "план, изпълнение, капиталови проекти",
      en: "plan, execution, capital projects",
    },
    desc: {
      bg: "Законът за бюджета срещу касовото изпълнение — по министерства и програми, с приходната разбивка (ДДС, акцизи, мита), общинските бюджети, инвестиционната програма и фондовете на НОИ.",
      en: "Budget law versus cash execution — by ministry and programme, with the revenue breakdown (VAT, excise, customs), municipal budgets, the investment programme and NSSI funds.",
    },
    path: "data/budget/",
    serving: "both",
    tables: [
      "excise_warehouses",
      "budget_admin_fact",
      "budget_admin_node",
      "budget_admin_procurement",
      "budget_cofog",
      "budget_document",
      "budget_fiscal_year",
      "budget_fiscal_year_figure",
      "budget_hub_stats_cache",
      "budget_kfp_observation",
      "budget_kfp_snapshot_line",
      "budget_kfp_snapshot_section",
      "budget_muni_capital_project",
      "budget_muni_execution",
      "budget_muni_ipop_project",
      "budget_muni_transfer",
      "budget_peer_band",
      "budget_personnel",
      "budget_program_fact",
      "budget_named_appropriation",
      "budget_named_appropriation_amount",
      "budget_spending_decree",
      "budget_spending_decree_clause",
    ],
    tags: ["fiscal"],
  },
  {
    id: "zdoi",
    label: { bg: "Заявления по ЗДОИ", en: "Access-to-information requests" },
    detail: {
      bg: "какво питат институциите",
      en: "what institutions are asked",
    },
    desc: {
      bg: "Заявленията по ЗДОИ, подадени през платформата, с отговора на институцията — търсят се по дума в чат асистента. Отговорът е на самата институция, не е проверен от нас.",
      en: "Access-to-information requests filed through the platform, with the institution's answer — searched by word in the chat assistant. Each answer is the institution's own, not verified by us.",
    },
    serving: "pg",
    tables: ["zdoi_request", "zdoi_event", "zdoi_forward"],
    tags: ["fiscal"],
  },
  {
    id: "macro",
    label: { bg: "Макро и ЕС сравнения", en: "Macro and EU comparisons" },
    detail: {
      bg: "БВП, инфлация, дълг, ЕС партньори",
      en: "GDP, inflation, debt, EU peers",
    },
    desc: {
      bg: "Националните макро серии и сравненията с ЕС — растеж, инфлация, дълг, фискален резерв, COFOG структура на разходите, управленски индикатори и хронологията на кабинетите.",
      en: "National macro series and EU comparisons — growth, inflation, debt, the fiscal reserve, COFOG spending structure, governance indicators and the cabinet timeline.",
    },
    path: "data/macro.json",
    serving: "bucket",
    tags: ["indicators", "fiscal"],
  },
  {
    id: "macro_fdi",
    label: {
      bg: "Месечни ПЧИ (БНБ)",
      en: "Monthly FDI (BNB)",
    },
    detail: {
      bg: "поток на инвестициите по компоненти",
      en: "investment flow by component",
    },
    desc: {
      bg: "Месечните потоци на преките чуждестранни инвестиции в България по платежния баланс (РПБ6) от 2010 г. насам — общо, дялов капитал, реинвестирана печалба и дългови инструменти, плюс натрупването от началото на годината спрямо същия период на предходната.",
      en: "Monthly foreign-direct-investment flows into Bulgaria from the balance of payments (BPM6) since 2010 — total, equity, reinvested earnings and debt instruments, plus the year-to-date cumulative versus the same period a year earlier.",
    },
    path: "data/macro_fdi.json",
    serving: "bucket",
    tags: ["indicators", "fiscal"],
  },
  {
    id: "indicators",
    label: { bg: "Регионални индикатори", en: "Regional indicators" },
    detail: {
      bg: "безработица, ДЗИ/НВО по училища, регионално развитие",
      en: "unemployment, per-school ДЗИ/НВО, regional growth",
    },
    desc: {
      bg: "Годишните под-национални индикатори — безработица и матури по общини, БВП на човек, миграция и инвестиции по области. Включва и per-училище разрез (/education + картоните /school): успех на ДЗИ, постижение спрямо социалната среда (индекс от Преброяване 2021) и добавена стойност 7→12 клас спрямо входното ниво по НВО, плюс концентрацията на пазара на учебници (по обществени поръчки, CPV 22112).",
      en: "Annual sub-national indicators — unemployment and matura scores by municipality, GDP per capita, migration and investment by region. Also a per-school layer (/education + the /school report cards): ДЗИ results, performance versus the community's socioeconomic context (a Census-2021 index) and 7→12 value-added against the 7th-grade НВО intake, plus textbook-market concentration (from procurement, CPV 22112).",
    },
    path: "data/schools/index.json",
    serving: "both",
    tables: ["schools", "school_scores", "school_context", "school_payloads"],
    tags: ["indicators"],
  },
  {
    id: "demographics",
    label: { bg: "Демография и население", en: "Demographics and population" },
    detail: {
      bg: "преброяване, ГРАО, прираст",
      en: "census, registration, vital statistics",
    },
    desc: {
      bg: "Преброяване 2021 по образование, възраст и етнос, адресните регистри на ГРАО и естественият прираст — основата на демографските разрези на вота.",
      en: "Census 2021 by education, age and ethnicity, GRAO address registers and vital statistics — the base for demographic vote analysis.",
    },
    path: "data/census/",
    serving: "bucket",
    tags: ["indicators", "elections"],
  },
  {
    id: "localgov",
    label: { bg: "Местна власт", en: "Local government" },
    detail: {
      bg: "данъци, решения, прозрачност, въздух",
      en: "taxes, resolutions, transparency, air",
    },
    desc: {
      bg: "Местните данъци по общини, решенията на общинските съвети, индексът на прозрачност LISI, контактите на кметовете и качеството на въздуха. Решенията на съветите се съхраняват в Postgres (council_resolution, council_vote) — включително кой съветник как е гласувал там, където протоколът го записва; останалите са JSON файлове.",
      en: "Local tax rates per municipality, council resolutions, the LISI transparency index, mayor contacts and air quality. The council decisions are stored in Postgres (council_resolution, council_vote) — including how each councillor voted where the minutes record it; the rest are JSON files.",
    },
    // Files only — this field renders under a „Файлове" / "Files" label, and
    // every other value in it is a filesystem path. The Postgres half is said
    // in `desc`, which is what the agri and ngo nodes do.
    path: "data/local_taxes/",
    serving: "both",
    tables: [
      "myarea_alerts",
      "council_muni",
      "council_muni_code",
      "council_resolution",
      "council_vote",
      "municipal_officials_table",
    ],
    tags: ["local"],
  },
  {
    id: "prices",
    label: { bg: "Цени на дребно", en: "Retail prices" },
    detail: {
      bg: "кошница + каталог по населени места и вериги",
      en: "basket + catalogue by settlement and chain",
    },
    desc: {
      bg: "Потребителската кошница от въвеждането на еврото — мин/средна/макс цена по населено място и продукт, индекси по категории, сравнение между веригите и каталог от ~118 000 продукта с история на цените. Съхранява се директно в Postgres (price_facts, price_products, price_payloads), без статичен JSON.",
      en: "The consumer basket since euro adoption — min/average/max prices by settlement and product, category indices, chain comparison and a ~118,000-product catalogue with price history. Stored directly in Postgres (price_facts, price_products, price_payloads); no static JSON.",
    },
    // No `path`: Postgres-only, like ds:agri. Served live via /api/db/price-*.
    serving: "pg",
    tables: [
      "price_facts",
      "price_products",
      "price_skus",
      "price_stores",
      "price_chains",
      "price_current",
      "price_last_seen",
      "price_payloads",
      "price_product_days",
      "price_product_days_mark",
      "price_chain_days",
      "price_chain_grid_days",
      "price_grid_days",
      "price_kzp_cats",
      "price_kzp_products",
    ],
    tags: ["prices"],
  },
  {
    id: "polls",
    label: { bg: "Социология", en: "Opinion polls" },
    detail: {
      bg: "проучвания и точност на агенциите",
      en: "surveys and pollster accuracy",
    },
    desc: {
      bg: "Предизборните проучвания за всеки вот с измерена точност на всяка агенция спрямо реалния резултат.",
      en: "Pre-election surveys for every vote with each agency's measured accuracy against the real result.",
    },
    path: "data/polls/",
    serving: "bucket",
    tags: ["elections"],
  },
  {
    id: "geo",
    label: { bg: "Карти и граници", en: "Maps and boundaries" },
    detail: {
      bg: "geojson на области, общини, секции",
      en: "geojson for regions, munis, sections",
    },
    desc: {
      bg: "Геоконтурите и координатите, върху които стъпват всички карти — области, общини, населени места, столичните райони и адресите на секциите.",
      en: "The boundaries and coordinates under every map — regions, municipalities, settlements, Sofia districts and polling-station locations.",
    },
    // Not "public/*.geojson": the repo contains zero .geojson files, and the
    // readers fetch /maps/europe/countries.json and /maps/regions/{code}.json.
    path: "data/maps/",
    serving: "both",
    tables: ["place_dim", "tr_company_place"],
    tags: ["elections", "local", "indicators"],
  },
];

export const FEATURES: FeatureDef[] = [
  {
    id: "health",
    label: { bg: "Здравеопазване", en: "Health" },
    detail: { bg: "НЗОК и ваксини", en: "the health fund and vaccines" },
    desc: {
      bg: "Здравният сектор — какво плаща НЗОК на болниците, лекарствата и дейността по пътеки, и сезонът на ваксините срещу грип: записани ваксини, недостиг, внос и договори.",
      en: "The health sector — what the health fund pays hospitals, medicines and activity per pathway, and the flu-vaccine season: shots recorded, shortage, imports and contracts.",
    },
    route: "/sector/health",
    tags: ["fiscal"],
  },
  {
    id: "transport",
    label: { bg: "Транспорт", en: "Transport" },
    detail: { bg: "държавният транспорт", en: "state transport" },
    desc: {
      bg: "Транспортният сектор — структурите на МТС (железници, пристанища и Дунав, въздушен транспорт, безопасност на движението), обществените им поръчки и конкуренцията спрямо средното за страната, парите, които остават в държавната група, картата на проектите, субсидията за железниците и европейските средства.",
      en: "The transport sector — the bodies under the transport ministry (rail, ports and the Danube, aviation, road safety), their procurement and its competition against the national average, the money that stays inside the state group, the project map, the rail subsidy and EU funds.",
    },
    route: "/sector/transport",
    tags: ["fiscal"],
  },
  {
    id: "water",
    label: { bg: "Води (ВиК)", en: "Water (ВиК)" },
    detail: { bg: "поръчки на водния сектор", en: "water-sector procurement" },
    desc: {
      bg: "Водният сектор — ВиК операторите и обществените им поръчки по функция, конкуренцията в тях спрямо средното за страната, европейските средства, водният режим и достъпът до водни услуги (НСИ) и почистването на речни корита.",
      en: "The water sector — the water operators and their procurement by function, their competition against the national average, EU funds, water rationing and access to water services (NSI), and riverbed cleaning.",
    },
    route: "/water",
    tags: ["fiscal"],
  },
  {
    id: "elections",
    label: { bg: "Изборни карти и резултати", en: "Election maps and results" },
    detail: {
      bg: "интерактивни карти на всеки вот",
      en: "interactive maps of every vote",
    },
    desc: {
      bg: "Резултати по области, общини, населени места и секции — с преференции, машинно гласуване, демографски разрези и сравнение между изборите.",
      en: "Results by region, municipality, settlement and section — with preferences, machine voting, demographic breakdowns and election-to-election comparison.",
    },
    route: "/",
    tags: ["elections"],
  },
  {
    id: "risk",
    label: { bg: "Рискови анализи", en: "Risk analysis" },
    detail: {
      bg: "аномалии и контролиран вот",
      en: "anomalies and controlled voting",
    },
    desc: {
      bg: "Композитният рисков индекс и докладите за аномалии — Бенфорд отклонения, клъстери на контролиран вот, недействителни бюлетини, повторни преброявания.",
      en: "The composite risk index and anomaly reports — Benford deviations, controlled-voting clusters, invalid ballots, recount shifts.",
    },
    route: "/risk-analysis",
    tags: ["elections"],
  },
  {
    id: "polls",
    label: { bg: "Социологически проучвания", en: "Opinion polls" },
    detail: {
      bg: "кой колко позна",
      en: "who called it right",
    },
    desc: {
      bg: "Всички предизборни проучвания, сравнени с реалните резултати — точност и пристрастия на всяка агенция през годините.",
      en: "Every pre-election poll compared against the real results — each agency's accuracy and bias over the years.",
    },
    route: "/polls",
    tags: ["elections"],
  },
  {
    id: "local",
    label: { bg: "Местни избори", en: "Local elections" },
    detail: {
      bg: "кметове, съвети, балотажи",
      en: "mayors, councils, runoffs",
    },
    desc: {
      bg: "Резултатите от местните избори по общини — кметски битки, разпределение на съветите, хемицикли и извънредните избори между циклите.",
      en: "Local-election results by municipality — mayoral races, council seat allocation, hemicycles and the extraordinary elections between cycles.",
    },
    route: "/local/2023_10_29_mi",
    tags: ["local", "elections"],
  },
  {
    id: "parliament",
    label: { bg: "Парламент и гласувания", en: "Parliament and votes" },
    detail: {
      bg: "кой как гласува в пленарна зала",
      en: "who votes how in the plenary",
    },
    desc: {
      bg: "Поименните гласувания, лоялността и присъствието на всеки депутат, сходството между депутати и кохезията на групите.",
      en: "Roll-call votes, every MP's loyalty and attendance, MP-to-MP similarity and party cohesion.",
    },
    route: "/parliament",
    tags: ["parliament"],
  },
  {
    id: "mps",
    label: { bg: "Депутати и връзки", en: "MPs and connections" },
    detail: {
      bg: "профили, декларации, бизнес граф",
      en: "profiles, declarations, business graph",
    },
    desc: {
      bg: "Профил на всеки депутат — резултати, декларирано имущество, фирмени връзки, поръчки и еврофондове на свързани фирми, дарения.",
      en: "Every MP's profile — results, declared assets, company ties, procurement and EU funds of connected companies, donations.",
    },
    route: "/connections",
    tags: ["parliament"],
  },
  {
    id: "financing",
    label: { bg: "Финансиране на партиите", en: "Party financing" },
    detail: {
      bg: "кампании, дарители, отчети",
      en: "campaigns, donors, reports",
    },
    desc: {
      bg: "Приходите и разходите на партиите по кампании, индивидуалните дарители и статусът на годишните им отчети пред Сметната палата.",
      en: "Party income and spending per campaign, individual donors and the filing status of annual reports before the audit office.",
    },
    route: "/financing",
    tags: ["elections"],
  },
  {
    id: "procurement",
    label: { bg: "Обществени поръчки", en: "Public procurement" },
    detail: {
      bg: "кой печели договорите на държавата",
      en: "who wins the state's contracts",
    },
    desc: {
      bg: "Договорите на държавата и общините — топ изпълнители и възложители, поръчки по населени места и връзки с хора във властта.",
      en: "State and municipal contracts — top contractors and awarders, procurement by settlement and ties to people in power.",
    },
    route: "/procurement",
    tags: ["fiscal"],
  },
  {
    id: "ngo",
    label: {
      bg: "Организации с нестопанска цел",
      en: "Non-profit organisations",
    },
    detail: {
      bg: "НПО, управителни органи, конфликт на интереси",
      en: "NPOs, governing bodies, conflicts of interest",
    },
    desc: {
      bg: "Профилите на сдруженията, фондациите и читалищата — управителни органи, публично финансиране (обществени поръчки, ИСУН, държавни субсидии) и външно финансиране (ЕС FTS, Фондация „Америка за България“), плюс сигнали за публичен интерес, когато политик или магистрат е в управата на НПО, което получава публични средства.",
      en: "Profiles of associations, foundations and community centres — governing bodies, public funding (procurement, ISUN, state subsidies) and external funding (EU FTS, America for Bulgaria Foundation), plus public-interest signals when a politician or magistrate sits on the board of an NGO that receives public money.",
    },
    route: "/procurement/ngos",
    tags: ["fiscal", "parliament"],
  },
  {
    id: "funds",
    label: { bg: "Еврофондове", en: "EU funds" },
    detail: {
      bg: "кой получава европейските пари",
      en: "who receives the EU money",
    },
    desc: {
      bg: "Програмите и бенефициентите на еврофондовете, проектите по общини и интегрити сигналите — свързани лица, черни списъци.",
      en: "EU-funds programmes and beneficiaries, projects per municipality and integrity flags — connected persons, debarment lists.",
    },
    route: "/funds",
    tags: ["fiscal"],
  },
  {
    id: "agri",
    label: { bg: "Земеделски субсидии", en: "Farm subsidies" },
    detail: {
      bg: "кой получава земеделските пари",
      en: "who receives farm money",
    },
    desc: {
      bg: "Националната картина на земеделските субсидии — колко се плаща, колко е концентрирано, по схема и област, плюс профил на всеки получател до връзка с поръчки и еврофондове.",
      en: "The national picture of farm subsidies — how much is paid, how concentrated, by scheme and region, plus a per-recipient profile linking through to procurement and EU funds.",
    },
    route: "/subsidies",
    tags: ["fiscal"],
  },
  {
    id: "budget",
    label: { bg: "Бюджет и данъчен симулатор", en: "Budget and tax simulator" },
    detail: {
      bg: "къде отиват парите + „какво ако“",
      en: "where the money goes + what-if",
    },
    desc: {
      bg: "Държавният бюджет — план срещу изпълнение по министерства, приходната структура, инвестиционната програма и симулаторът на данъчни промени.",
      en: "The state budget — plan versus execution by ministry, the revenue structure, the investment programme and the tax-policy simulator.",
    },
    route: "/budget",
    tags: ["fiscal"],
  },
  {
    id: "governance",
    label: { bg: "Управление по места", en: "Governance by place" },
    detail: {
      bg: "таблото за твоето населено място",
      en: "the dashboard for your place",
    },
    desc: {
      bg: "Всичко за едно място на един екран — кмет и съвет, избори, бюджет и капиталови проекти, еврофондове, данъци, въздух, демография. Най-големият потребител на данни в сайта.",
      en: "Everything about one place on one screen — mayor and council, elections, budget and capital projects, EU funds, taxes, air quality, demographics. The site's biggest data consumer.",
    },
    route: "/governance",
    tags: ["local", "indicators", "fiscal", "elections"],
  },
  {
    id: "judiciary",
    label: { bg: "Съдебна власт", en: "The judiciary" },
    detail: {
      bg: "дела, срокове и натовареност",
      en: "caseload, delays and workload",
    },
    desc: {
      bg: "Колко дела влизат в съдилищата, колко излизат и колко остават висящи — плюс натовареността на всеки съд върху карта, разхода за свършено дело, бюджета на съдебната власт по органи и декларираните от магистрати дружества.",
      en: "How many cases enter the courts, how many leave, and how many stay pending — plus each court's workload on a map, the cost per resolved case, the judiciary's budget by spending body, and the companies magistrates declare.",
    },
    route: "/judiciary",
    tags: ["fiscal"],
  },
  {
    id: "defense",
    label: { bg: "Отбрана", en: "Defense" },
    detail: {
      bg: "пътят към 5%, програми, износ",
      en: "the road to 5%, programs, exports",
    },
    desc: {
      bg: "Разходите за отбрана като дял от БВП спрямо целите на НАТО, техника срещу заплати, големите програми (F-16, Stryker), износът на оръжие и готовността — плюс поръчките на структурите на МО.",
      en: "Defence spending as a share of GDP against the NATO targets, equipment vs personnel, the flagship programs (F-16, Stryker), arms exports and readiness — plus the procurement of the МО units.",
    },
    route: "/defense",
    tags: ["fiscal", "indicators"],
  },
  {
    id: "energy",
    label: { bg: "Енергетика", en: "Energy" },
    detail: {
      bg: "парите и физическата система",
      en: "the money and the physical system",
    },
    desc: {
      bg: "Обществените поръчки на държавната енергийна група (БЕХ, ~9 млрд. €), невидимата инвестиция в Козлодуй 7/8 (~14 млрд.), единственият участник, производственият микс на тока, регистърът на електроцентралите (мощност и собственост) и цената за домакинствата спрямо ЕС.",
      en: "The procurement of the state energy group (БЕХ, ~€9bn), the invisible Kozloduy 7/8 investment (~€14bn), single-bid share, the electricity generation mix, the power-plant fleet (capacity and ownership) and the household electricity price vs the EU.",
    },
    route: "/sector/energy",
    tags: ["fiscal", "indicators"],
  },
  {
    id: "administration",
    label: { bg: "Държавна администрация", en: "State administration" },
    detail: {
      bg: "колко голяма, колко струва, колко цифрова",
      en: "how big, what it costs, how digital",
    },
    desc: {
      bg: "Държавната администрация като институция — щатна численост и структури по тип (годишният Доклад за състоянието на администрацията), разходът за персонал на щат, разминаването администрация–население, и парите за електронно управление (обществените поръчки на сгънатата група ведомства).",
      en: "The state administration as an institution — positions and structures by type (the annual Report on the State of the Administration), personnel cost per FTE, the administration-vs-population divergence, and the e-government money (procurement by the folded e-government body group).",
    },
    route: "/sector/administration",
    tags: ["fiscal", "indicators"],
  },
  {
    id: "regional",
    label: { bg: "Регионално развитие", en: "Regional development" },
    detail: {
      bg: "къде отиват парите за регионите",
      en: "where the money for the regions goes",
    },
    desc: {
      bg: "МРРБ е министерство-разпределител: управлява ~1,06 млрд. €/год., но през собствени поръчки минават само ~100 млн. — останалото са трансфери към общините и европейско съфинансиране. Усвояването на ОПРР и „Развитие на регионите“, кохезията по области, разходът спрямо ЕС (COFOG GF06), кадастърът (АГКК) и стигат ли парите до най-бедните области. Пътищата (АПИ) и ВиК са отделни сектори.",
      en: "МРРБ is a pass-through ministry: it directs ~€1.06bn/yr but only ~€100M flows through its own procurement — the rest is transfers to municipalities and EU co-financing. ОПРР and „Развитие на регионите“ absorption, cohesion by oblast, spending vs the EU (COFOG GF06), the cadastre (АГКК) and whether the money reaches the poorest oblasts. Roads (АПИ) and water (ВиК) are separate sectors.",
    },
    route: "/sector/regional",
    tags: ["fiscal", "indicators"],
  },
  {
    id: "social",
    label: { bg: "Социално подпомагане", en: "Social assistance" },
    detail: {
      bg: "къде отиват парите и какво постигат",
      en: "where the money goes and what it achieves",
    },
    desc: {
      bg: "Социалната защита е ~37% от разхода на държавата. /sector/social показва бюджета на МТСП по вид помощ (разходът за хора с увреждания се утрои), помощите на АСП към домакинствата (отопление, детски, ГМД), ефекта на трансферите върху бедността спрямо ЕС и обществените поръчки на групата. Пенсиите (НОИ) са отделен изглед.",
      en: "Social protection is ~37% of state spending. /sector/social shows the МТСП budget by benefit type (disability spending tripled), the benefits АСП pays households (heating, child, GMI), the poverty-reduction effect of transfers vs the EU, and the group's procurement. Pensions (НОИ) are a separate view.",
    },
    route: "/sector/social",
    tags: ["fiscal", "indicators"],
  },
  {
    id: "culture",
    label: { bg: "Култура", en: "Culture" },
    detail: {
      bg: "кой получава парите за кино",
      en: "who gets the film money",
    },
    desc: {
      bg: "Къде отиват държавните пари за кино — субсидиите на Националния филмов център по вид, по продуцент и по година, и колко се концентрират у най-финансираните.",
      en: "Where the state's film money goes — the National Film Center's subsidies by discipline, producer and year, and how concentrated they are among the most-funded.",
    },
    route: "/culture",
    tags: ["fiscal"],
  },
  {
    id: "pensions",
    label: { bg: "Пенсии", en: "Pensions" },
    detail: {
      bg: "кой плаща, разпределение, области",
      en: "who pays, distribution, oblasts",
    },
    desc: {
      bg: "Кой плаща пенсиите (вноски срещу трансфер от бюджета), как са разпределени по размер, средна пенсия и плащания в брой по области, и връзката заплата–пенсия през годините.",
      en: "Who pays for pensions (contributions vs the state-budget transfer), how they are distributed by size, average pension and cash payment by oblast, and the wage-to-pension link over time.",
    },
    route: "/pensions",
    tags: ["fiscal"],
  },
  {
    id: "indicators",
    label: { bg: "Индикатори и ЕС сравнение", en: "Indicators and EU compare" },
    detail: {
      bg: "как се справя България",
      en: "how Bulgaria is doing",
    },
    desc: {
      bg: "Икономика, фискална политика, общество и управление — националните серии и сравнението с партньорите от ЕС.",
      en: "Economy, fiscal policy, society and governance — national series and the comparison against EU peers.",
    },
    route: "/indicators",
    tags: ["indicators"],
  },
  {
    id: "prices",
    label: { bg: "Цени и потребление", en: "Prices and consumption" },
    detail: {
      bg: "къде е скъпо и къде — не",
      en: "where it's expensive and where not",
    },
    desc: {
      bg: "Цените на потребителската кошница по населени места и вериги от въвеждането на еврото, плюс структурата на потреблението на домакинствата.",
      en: "Consumer-basket prices by settlement and chain since euro adoption, plus household consumption structure.",
    },
    route: "/prices",
    tags: ["prices"],
  },
  {
    id: "products",
    label: { bg: "Каталог на продуктите", en: "Product catalogue" },
    detail: {
      bg: "търси и сравни всеки продукт",
      en: "search and compare any product",
    },
    desc: {
      bg: "Каталог от ~118 000 продукта, извлечени от имената във фийда на КЗП — търсене, цена по вериги и история на цената от еврото за всеки продукт.",
      en: "A ~118,000-product catalogue derived from the CPC feed's product names — search, per-chain price, and since-euro price history for every product.",
    },
    route: "/consumption/products",
    tags: ["prices"],
  },
  {
    id: "ai",
    label: { bg: "AI асистент", en: "AI assistant" },
    detail: {
      bg: "питай данните на човешки език",
      en: "ask the data in plain language",
    },
    desc: {
      bg: "Чат асистент със 75+ инструмента върху същите данни — изборни резултати, гласувания, бюджет, цени и индикатори, с точни числа от източниците.",
      en: "A chat assistant with 75+ tools over the same data — election results, roll calls, budget, prices and indicators, with exact numbers from the sources.",
    },
    // The assistant is the in-site /chat route. It linked out to ai.electionsbg.com, which since
    // the naiasno.bg move answers with a domain-level 301 to the HOMEPAGE (verified 2026-10-21).
    route: "/chat",
    tags: [
      "elections",
      "parliament",
      "fiscal",
      "local",
      "indicators",
      "prices",
    ],
  },
];

/**
 * Edges as [from, to] using full node ids. Always source → dataset → feature.
 * Note: `ds:* → f:ai` edges are NOT listed here — they are derived at build
 * time from the fetchData() calls in ai/ via AI_PATH_RULES above.
 */
export const EDGES: [string, string][] = [
  // sources → datasets
  ["src:cik", "ds:elections"],
  ["src:cik", "ds:local"],
  ["src:cik", "ds:presidential"],
  ["src:parliament", "ds:parliament"],
  ["src:parliament", "ds:connections"],
  ["src:sp", "ds:connections"],
  ["src:sp", "ds:officials"],
  ["src:sp", "ds:financing"],
  ["src:sp", "ds:funds"],
  // OFAC sanctions feed the unified person / business-connections layer (the /person
  // profile cites them) — same downstream dataset as the Сметна палата declarations.
  ["src:ofac", "ds:connections"],
  // ДС/COMDOS findings feed the same unified person / business-connections layer (the
  // /person profile cites them) — the ДС facet alongside sanctions.
  ["src:comdos", "ds:connections"],
  // Curated regulatory-body rosters feed the same unified person / connections layer (the
  // /person profile lights up the `regulator` facet) — like OFAC + the Сметна палата decls.
  ["src:regulators", "ds:connections"],
  ["src:egov", "ds:connections"],
  ["src:egov", "ds:procurement"],
  ["src:vss", "ds:judiciary"],
  ["src:dv", "ds:judiciary"],
  ["ds:judiciary", "f:judiciary"],
  ["src:defense", "ds:defense"],
  ["ds:defense", "f:defense"],
  // The /defense feature also consumes the budget (МО budget bridge) and macro
  // (peer %GDP/per-capita) datasets — cross-dataset edges, like judiciary↔budget.
  ["ds:budget", "f:defense"],
  ["ds:macro", "f:defense"],
  ["src:security", "ds:security"],
  ["src:transport", "ds:transport"],
  ["src:energy", "ds:energy"],
  ["ds:energy", "f:energy"],
  // /sector/energy leads with the БЕХ procurement pack (the €8.96bn group), which
  // renders off the contracts corpus — a cross-dataset edge like defense↔budget.
  ["ds:procurement", "f:energy"],
  // /sector/administration leads with the institution (headcount/structures/cost
  // from the budget-personnel dataset + macro for the population/GDP context) and
  // folds the e-gov procurement group below — three cross-dataset edges. Its own
  // dataset (services register + e-gov + service quality) rides src→ds→f.
  ["src:administration", "ds:administration"],
  ["ds:administration", "f:administration"],
  ["ds:budget", "f:administration"],
  ["ds:macro", "f:administration"],
  ["ds:procurement", "f:administration"],
  // /sector/social leads with the disbursement iceberg + poverty outcome: its own
  // dataset (АСП benefits + Eurostat poverty) rides src→ds→f, and it folds the МТСП
  // budget-by-benefit (budget), the €15bn COFOG split + AROPE (macro) and the 6-EIK
  // procurement group (procurement) — cross-dataset edges, like administration.
  ["src:social", "ds:social"],
  ["ds:social", "f:social"],
  ["ds:budget", "f:social"],
  ["ds:macro", "f:social"],
  ["ds:procurement", "f:social"],
  // /sector/regional (МРРБ) reuses only EXISTING datasets — no new data/ tree. The
  // cohesion spine is funds (ИСУН OPs + per-oblast muni-map), the budget node is
  // budget, COFOG GF06 is macro, the NUTS3 GDP/capita for the convergence scatter is
  // indicators (⚠ NOT a ds:regional — regional NUTS3 lives in ds:indicators), and the
  // group procurement is procurement.
  ["ds:funds", "f:regional"],
  ["ds:budget", "f:regional"],
  ["ds:macro", "f:regional"],
  ["ds:indicators", "f:regional"],
  ["ds:procurement", "f:regional"],
  ["src:water", "ds:water"],
  ["src:egov", "ds:water"],
  ["ds:water", "f:water"],
  // The transport hub reads the procurement corpus (blob + sub-pages), ИСУН
  // fund_projects (grant basis) and the rail subsidy/ridership files.
  ["ds:transport", "f:transport"],
  ["ds:procurement", "f:transport"],
  ["ds:funds", "f:transport"],
  // The hub's KPI band reads the procurement corpus and ИСУН fund_beneficiaries.
  ["ds:procurement", "f:water"],
  ["ds:funds", "f:water"],
  ["src:culture", "ds:culture"],
  ["ds:culture", "f:culture"],
  ["src:ministries", "ds:pensions"],
  ["ds:pensions", "f:pensions"],
  // The ЗБДОО plan comes from the law in ДВ, not from НОИ's own reports — the
  // execution side (ds:pensions) is the one sourced from the ministries feed.
  ["src:dv", "ds:doo_fund_plan"],
  ["ds:doo_fund_plan", "f:pensions"],
  ["src:dv", "ds:zbdoo_annexes"],
  ["ds:zbdoo_annexes", "f:pensions"],
  ["src:egov", "ds:fy2026_frame"],
  ["ds:fy2026_frame", "f:budget"],
  ["ds:budget", "f:judiciary"],
  ["src:egov", "ds:budget"],
  ["src:egov", "ds:indicators"],
  ["src:egov", "ds:localgov"],
  ["src:eop", "ds:procurement"],
  ["src:aop", "ds:procurement"],
  ["src:kzk", "ds:procurement"],
  // ЦПРС is a QUALIFICATION register rather than another contract feed: it says which
  // construction classes a firm holds and since when, which is what makes „did this
  // contractor hold the required class on the award date?" — the ЗОП eligibility test —
  // answerable. It joins the corpus on contracts.contractor_eik, is ingested under
  // scripts/procurement/ and snapshotted to data/procurement/cprs.json — which is the
  // dataset node's own `path`. Its `skills: ["update-procurement"]` already says as much.
  ["src:cprs", "ds:procurement"],
  // АДФИ is an INSPECTION register, not another contract feed: it says which public
  // bodies were financially inspected, on what ЗДФИ basis and when — the "has this
  // buyer ever been inspected" column on /awarder/:eik. It carries no ЕИК, so it joins
  // the corpus by NAME and refuses on ambiguity, is ingested under scripts/procurement/
  // and snapshotted to data/procurement/adfi.json — inside the dataset node's own `path`.
  ["src:adfi", "ds:procurement"],
  // The АОП experts register is a PEOPLE register attached to procurement, not a
  // contract feed: it says who the state approved to sit on evaluation committees,
  // which is what makes „the same expert wrote the documentation and then judged the
  // bids" answerable. It is historical (every entry expired) and joins the person
  // layer on a two-part name, so it refuses a shared name rather than grading it.
  ["src:aop_experts", "ds:procurement"],
  // ИСУН's clean-delivery lists qualify the FUNDS corpus rather than extending it:
  // they say which of the projects we already hold ended without a financial
  // correction. They join fund_projects on contract_number (the -C## contract-version
  // suffix stripped — on the raw id the join matches 0 of 9,940). Never invert them.
  ["src:isun_clean_delivery", "ds:funds"],
  // TED is the same corpus seen from the EU side rather than a second one: every
  // above-threshold Bulgarian procurement must appear in both, so it exists to make the
  // NATIONAL corpus's completeness checkable — a notice with no counterpart is a gap in
  // our ingest or a procedure that never reached the Bulgarian register. It joins on
  // contracts.awarder_eik (99.8%) and is served from Postgres (ted_notice / ted_coverage,
  // migration 172), like ds:ngo — a dataset node's path need not be a JSON tree.
  ["src:ted", "ds:procurement"],
  ["src:isun", "ds:funds"],
  ["src:opencalls", "ds:opencalls"],
  // Renders on /funds (the band-1 tile) and /funds/calls, both of which live under the `funds`
  // feature node — there is no separate feature for the browse page.
  ["ds:opencalls", "f:funds"],
  // keep.eu → its OWN dataset node. Until 2026-08-31 this edge pointed at
  // ds:funds on the reasoning that a reader looking for "European money for my
  // municipality" looks in one place. That reasoning described a reader, not the
  // data: ИСУН and Interreg are disjoint corpora on different systems
  // (fund_projects holds zero Interreg rows), their totals measure different
  // things — an ИСУН figure is a contract's own value, an Interreg figure one
  // partner's published budget — and funds_fit_basis() ships a basis
  // declaration inside every payload precisely so no consumer merges them. The
  // one-place reading is served by ds:interreg → f:funds below, which puts both
  // corpora on the /funds surface without claiming they are one dataset.
  ["src:keep_eu", "ds:interreg"],
  // The НЗОК/МЗ watchers (nzok_hospital_bmp, nzok_drug_quarterly,
  // nzok_execution_b1, nzok_activities, nzok_drug_unit_prices, mh_eeof_quarterly)
  // live in src:ministries, a 23-source group. A dedicated src:nzok group would
  // be truer — the five corpora added since (TED, АДФИ, ЦПРС, АОП experts, ИСУН
  // clean delivery) each got their own — but splitting an existing group moves
  // watchers between them, so it is left as follow-up rather than folded in here.
  ["src:ministries", "ds:health"],
  ["src:dfz", "ds:agri"],
  ["src:egov", "ds:ngo"],
  ["src:ec_fts", "ds:ngo"],
  // Connection signals: officials (Сметна палата declarations) + magistrates (ИВСС)
  // on NGO governing bodies → ngo_board_links (migration 080).
  ["src:sp", "ds:ngo"],
  ["src:vss", "ds:ngo"],
  ["src:dv", "ds:budget"],
  ["src:zdoi", "ds:zdoi"],
  ["src:ministries", "ds:budget"],
  ["src:ministries", "ds:municipal_fiscal"],
  ["ds:municipal_fiscal", "f:governance"],
  ["ds:municipal_fiscal", "f:budget"],
  ["ds:municipal_fiscal", "f:indicators"],
  ["src:ministries", "ds:macro"],
  ["src:ministries", "ds:localgov"],
  ["src:municipalities", "ds:budget"],
  ["src:municipalities", "ds:localgov"],
  ["src:nsi", "ds:indicators"],
  ["src:nsi", "ds:demographics"],
  ["src:az", "ds:indicators"],
  ["src:grao", "ds:demographics"],
  ["src:eurostat", "ds:macro"],
  ["src:eurostat", "ds:indicators"],
  ["src:eurostat", "ds:budget"],
  ["src:eu_policy_anchors", "ds:budget"],
  ["src:bg_fiscal_anchors", "ds:budget"],
  ["src:intl", "ds:macro"],
  ["src:bnb", "ds:macro"],
  ["src:bnb", "ds:macro_fdi"],
  ["src:kzp", "ds:prices"],
  ["src:oil_bulletin", "ds:prices"],
  ["src:tibg", "ds:localgov"],
  ["src:ipi", "ds:localgov"],
  ["src:pollsters", "ds:polls"],
  ["src:wiki", "ds:polls"],
  ["src:wiki", "ds:macro"],
  ["src:geo", "ds:geo"],

  // datasets → features
  ["ds:elections", "f:elections"],
  // ⚠ THE HUB, not a `/presidential` feature — that surface lands in Tier 5 of
  // docs/plans/presidential-elections-v1.md, and an edge to a route that does not exist
  // would be the map claiming a page, on the one page whose whole purpose is to show what
  // we actually hold.
  //
  // ⚠ WHAT `/elections` DOES WITH IT TODAY IS THE BUNDLED CATALOGUE, not the served tree.
  // The five cycles are in `ELECTION_EVENTS`, so the hub knows them, and a reader arriving
  // with one selected is told by name that it cannot be shown YET rather than that it is
  // unrecognised. Its head band and its search box are both built to answer for a
  // presidential cycle and neither can be reached while the kind is withheld — so an edge
  // justified by those two would be describing Tier 5.
  ["ds:presidential", "f:elections"],
  ["ds:elections", "f:risk"],
  ["ds:elections", "f:polls"],
  ["ds:elections", "f:governance"],
  ["ds:local", "f:local"],
  ["ds:local", "f:governance"],
  ["ds:parliament", "f:parliament"],
  ["ds:parliament", "f:mps"],
  ["ds:connections", "f:mps"],
  ["ds:connections", "f:procurement"],
  ["ds:officials", "f:mps"],
  ["ds:officials", "f:governance"],
  ["ds:financing", "f:financing"],
  ["ds:financing", "f:mps"],
  ["ds:procurement", "f:procurement"],
  ["ds:procurement", "f:mps"],
  ["ds:ngo", "f:ngo"],
  ["ds:ngo", "f:procurement"],
  ["ds:ngo", "f:mps"],
  ["ds:funds", "f:funds"],
  ["ds:funds", "f:mps"],
  ["ds:funds", "f:governance"],
  // Interreg's consumers, each traced to a reader file:
  //   f:funds       src/screens/funds/{InterregTile,FundsInterregScreen,
  //                 FundsInterregIndexScreen,FitResolverTile}.tsx
  //   f:governance  src/screens/myarea/MyAreaInterregTile.tsx
  //   f:procurement src/screens/components/procurement/CompanyInterregTile.tsx
  //   f:culture     src/screens/culture/cultureFundSources.ts (migration 191's
  //                 culture_interreg_thematic) — see the culture block below.
  // No f:ai edge, and the reason is narrow rather than general: AI edges are
  // derived from AI_PATH_RULES, which classifies the BUCKET paths in ai/'s
  // fetchData() calls, and ai/tools/interregArm.ts reads /api/db/interreg-*
  // instead. Being PG-served is not itself disqualifying — ds:prices is
  // PG-served and does carry an f:ai edge, via the fuel.json bucket path.
  ["ds:interreg", "f:funds"],
  ["ds:interreg", "f:governance"],
  ["ds:interreg", "f:procurement"],
  // /culture/funds/interreg reads all three fund corpora side by side
  // (cultureFundSources.ts: isun · agri · interreg, migrations 189-191). All
  // three edges were missing, not just the new one — ds:interreg merely made
  // the gap visible.
  ["ds:interreg", "f:culture"],
  ["ds:funds", "f:culture"],
  ["ds:agri", "f:culture"],
  // ds:health's readers: src/screens/components/procurement/nzok/* and
  // sectorPacks.tsx (the /awarder/121858220 pack) on the procurement surface,
  // src/data/budget/useBudget.tsx on the budget one.
  ["src:vaccines", "ds:vaccines"],
  ["ds:vaccines", "f:health"],
  ["ds:procurement", "f:health"],
  ["ds:health", "f:health"],
  ["ds:health", "f:procurement"],
  ["ds:health", "f:budget"],
  ["ds:agri", "f:agri"],
  ["ds:agri", "f:mps"],
  ["ds:budget", "f:budget"],
  ["ds:budget", "f:governance"],
  ["ds:macro", "f:budget"],
  ["ds:macro", "f:indicators"],
  ["ds:macro", "f:prices"],
  ["ds:macro_fdi", "f:indicators"],
  ["ds:indicators", "f:indicators"],
  ["ds:indicators", "f:governance"],
  ["ds:demographics", "f:elections"],
  ["ds:demographics", "f:risk"],
  ["ds:demographics", "f:governance"],
  ["ds:localgov", "f:governance"],
  ["ds:prices", "f:prices"],
  ["ds:prices", "f:products"],
  ["ds:prices", "f:governance"],
  ["ds:polls", "f:polls"],
  ["ds:polls", "f:elections"],
  ["ds:geo", "f:elections"],
  ["ds:geo", "f:local"],
  ["ds:geo", "f:governance"],
  ["ds:geo", "f:indicators"],
];

export const VIEWS: ViewDef[] = [
  { id: "all", label: { bg: "Всичко", en: "Everything" }, tag: null },
  {
    id: "elections",
    label: { bg: "Избори", en: "Elections" },
    tag: "elections",
  },
  {
    id: "parliament",
    label: { bg: "Парламент", en: "Parliament" },
    tag: "parliament",
  },
  {
    id: "fiscal",
    label: { bg: "Публични пари", en: "Public money" },
    tag: "fiscal",
  },
  {
    id: "local",
    label: { bg: "Местна власт", en: "Local government" },
    tag: "local",
  },
  {
    id: "indicators",
    label: { bg: "Индикатори", en: "Indicators" },
    tag: "indicators",
  },
  { id: "prices", label: { bg: "Цени", en: "Prices" }, tag: "prices" },
];

export const TIERS: { kind: "source" | "dataset" | "feature"; label: Lang }[] =
  [
    { kind: "source", label: { bg: "Източници", en: "Sources" } },
    { kind: "dataset", label: { bg: "Данни", en: "Datasets" } },
    { kind: "feature", label: { bg: "Функции", en: "Features" } },
  ];

/** Guided walkthroughs — each step highlights one node with a short narration. */
export const TOURS: TourDef[] = [
  {
    // The lateral-link tour: five hops that are only reachable BECAUSE the
    // corpora share keys. Every overlap is written as `{{overlap:<link id>}}`
    // and filled in by build_manifest from the link's MEASURED overlap
    // (scripts/data_map/tourText.ts), so the prose cannot drift from the map
    // and a reload needs no re-typing.
    id: "linked",
    title: {
      bg: "Как се свързват данните",
      en: "How the data connects",
    },
    steps: [
      {
        node: "ds:procurement",
        text: {
          bg: "Започваме с обществените поръчки: близо 410 000 договора, всеки с ЕИК на изпълнителя.",
          en: "Start with public procurement: nearly 410,000 contracts, each carrying its contractor's company number.",
        },
      },
      {
        node: "ds:connections",
        text: {
          bg: "Този ЕИК е ключът към Търговския регистър — {{overlap:connections|procurement|eik}} изпълнителя се намират там като фирми със собственици и управители.",
          en: "That company number is the key into the Commerce Registry — {{overlap:connections|procurement|eik}} contractors are found there as companies with owners and directors.",
        },
      },
      {
        node: "ds:funds",
        text: {
          bg: "Същият ключ показва кой получава и европейски средства: {{overlap:connections|funds|eik}} фирми се появяват и в двата масива.",
          en: "The same key shows who also receives EU money: {{overlap:connections|funds|eik}} companies appear in both corpora.",
        },
      },
      {
        node: "ds:interreg",
        text: {
          bg: "Interreg обаче се управлява на друга система и не минава през ИСУН — затова е отделен масив, а двете суми никога не се събират.",
          en: "Interreg, though, runs on a different system and never passes through ИСУН — so it is a separate dataset, and the two totals are never added together.",
        },
      },
      {
        node: "ds:officials",
        text: {
          bg: "А през лицата се затваря кръгът: {{overlap:connections|officials|person_id}} деклариращи публични длъжности се водят и в регистъра на фирмите.",
          en: "And people close the circle: {{overlap:connections|officials|person_id}} officials who file asset declarations also hold a role in the company registry.",
        },
      },
    ],
  },
  {
    id: "ballot",
    title: {
      bg: "Как протоколът става карта",
      en: "How a protocol becomes a map",
    },
    steps: [
      {
        node: "src:cik",
        text: {
          bg: "Всичко започва в ЦИК: след всеки вот протоколите на секционните комисии се публикуват на results.cik.bg.",
          en: "Everything starts at the election commission: after every vote the section protocols are published on results.cik.bg.",
        },
      },
      {
        node: "ds:elections",
        text: {
          bg: "Пайплайнът ги превръща в единен масив — резултати по секция, населено място, община и област, за всеки вот от 2005 г. насам.",
          en: "The pipeline turns them into one dataset — results by section, settlement, municipality and region, for every vote since 2005.",
        },
      },
      {
        node: "f:elections",
        text: {
          bg: "Върху него стъпват интерактивните карти — от националното ниво чак до всяка отделна секция.",
          en: "The interactive maps stand on top of it — from the national level all the way down to each individual section.",
        },
      },
      {
        node: "f:risk",
        text: {
          bg: "Същите числа захранват и рисковите анализи — Бенфорд отклонения, клъстери на контролиран вот, повторни преброявания.",
          en: "The same numbers also power the risk analysis — Benford deviations, controlled-voting clusters, recount shifts.",
        },
      },
      {
        node: "f:ai",
        text: {
          bg: "А AI асистентът отговаря на въпроси върху същите данни — с точните числа от протоколите.",
          en: "And the AI assistant answers questions over the same data — with the exact numbers from the protocols.",
        },
      },
    ],
  },
  {
    id: "money",
    title: {
      bg: "Пътят на публичните пари",
      en: "Following the public money",
    },
    steps: [
      {
        node: "src:dv",
        text: {
          bg: "Законът за бюджета се обнародва в Държавен вестник — с трансферите към общините и инвестиционната програма по проекти.",
          en: "The budget law is promulgated in the State Gazette — with the municipal transfers and the per-project investment programme.",
        },
      },
      {
        node: "src:egov",
        text: {
          bg: "Касовото изпълнение, обществените поръчки и общинските бюджети идват от националния портал за отворени данни.",
          en: "Cash execution, public procurement and municipal budgets come from the national open-data portal.",
        },
      },
      {
        node: "ds:budget",
        text: {
          bg: "Планът се сверява с изпълнението — по министерства, програми и капиталови проекти, до ниво община.",
          en: "The plan is reconciled against execution — by ministry, programme and capital project, down to municipality level.",
        },
      },
      {
        node: "f:budget",
        text: {
          bg: "Резултатът: бюджетът във визуален вид плюс данъчният симулатор „какво ако“.",
          en: "The result: the budget made visual, plus the what-if tax simulator.",
        },
      },
      {
        node: "f:governance",
        text: {
          bg: "И всичко се връзва по места — таблото на твоята община показва нейните пари, проекти и поръчки.",
          en: "And it all ties back to places — your municipality's dashboard shows its money, projects and contracts.",
        },
      },
    ],
  },
  {
    id: "prices",
    title: {
      bg: "Цените: от рафта до екрана",
      en: "Prices: from the shelf to the screen",
    },
    steps: [
      {
        node: "src:kzp",
        text: {
          bg: "КЗП публикува всеки ден 1,45 млн. цени от 207 търговски вериги — отворен файл на kolkostruva.bg.",
          en: "The consumer-protection commission publishes 1.45M prices from 207 retail chains every day — an open file on kolkostruva.bg.",
        },
      },
      {
        node: "ds:prices",
        text: {
          bg: "Пайплайнът ги агрегира по населено място и продукт — мин/средна/макс цена и индекси от въвеждането на еврото.",
          en: "The pipeline aggregates them by settlement and product — min/average/max prices and indices since euro adoption.",
        },
      },
      {
        node: "f:prices",
        text: {
          bg: "Така виждаш къде кошницата е скъпа и къде — не, и как се движат цените след еврото.",
          en: "So you can see where the basket is expensive and where it is not — and how prices move after the euro.",
        },
      },
      {
        node: "f:governance",
        text: {
          bg: "Цените влизат и в таблото на твоето населено място — редом с данъците и бюджета му.",
          en: "Prices also feed your place's dashboard — right next to its taxes and budget.",
        },
      },
    ],
  },
];
