// State budget, macro indicators, regional/municipal indicators, social funds.

import {
  currentYear,
  derive,
  listDir,
  ingest,
  pnpm,
  tsx,
  verify,
} from "../build";
import { noiYearsLoaded, outputLacks } from "../gates";
import { coversQuarter } from "../drop_rules";
import type { Handler } from "../types";

const KFP = [
  "egov_budget_execution",
  "ministry_execution_reports",
  "iisda_doklad",
  "minfin_program_otchet",
  "mfa_program_otchet",
  "budget_law",
  "dv_laws",
] as const;
const REVENUE = ["customs_revenue", "nap_annual"] as const;
const POLICY = [
  "eurostat_policy",
  "policy_baseline_local",
  "customs_revenue",
  "nap_annual",
] as const;

/** The five simulator anchors whose check is fully automatic: exit 0 stamps the
 *  marker itself, exit 1 means a curated constant drifted and a human edits it. */
const anchor = (source: string): Handler => ({
  id: source,
  runner: "script",
  stamp: "self",
  sources: [source],
  steps: [
    verify(
      "check_policy_anchors",
      tsx(
        "scripts/budget/check_policy_anchors.ts",
        "--source",
        source,
        "--stamp",
      ),
      {
        operatorExit: {
          codes: [1],
          instruction: `Simulator anchor ${source} moved: update the curated constant(s) the line below names, re-run the smoke tests it lists, then \`pnpm exec tsx scripts/budget/check_policy_anchors.ts --source ${source} --stamp\``,
          detail: /\b(DRIFT|FAIL)\b/,
        },
      },
    ),
  ],
  changelog: "none",
  outputs: [],
});

export const BUDGET_MACRO: Handler[] = [
  {
    id: "update-budget",
    skill: "update-budget",
    // Still delegated — FINDING-004/005/006: new Доклад years, NOI_STATB_URL quarters and the budget-law work after the ack are hand-kept, and the admin-grain sanity warning is read by eye.
    runner: "skill",
    sources: [
      ...KFP,
      ...REVENUE,
      "eurostat_policy",
      "policy_baseline_local",
      "dv_investment_annex",
      "ipop_mrrb",
      "capital_programs",
      "egov_municipal_execution",
    ],
    needs: ["pg-local"],
    steps: [
      ingest("budget:ingest", pnpm("budget:ingest"), {
        on: KFP,
        timeoutMin: 60,
      }),
      derive(
        "write_fy2026_frame",
        tsx("scripts/budget/__write_fy2026_frame.ts"),
        { on: ["egov_budget_execution"] },
      ),
      ingest("budget:revenue-breakdown", pnpm("budget:revenue-breakdown"), {
        on: REVENUE,
      }),
      derive(
        "run_consumption_coicop",
        tsx("scripts/budget/run_consumption_coicop.ts"),
        { on: POLICY },
      ),
      derive(
        "run_policy_baseline",
        tsx("scripts/budget/run_policy_baseline.ts"),
        { on: POLICY },
      ),
      ingest(
        "municipal_execution",
        tsx("scripts/budget/municipal_execution/ingest.ts", "--all"),
        { on: ["egov_municipal_execution"], timeoutMin: 60 },
      ),
      // The parser reads a cached CSV and defaults to 2025: fetch today's
      // export first and name the year, or every flip re-parses a stale file.
      ingest("ipop:fetch", pnpm("ipop:fetch"), { on: ["ipop_mrrb"] }),
      ingest("ipop:ingest", tsx("scripts/budget/ipop/ingest.ts"), {
        on: ["ipop_mrrb"],
        args: (ctx) => ["--year", currentYear(ctx)],
      }),
      derive("db:load:budget:pg", pnpm("db:load:budget:pg")),
      derive("db:load:budget-muni:pg", pnpm("db:load:budget-muni:pg")),
      derive("db:load:budget-hub:pg", pnpm("db:load:budget-hub:pg")),
      // Приложение № 2 към чл. 110 — named investment projects, parsed from the
      // law HTML budget:ingest caches.
      derive("db:load:budget-named:pg", pnpm("db:load:budget-named:pg")),
      // ПМС spending decrees: walk DV material ids published since the last run
      // (resumable; exit 2 = some ids failed and are retried next time; exit 3 = DV
      // stopped answering, which fails the step), then load.
      ingest("budget:dv-decrees", pnpm("budget:dv-decrees"), {
        okExit: [2],
        timeoutMin: 60,
      }),
      derive("db:load:budget-decrees:pg", pnpm("db:load:budget-decrees:pg")),
    ],
    operator: [
      {
        id: "budget-law-constants",
        on: ["budget_law", "dv_laws"],
        instruction:
          "A budget law was promulgated: resolve its idMat, edit scripts/budget/fetch_sources.ts and re-verify the statutory constants.",
        blocks: "arm",
        resolve:
          "Open the promulgated law on dv.parliament.bg (the idMat the watcher found) and confirm it is a STATE BUDGET law (ЗДБРБ) or its amendment — not ЗБДОО/ЗБНЗОК or an unrelated act. If unrelated, ack with that note. If it is the budget law, cross-check promulgation (ДВ брой, date) against parliament.bg / minfin.bg press; a fresh ЗДБРБ needs the constants re-verified by the operator — leave it.",
      },
      {
        id: "investment-annex-pdf",
        on: ["dv_investment_annex"],
        instruction:
          "Fetch the Приложение III PDF, add it to the SOURCES maps and run scripts/budget/investment_program/__write_program.ts.",
        blocks: "arm",
        resolve:
          "Run `pnpm run pipeline:triage`: a `transient` or `validator-noise` flip (a failed probe, an ETag suffix moving while size and Last-Modified did not) is the probe, not the upstream — ack with that note. A `content` flip: read the law the annex belongs to on dv.parliament.bg and check whether it carries a Приложение (ЗДБРБ 2026, ДВ бр. 69/2026, has NONE — чл. 113 has the Council of Ministers select projects from the 2025 annex by РМС). No new annex → ack. A genuinely new or re-published annex PDF → leave for the operator.",
      },
      {
        id: "capital-programmes",
        on: ["capital_programs"],
        instruction:
          "Download each changed município's capital programme and run its scripts/budget/capital_programs/<muni>.ts parser (OCR pre-step for scan sources), then scripts/budget/capital_programs/__shrink_for_tile.ts.",
        blocks: "arm",
        resolve:
          "Run `pnpm run pipeline:triage`: when every moved município signature went err:/status: → good or good → err:/status: (a host that refused one run), nothing upstream changed — ack. When a good signature changed (new size/date), open that município's programme page, confirm a new/amended capital programme for a year we track was published (search the município site and press if the PDF is ambiguous), and leave the download + parse for the operator.",
      },
      {
        id: "revenue-new-year",
        on: REVENUE,
        instruction:
          "On a new report year: add the PDF URL to the catalogue and hand-refresh data/budget/agencies/{nap,customs}.json, then db:gen-sector-stats.",
        blocks: "nothing",
        resolve:
          "Check customs.bg (Митническа хроника) and nra.bg (Годишен отчет) for a report YEAR newer than data/budget/revenue_breakdown/. If the flip is the same year re-uploaded, or a non-annual document, ack with that note. A new year's report → leave for the operator.",
      },
      {
        id: "execution-report-catalogue",
        on: ["minfin_program_otchet", "mfa_program_otchet"],
        instruction:
          "Backfill the new programme report and extend EXECUTION_REPORTS (WAF-blocked PDFs need a browser download into raw_data/budget/).",
        blocks: "arm",
        resolve:
          "Open the ministry's programme-budget page: if the flip is a quarterly/semester report or a re-upload of a year already in EXECUTION_REPORTS, ack with that note. A new ANNUAL отчет year → leave for the operator (WAF-blocked PDFs need a browser download).",
      },
    ],
    publish: {
      paths: ["budget"],
      cloud: [
        "pnpm run db:load:place-dim:pg:cloud",
        "pnpm run db:load:budget:pg:cloud",
        "pnpm run db:load:budget-muni:pg:cloud",
        "pnpm run db:load:budget-hub:pg:cloud",
        "pnpm run db:load:budget-named:pg:cloud",
        "pnpm run db:load:budget-decrees:pg:cloud",
        "pnpm run db:load:agri-hub-stats:pg:cloud",
      ],
    },
    never: [
      "Re-seed a canary only on a confirmed upstream change.",
      "Never loosen a policy-baseline tolerance to make it pass — fix the constant.",
    ],
    changelog: "orchestrator",
    followUps: ["sector-stats"],
    outputs: ["data/budget", "data/budget_laws.json"],
  },
  {
    id: "update-budget-municipal-fiscal",
    skill: "update-budget",
    runner: "script",
    sources: ["municipal_fiscal_due"],
    needs: ["pg-local"],
    steps: [
      ingest(
        "municipal_fiscal:ingest",
        tsx("scripts/budget/municipal_fiscal/ingest.ts"),
      ),
      derive(
        "db:load:municipal-fiscal:pg",
        pnpm("db:load:municipal-fiscal:pg"),
      ),
      derive("macro:municipal-stocks", pnpm("macro:municipal-stocks")),
    ],
    operator: [
      {
        id: "minfin-fiscal-workbooks",
        instruction:
          "Download the quarter's МФ financial-indicator workbooks (Cloudflare Turnstile — a browser is required).",
        url: "https://www.minfin.bg/bg/810",
        dropDir: "data/_cache/minfin_municipal_fiscal",
        blocks: "handler",
        // Done = a workbook covering the due quarter is on disk, by the same
        // highest-quarter-token rule the ingest uses (МФ's names vary). An ack
        // cannot stand in: it would stamp a quarter that was never loaded.
        done: (ctx) =>
          coversQuarter(
            listDir("data/_cache/minfin_municipal_fiscal"),
            ctx.meta("municipal_fiscal_due")?.due,
          ),
      },
    ],
    publish: {
      paths: ["macro.json"],
      cloud: [
        "pnpm run db:load:place-dim:pg:cloud",
        "pnpm run db:load:municipal-fiscal:pg:cloud",
      ],
    },
    changelog: "orchestrator",
    outputs: ["data/budget/municipal_fiscal", "data/macro.json"],
  },
  anchor("eu_tax_rates"),
  anchor("eu_excise_rates"),
  anchor("eu_alcohol_excise"),
  anchor("nato_defence"),
  anchor("ec_forecast_bg"),
  {
    id: "update-macro",
    skill: "update-macro",
    runner: "script",
    sources: [
      "eurostat",
      "ec_budget_per_ms",
      "worldbank_wgi",
      "transparency_cpi",
      "eurobarometer",
      "bnb_auctions",
      "minfin_eurobond",
      "bnb_fdi",
      "minfin_mreports",
      "eurostat_food_pli",
    ],
    steps: [
      ingest(
        "fetch_fiscal_reserve",
        tsx("scripts/macro/fetch_fiscal_reserve.ts"),
        { on: ["minfin_mreports"] },
      ),
      ingest("fetch_bnb_auctions", tsx("scripts/macro/fetch_bnb_auctions.ts"), {
        on: ["bnb_auctions"],
      }),
      ingest("fetch_bnb_fdi", tsx("scripts/macro/fetch_bnb_fdi.ts"), {
        on: ["bnb_fdi"],
      }),
      // The assembler: every other macro fetch feeds it, so it always runs.
      ingest("fetch_eurostat", tsx("scripts/macro/fetch_eurostat.ts"), {
        timeoutMin: 45,
      }),
      ingest("fetch_cofog", tsx("scripts/macro/fetch_cofog.ts"), {
        on: ["eurostat"],
      }),
      ingest("fetch_eu_peers", tsx("scripts/macro/fetch_eu_peers.ts"), {
        on: ["eurostat", "worldbank_wgi"],
        timeoutMin: 45,
      }),
      ingest("fetch_food_pli", tsx("scripts/macro/fetch_food_pli.ts"), {
        on: ["eurostat", "eurostat_food_pli"],
      }),
      derive("admin:build-context", pnpm("admin:build-context"), {
        on: ["eurostat"],
      }),
      // The SILC poverty-impact series (data/social) moves with eurostat.
      ingest(
        "social:poverty_impact",
        tsx("scripts/social/fetch_poverty_impact.ts"),
        { on: ["eurostat"] },
      ),
    ],
    operator: [
      {
        id: "ti-cpi-paste",
        on: ["transparency_cpi"],
        instruction:
          "Paste the new TI CPI {year, value} into the TI_CPI constant in scripts/macro/fetch_eurostat.ts.",
        blocks: "arm",
        resolve:
          "Read Bulgaria's score and year on transparency.org's CPI page and confirm it in a second source (TI Bulgaria / bTV / mediapool). If the year is already in TI_CPI, ack. If both sources agree on a NEW year's integer score, add it to TI_CPI, run the handler's ingest (`pnpm run pipeline:ingest --only update-macro`), commit by pathspec and ack with both URLs. Any disagreement → leave.",
      },
      {
        id: "eurobarometer-paste",
        on: ["eurobarometer"],
        instruction:
          "Read QA6 from the new Standard Eurobarometer and paste it into fetch_eurostat.ts.",
        blocks: "arm",
        resolve:
          "Find the new Standard Eurobarometer's Bulgaria factsheet / annex on europa.eu and read QA6 for BG. If the wave is already in fetch_eurostat.ts, ack. If the value is read verbatim from the EC publication (not a press paraphrase), paste it, run the macro ingest, commit by pathspec and ack citing the document. Unclear question numbering → leave.",
      },
      {
        id: "ec-budget-per-ms",
        on: ["ec_budget_per_ms"],
        instruction:
          "Read the EC per-member-state XLSX and patch EU_FUNDS / EU_CONTRIBUTION.",
        blocks: "arm",
      },
      {
        id: "eurobond-emission",
        on: ["minfin_eurobond"],
        instruction: "Hand-add the new emission to data/debt-emissions.json.",
        blocks: "arm",
        resolve:
          "Confirm the emission on minfin.bg's press release AND an independent report (BNB / Reuters / capital.bg): amount, currency, coupon, maturity, settlement date. Both agree → add it to data/debt-emissions.json, commit by pathspec and ack with both URLs. A tap/re-opening or any disagreement → leave.",
      },
    ],
    publish: {
      paths: [
        "macro.json",
        "macro_fdi.json",
        "macro_peers.json",
        "cofog.json",
        "debt-emissions.json",
        "debt-emissions-domestic.json",
        "administration",
        "social/poverty_impact.json",
      ],
    },
    changelog: "orchestrator",
    followUps: ["price-hub-payloads"],
    outputs: [
      "data/macro.json",
      "data/macro_fdi.json",
      "data/macro_peers.json",
      "data/cofog.json",
      "data/debt-emissions.json",
      "data/debt-emissions-domestic.json",
      "data/administration",
      "data/social/poverty_impact.json",
    ],
  },
  {
    id: "update-indicators",
    skill: "update-indicators",
    runner: "script",
    sources: [
      "indicators_az",
      "indicators_mon_dzi",
      "indicators_nsi_pop",
      "indicators_nsi_vital",
    ],
    steps: [
      ingest("indicators:fetch", tsx("scripts/indicators/fetch.ts"), {
        timeoutMin: 45,
      }),
    ],
    operator: [
      {
        id: "indicator-name-aliases",
        instruction:
          "If the fetch reports unmatched municipalities, add them to scripts/indicators/sources/_name_aliases.json.",
        blocks: "nothing",
      },
    ],
    publish: { paths: ["indicators", "indicators.json"] },
    gates: [
      outputLacks(
        "indicators-all-matched",
        /, [1-9]\d* unmatched/,
        "every unmatched municipality needs a scripts/indicators/sources/_name_aliases.json entry",
      ),
    ],
    changelog: "orchestrator",
    outputs: ["data/indicators", "data/indicators.json"],
  },
  {
    id: "update-regional",
    skill: "update-regional",
    runner: "script",
    sources: ["eurostat_regional", "nsi_regional", "indicators_az"],
    // Reads the АЗ XLSX update-indicators caches.
    after: ["update-indicators"],
    steps: [
      ingest("regional:eurostat", tsx("scripts/regional/fetch_eurostat.ts")),
      ingest("regional:az", tsx("scripts/regional/fetch_az_oblast.ts")),
      ingest("regional:nsi", tsx("scripts/regional/fetch_nsi.ts")),
    ],
    publish: { paths: ["regional.json"] },
    changelog: "orchestrator",
    outputs: ["data/regional.json"],
  },
  {
    id: "update-schools",
    skill: "update-schools",
    runner: "script",
    sources: ["indicators_mon_dzi", "indicators_mon_nvo"],
    needs: ["pg-local"],
    // The ДЗИ CSVs come from update-indicators.
    after: ["update-indicators"],
    steps: [
      ingest("schools:fetch_nvo", tsx("scripts/schools/fetch_nvo.ts")),
      derive("schools:build_index", tsx("scripts/schools/build_index.ts")),
      derive("schools:match_eik", tsx("scripts/schools/match_eik.ts")),
      derive(
        "gen_school_context",
        tsx("scripts/education/gen_school_context.ts"),
      ),
      derive(
        "gen_textbook_market",
        tsx("scripts/education/gen_textbook_market.ts"),
      ),
      derive("db:load:schools:pg", pnpm("db:load:schools:pg")),
    ],
    publish: {
      paths: ["schools", "education"],
      cloud: ["pnpm run db:load:schools:pg:cloud"],
    },
    changelog: "orchestrator",
    outputs: ["data/schools", "data/education"],
  },
  {
    id: "update-administration",
    skill: "update-administration",
    runner: "script",
    sources: [
      "iisda_services",
      "eurostat_egov",
      "eurostat_digital_skills",
      "iisda_doklad",
    ],
    needs: ["pg-local"],
    // parse_service_quality reads the Доклад text update-budget caches.
    after: ["update-budget", "update-macro"],
    steps: [
      ingest("admin:fetch_egov", tsx("scripts/administration/fetch_egov.ts")),
      ingest(
        "admin:fetch_digital_skills",
        tsx("scripts/administration/fetch_digital_skills.ts"),
      ),
      ingest(
        "admin:fetch_services",
        tsx("scripts/administration/fetch_services.ts"),
      ),
      derive(
        "admin:parse_service_quality",
        tsx("scripts/administration/parse_service_quality.ts"),
      ),
      derive("admin:build-context", pnpm("admin:build-context")),
      derive("db:load:admin-services:pg", pnpm("db:load:admin-services:pg")),
      ingest("admin:eforms", pnpm("admin:eforms")),
      derive(
        "db:load:admin-service-requests:pg",
        pnpm("db:load:admin-service-requests:pg"),
      ),
    ],
    publish: {
      paths: ["administration"],
      cloud: [
        "pnpm run db:load:admin-services:pg:cloud",
        "pnpm run db:load:admin-service-requests:pg:cloud",
      ],
    },
    changelog: "orchestrator",
    outputs: ["data/administration"],
  },
  {
    id: "update-social",
    skill: "update-social",
    // Still delegated — FINDING-009: the verifiers re-check the curated year, so a NEW annual report passes unread.
    runner: "skill",
    // `eurostat` is NOT a source here: it moves almost daily, and routing it
    // would re-queue this whole handler every night. Its SILC step rides
    // update-macro instead (the shadow run against the LLM trace found this).
    sources: ["asp_benefits", "git_inspections"],
    steps: [
      verify("social:asp", tsx("scripts/social/fetch_asp_benefits.ts"), {
        on: ["asp_benefits"],
        needs: ["egress:bg"],
      }),
      verify("social:git", tsx("scripts/social/fetch_git_inspections.ts"), {
        on: ["git_inspections"],
        needs: ["egress:bg"],
      }),
    ],
    operator: [
      {
        id: "social-curated-drift",
        on: ["asp_benefits", "git_inspections"],
        instruction:
          "The verifier flagged a curated figure: read the source PDF and edit data/social/*.json (or fix the regex on a ⚠).",
        blocks: "nothing",
      },
    ],
    publish: { paths: ["social"] },
    gates: [
      outputLacks(
        "social-curated-current",
        /✗/,
        "a curated figure no longer matches the source report — update data/social/*.json",
      ),
    ],
    changelog: "orchestrator",
    outputs: ["data/social"],
  },
  {
    id: "update-noi",
    skill: "update-noi",
    runner: "script",
    sources: ["nssi_b1", "nssi_yearbook", "kfn_pensions"],
    steps: [
      ingest(
        "noi:write_funds",
        tsx("scripts/budget/noi/__write_funds.ts", "--fetch"),
        { on: ["nssi_b1"] },
      ),
      // The yearbook ZIP and the КФН quarterly archive both GET cleanly, so
      // their fetch is a step rather than an operator item: each writer
      // fetches only what moved and never overwrites a cache with an error page.
      ingest(
        "noi:write_pensions",
        tsx("scripts/budget/noi/__write_pensions.ts", "--fetch"),
        { on: ["nssi_yearbook"] },
      ),
      derive("noi:pensioners-by-tp", pnpm("noi:pensioners-by-tp"), {
        on: ["nssi_yearbook"],
      }),
      ingest("kfn:fetch", pnpm("kfn:fetch"), { on: ["kfn_pensions"] }),
    ],
    gates: [noiYearsLoaded(["nssi_b1"])],
    publish: { paths: ["budget"] },
    changelog: "orchestrator",
    outputs: ["data/budget/noi", "data/budget/kfn"],
  },
  {
    id: "update-nzok",
    skill: "update-nzok",
    runner: "script",
    sources: [
      "nzok_hospital_bmp",
      "nzok_drug_quarterly",
      "nzok_drug_unit_prices",
      "nzok_execution_b1",
      "mh_eeof_quarterly",
      "nzok_activities",
      "nzok_nrd_tariffs",
    ],
    needs: ["pg-local"],
    steps: [
      ingest("data:nzok --hospitals", pnpm("data:nzok", "--hospitals"), {
        on: ["nzok_hospital_bmp"],
      }),
      derive("db:load:nzok-hospital:pg", pnpm("db:load:nzok-hospital:pg"), {
        on: ["nzok_hospital_bmp"],
      }),
      derive(
        "db:load:nzok-hospital-map:pg",
        pnpm("db:load:nzok-hospital-map:pg"),
        { on: ["nzok_hospital_bmp"] },
      ),
      // `--drugs` writes drug_reimbursement.json only; the quarterly loader
      // reads drug_quarterly.json, which only `--drug-quarterly` writes.
      ingest(
        "data:nzok --drugs",
        pnpm("data:nzok", "--drugs", "--drug-quarterly"),
        {
          on: ["nzok_drug_quarterly"],
        },
      ),
      derive(
        "db:load:nzok-drug-quarterly:pg",
        pnpm("db:load:nzok-drug-quarterly:pg"),
        { on: ["nzok_drug_quarterly"] },
      ),
      ingest("data:nzok --execution", pnpm("data:nzok", "--execution"), {
        on: ["nzok_execution_b1"],
      }),
      ingest("data:nzok --drug-prices", pnpm("data:nzok", "--drug-prices"), {
        on: ["nzok_drug_unit_prices"],
      }),
      derive(
        "db:load:nzok-drug-prices:pg",
        pnpm("db:load:nzok-drug-prices:pg"),
        { on: ["nzok_drug_unit_prices"] },
      ),
      ingest("data:nzok --eeof", pnpm("data:nzok", "--eeof"), {
        on: ["mh_eeof_quarterly"],
      }),
      derive("db:load:nzok-financials:pg", pnpm("db:load:nzok-financials:pg"), {
        on: ["mh_eeof_quarterly"],
      }),
      ingest("data:nzok --activities", pnpm("data:nzok", "--activities"), {
        on: ["nzok_activities"],
      }),
      derive("db:load:nzok-activities:pg", pnpm("db:load:nzok-activities:pg"), {
        on: ["nzok_activities"],
      }),
    ],
    operator: [
      {
        id: "nzok-nrd-tariffs",
        on: ["nzok_nrd_tariffs"],
        instruction:
          "A new НРД/amendment PDF: `pnpm exec tsx scripts/nzok/write_pathway_tariffs.ts --annex <pdf-url> --dump --nrd-year <Y>` (add --bgn before 2026), check the dump by hand, iterate with --from-dump, then `pnpm run db:load:nzok-tariffs:pg` and ack.",
        blocks: "arm",
      },
    ],
    publish: {
      paths: ["budget", "data-changes.json"],
      cloud: [
        {
          run: "pnpm run db:load:nzok-hospital:pg:cloud",
          on: ["nzok_hospital_bmp"],
        },
        {
          run: "pnpm run db:load:nzok-hospital-map:pg:cloud",
          on: ["nzok_hospital_bmp"],
        },
        {
          run: "pnpm run db:load:nzok-drug-quarterly:pg:cloud",
          on: ["nzok_drug_quarterly"],
        },
        {
          run: "pnpm run db:load:nzok-drug-prices:pg:cloud",
          on: ["nzok_drug_unit_prices"],
        },
        {
          run: "pnpm run db:load:nzok-financials:pg:cloud",
          on: ["mh_eeof_quarterly"],
        },
        {
          run: "pnpm run db:load:nzok-activities:pg:cloud",
          on: ["nzok_activities"],
        },
        {
          run: "pnpm run db:load:nzok-tariffs:pg:cloud",
          on: ["nzok_nrd_tariffs"],
        },
      ],
    },
    changelog: "self",
    // The /sector/health hub blob reads nzok_hospital_payments and
    // nzok_drug_quarterly (and the committed B1 execution history).
    followUps: ["health-hub-stats"],
    outputs: ["data/budget/nzok", "data/data-changes.json"],
  },
  {
    // Three of the six sources keep no history
    // (НЗИС year-to-date counters, the weekly СЕСПА list, the two НЦЗПБ weeks
    // on show), so the snapshot writer is the only record of them: it runs on
    // ANY flip and appends to data/health/vaccines/*.jsonl, never rewrites.
    id: "update-vaccines",
    runner: "script",
    sources: [
      "his_immunizations_daily",
      "his_immunization_app",
      "ial_shortage_list",
      "ncipd_flu_weekly",
      "eurostat_vaccine_trade",
      "eurostat_flu_coverage",
    ],
    needs: ["egress:bg"],
    // One step per part, so a flip re-captures only what moved — the Comext
    // part alone is twenty requests and the info-app a multi-MB decode.
    steps: [
      ingest(
        "vaccines:snapshot --only his",
        pnpm("vaccines:snapshot", "--only", "his"),
        {
          on: ["his_immunizations_daily"],
        },
      ),
      ingest(
        "vaccines:snapshot --only infoapp",
        pnpm("vaccines:snapshot", "--only", "infoapp"),
        { on: ["his_immunization_app"] },
      ),
      ingest(
        "vaccines:snapshot --only sespa",
        pnpm("vaccines:snapshot", "--only", "sespa"),
        { on: ["ial_shortage_list"] },
      ),
      ingest(
        "vaccines:snapshot --only ncipd",
        pnpm("vaccines:snapshot", "--only", "ncipd"),
        { on: ["ncipd_flu_weekly"] },
      ),
      ingest(
        "vaccines:snapshot --only eurostat",
        pnpm("vaccines:snapshot", "--only", "eurostat"),
        { on: ["eurostat_vaccine_trade", "eurostat_flu_coverage"] },
      ),
      derive("db:load:vaccines:pg", pnpm("db:load:vaccines:pg")),
    ],
    publish: {
      cloud: [
        "pnpm run db:load:place-dim:pg:cloud",
        "pnpm run db:load:vaccines:pg:cloud",
      ],
    },
    changelog: "orchestrator",
    outputs: ["data/health/vaccines"],
  },
];
