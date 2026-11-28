// Eurostat macro indicator watcher. We fingerprint each of the macro datasets
// rendered on /governments individually, so the watch report can name the
// dataset that moved rather than a generic "macro update".
//
// The fingerprint is a sha256 of `dataset:updated|dataset:updated|...` so any
// upstream release flips it. `meta.datasets` stores the per-dataset map so
// `describe()` can diff old vs. new and surface only the changed entries.

import { createHash } from "crypto";
import type { WatchSource, Fingerprint, WatchState } from "../types";
import { fetchJson } from "../fingerprint";

interface EurostatResponse {
  updated?: string;
  extension?: { updated?: string };
}

// Subset of macro datasets we care about for /governments. Each is queried
// with `lastTimePeriod=1` so the response is one row — we only need the
// `updated` metadata, not the values.
//
// HICP sub-components (food/energy/services/core) and youth unemployment all
// live inside datasets already tracked here (prc_hicp_minr / une_rt_q), so
// they're covered without separate entries.
const DATASETS: { code: string; query: string }[] = [
  {
    code: "namq_10_gdp",
    query: "geo=BG&unit=CLV_PCH_SM&na_item=B1GQ&s_adj=SCA&freq=Q",
  },
  { code: "prc_hicp_minr", query: "geo=BG&unit=RCH_A&coicop18=TOTAL" },
  {
    code: "une_rt_q",
    query: "geo=BG&unit=PC_ACT&age=Y15-74&sex=T&s_adj=SA&freq=Q",
  },
  {
    // Monthly unemployment (une_rt_m). Distinct dataset from une_rt_q with its
    // own monthly release cadence — feeds the monthly-first unemployment line
    // (unemploymentMonthly) + the latestMonthly callout on /indicators/economy.
    // Tracked separately so an intra-quarter monthly release still flags.
    code: "une_rt_m",
    query: "geo=BG&unit=PC_ACT&age=TOTAL&sex=T&s_adj=SA&freq=M",
  },
  {
    // Employment + activity rate (lfsi_emp_q). One dataset-level `updated`
    // covers both indic_em cuts (EMP_LFS / ACT) — feeds the labour-market
    // participation panel + its EU-peer overlay (fetch_eu_peers.ts).
    code: "lfsi_emp_q",
    query:
      "geo=BG&indic_em=EMP_LFS&s_adj=SA&sex=T&age=Y20-64&unit=PC_POP&freq=Q",
  },
  {
    // Labour-market slack (lfsi_sla_a, annual) — the broad "true unemployment"
    // callout on /indicators/economy + its EU-peer average (fetch_eu_peers.ts).
    code: "lfsi_sla_a",
    query: "geo=BG&wstatus=SLACK&sex=T&age=Y20-64&unit=PC_ELF&freq=A",
  },
  {
    code: "gov_10q_ggdebt",
    query: "geo=BG&unit=PC_GDP&sector=S13&na_item=GD&freq=Q",
  },
  {
    code: "gov_10q_ggnfa",
    query: "geo=BG&unit=PC_GDP&sector=S13&na_item=B9&s_adj=SCA&freq=Q",
  },
  {
    // Annual EDP notification — the authoritative per-year ESA deficit ratio
    // (drives the ЕСС bar/tooltip on /indicators/budgets). Released on the
    // April/October EDP cycle, a different cadence from the quarterly GFS
    // datasets above, so it gets its own fingerprint entry.
    code: "gov_10dd_edpt1",
    query: "geo=BG&na_item=B9&sector=S13&unit=PC_GDP&freq=A",
  },
  {
    code: "ei_bpm6ca_q",
    query:
      "geo=BG&unit=PC_GDP&s_adj=NSA&sector10=S1&sectpart=S1&partner=WRL_REST&stk_flow=BAL&bop_item=CA&freq=Q",
  },
  // Activity + sentiment (Phase 3).
  {
    code: "sts_inpr_q",
    query: "geo=BG&indic_bt=PRD&nace_r2=B-D&s_adj=SCA&unit=I21&freq=Q",
  },
  {
    code: "sts_trtu_m",
    query: "geo=BG&indic_bt=VOL_SLS&nace_r2=G&s_adj=SCA&unit=I21",
  },
  { code: "ei_bssi_m_r2", query: "geo=BG&indic=BS-ESI-I&s_adj=SA" },
  // Social (Phase 4).
  { code: "prc_hpi_q", query: "geo=BG&purchase=TOTAL&unit=RCH_A&freq=Q" },
  { code: "ilc_di12", query: "geo=BG&statinfo=GINI_HND&age=TOTAL" },
  // Phase 4 addendum.
  {
    // At-risk-of-poverty rate (60% of median). Eurostat restructured this
    // dataset on 2026-06-10: the old `indic_il=LI_R_MD60` dimension was
    // dropped in favour of `rskpovth` (threshold band: B_60 = below 60% of
    // median) + `statinfo` (MED_EI = median equivalised-income basis).
    code: "ilc_li02",
    query:
      "geo=BG&rskpovth=B_60&statinfo=MED_EI&sex=T&age=TOTAL&unit=PC&freq=A",
  },
  // EU peer-comparison dashboard (/indicators/compare) — three SILC tables
  // and demographic life expectancy. All pulled per-peer by
  // scripts/macro/fetch_eu_peers.ts (annual pass), so any upstream release
  // should trigger update-macro to re-fetch the per-peer + 27-member rank.
  // Dataset-level `updated` is geo-independent, so fingerprinting on BG
  // catches releases that also move the peer values.
  {
    // S80/S20 income quintile share ratio — ilc_di11 IS the ratio table,
    // not a "distribution of income" table (the label is misleading). No
    // indic_il dim; restrict to overall-population totals.
    code: "ilc_di11",
    query: "geo=BG&age=TOTAL&sex=T&freq=A",
  },
  {
    // AROPE — at-risk-of-poverty-or-social-exclusion rate, all ages.
    code: "ilc_peps01n",
    query: "geo=BG&age=TOTAL&sex=T&unit=PC&freq=A",
  },
  {
    // Life expectancy at birth, both sexes. Feeds the spend-vs-outcome
    // scatter on /indicators/compare (health % GDP vs life expectancy).
    code: "demo_mlexpec",
    query: "geo=BG&sex=T&age=Y_LT1&unit=YR&freq=A",
  },
  {
    code: "namq_10_a10",
    query: "geo=BG&na_item=D1&unit=CP_MEUR&s_adj=SCA&nace_r2=TOTAL&freq=Q",
  },
  // Annual nominal series feeding /indicators nominal-fiscal section. The
  // quarterly fiscal triple (gov_10q_ggdebt / ggnfa / ei_bpm6ca_q) is already
  // tracked above and answers for both PC_GDP and MIO_EUR units — the
  // dataset-level `updated` timestamp is the same regardless of unit filter,
  // so one fingerprint covers both. Only the FDI annual dataset is new here.
  {
    code: "bop_fdi6_flow",
    query:
      "geo=BG&partner=WRL_REST&entity=TOTAL&nace_r2=FDI&fdi_item=DI__D__F&stk_flow=NI&currency=MIO_EUR&freq=A",
  },
  // Nominal GDP (annual) — already used by the nominal-fiscal tile + the
  // /budget % of GDP denominators. Quarterly nominal GDP could share an
  // entry, but annual is the one consumed today.
  {
    code: "nama_10_gdp",
    query: "geo=BG&unit=CP_MEUR&na_item=B1GQ&freq=A",
  },
  // General-government expenditure by COFOG function (annual). Feeds the
  // /budget functional-classification tile via scripts/macro/fetch_cofog.ts.
  // Dataset-level `updated` is shared across all unit/cofog filters, so this
  // single fingerprint covers the whole COFOG-99 cross-tab we consume.
  {
    code: "gov_10a_exp",
    query: "geo=BG&sector=S13&na_item=TE&unit=MIO_NAC&cofog99=TOTAL&freq=A",
  },
  // Annual general-government revenue / expenditure / balance as % of GDP for
  // BG, EU27, and the four EU peers (RO + GR neighbors, HU + HR CEE). Feeds
  // the /governance + /budget peer-comparison tiles via scripts/macro/
  // fetch_eu_peers.ts. The dataset-level `updated` timestamp is geo-
  // independent, so fingerprinting with `geo=BG` here correctly catches
  // releases that also affect the EU aggregate or any peer.
  //
  // Note: scripts/macro/fetch_eu_peers.ts ALSO reads many of the other
  // datasets listed above (prc_hicp_minr, namq_10_gdp, une_rt_q,
  // gov_10q_ggdebt, gov_10q_ggnfa, ei_bpm6ca_q, prc_hpi_q) to populate the
  // /indicators peer overlay (Compare with EU peers toggle). Those are
  // already fingerprinted, so no extra entries are needed — but the
  // update-macro skill must re-run fetch_eu_peers.ts whenever any of them
  // flips, not only when gov_10a_main moves.
  {
    code: "gov_10a_main",
    query: "geo=BG&sector=S13&na_item=TR&unit=PC_GDP&freq=A",
  },
  // Annual intentional-homicide rate per 100K (ICCS0101) — feeds the
  // /indicators society screen via fetch_eu_peers.ts. Eurostat doesn't
  // publish EU27_2020 for this dataset; we compute it from member-state
  // means inside fetch_eu_peers.
  {
    code: "crim_off_cat",
    query: "geo=BG&iccs=ICCS0101&unit=P_HTHAB&freq=A",
  },
  // Annual prisoners-per-100K (sex=T, age=TOTAL). Same EU27-from-members
  // pattern as the homicide series.
  {
    code: "crim_pris_age",
    query: "geo=BG&age=TOTAL&sex=T&unit=P_HTHAB&freq=A",
  },
  // Productivity + unit labour cost (nama_10_lp_ulc, annual). One dataset-level
  // `updated` covers all three na_item cuts fetch_eurostat reads (RLPR_PER /
  // NULC_PER / D1_SAL_PER), so one entry is enough — but it needs its OWN
  // entry rather than riding the bundle's other members, because national
  // accounts are revised on their own calendar. Without it the productivity
  // block refreshes only when some unrelated member (in practice the monthly
  // prc_hicp_minr) happens to flip: up to a month late, attributed to the
  // wrong dataset, and unowned by any line in the report.
  {
    code: "nama_10_lp_ulc",
    query: "geo=BG&unit=I15&na_item=RLPR_PER&freq=A",
  },
  // Annual HICP INDEX — the deflator behind the pay-vs-productivity caption on
  // /indicators/economy. A separate release from the monthly prc_hicp_minr
  // RATE tracked above, and the distinction is the point: the caption is
  // deflated by the index precisely because a chain of rounded rates drifts.
  {
    code: "prc_hicp_aind",
    query: "geo=BG&unit=INX_A_AVG&coicop=CP00&freq=A",
  },
  // Tax wedge on labour costs (earn_nt_taxwedge, annual) — the /indicators
  // /economy sub-chart under the productivity block. Its own entry for the
  // same reason as the two above: it moves on tax-and-contribution policy,
  // which is neither the national-accounts nor the HICP calendar. Worth
  // watching precisely because it does NOT move — frozen at 34.9% since 2018,
  // so a flip here is a genuine policy change rather than a revision.
  {
    code: "earn_nt_taxwedge",
    query: "geo=BG&unit=RT&freq=A",
  },
  // Household + non-financial-corporate debt (tipspd22 / tipspd30, annual,
  // % of GDP) — the private-debt arms on /indicators/fiscal. They ride the
  // financial-accounts calendar, not the quarterly GFS one gov_10q_ggdebt does.
  {
    code: "tipspd22",
    query: "geo=BG&unit=PC_GDP&freq=A",
  },
  {
    code: "tipspd30",
    query: "geo=BG&unit=PC_GDP&freq=A",
  },
];

const buildUrl = (code: string, query: string): string =>
  `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${code}?${query}&format=JSON&lang=EN&lastTimePeriod=1`;

const fetchUpdated = async (code: string, query: string): Promise<string> => {
  const data = await fetchJson<EurostatResponse>(buildUrl(code, query));
  if (!data) throw new Error(`empty Eurostat response for ${code}`);
  const updated = data.updated ?? data.extension?.updated ?? "";
  if (!updated)
    throw new Error(`Eurostat ${code} response missing updated field`);
  return updated;
};

export const eurostat: WatchSource = {
  id: "eurostat",
  label: `Eurostat macro (BG): ${DATASETS.length} datasets`,
  // Best representative URL for the report's link column — the rest live in
  // meta.
  url: "https://ec.europa.eu/eurostat/databrowser/",
  // DAILY, not monthly, and the bundle's mixed frequencies are exactly why.
  // Most members are quarterly or annual, but four publish MONTHLY
  // (prc_hicp_minr, une_rt_m, sts_trtu_m, ei_bssi_m_r2) and one fingerprint
  // covers every member — so the probe has to keep up with the FASTEST member
  // or the fast ones are sampled at the slow ones' rate. Under the old
  // "monthly" this bundle missed the July 2026 HICP release for a fortnight
  // (see ../cadence). The cost objection that motivated "monthly" is gone: the
  // probes run concurrently, ~3s rather than ~23s. (Counts are deliberately not
  // written out here — DATASETS grows, and the label above derives its own.)
  cadence: "daily",
  publishes: "monthly",

  async fingerprint(): Promise<Fingerprint> {
    // Bounded concurrency: one metadata request per dataset, but don't open
    // them all at once against Eurostat — this runs unattended every day.
    const entries: Record<string, string> = {};
    const queue = [...DATASETS];
    const worker = async (): Promise<void> => {
      for (let d = queue.shift(); d; d = queue.shift()) {
        entries[d.code] = await fetchUpdated(d.code, d.query);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(6, DATASETS.length) }, worker),
    );
    // Stable serialisation so ordering doesn't affect the hash.
    const serialised = Object.keys(entries)
      .sort()
      .map((k) => `${k}:${entries[k]}`)
      .join("|");
    const value = createHash("sha256").update(serialised).digest("hex");
    const latest = Object.values(entries).sort().pop() ?? "";
    return {
      value,
      detail: `${DATASETS.length} datasets · latest update ${latest}`,
      meta: { datasets: entries, latest },
    };
  },

  describe(prev: WatchState | null, curr: Fingerprint): string {
    if (!prev) return curr.detail;
    const prevDatasets = (prev.meta?.datasets ?? {}) as Record<string, string>;
    const currDatasets = (curr.meta?.datasets ?? {}) as Record<string, string>;
    // A code absent from the previous state was ADDED to DATASETS since the
    // last probe — it is new to the watch list, not newly published upstream.
    // Reporting it as a release sends the operator looking for data that did
    // not move (three showed up that way on the 2026-08-03 run).
    const released: string[] = [];
    const added: string[] = [];
    for (const code of Object.keys(currDatasets).sort()) {
      if (!(code in prevDatasets)) added.push(code);
      else if (prevDatasets[code] !== currDatasets[code]) {
        released.push(`${code} ${currDatasets[code]}`);
      }
    }
    // And the mirror case: a code REMOVED from DATASETS still flips the
    // fingerprint (the serialisation lost a member), so the run is reported as
    // changed. Without this the loop above — which only walks the CURRENT keys
    // — leaves both lists empty and the report falls through to curr.detail,
    // i.e. a change with no stated cause.
    const dropped = Object.keys(prevDatasets)
      .filter((code) => !(code in currDatasets))
      .sort();

    const parts: string[] = [];
    if (released.length) parts.push(`new release · ${released.join(", ")}`);
    if (added.length) parts.push(`now watching · ${added.join(", ")}`);
    if (dropped.length)
      parts.push(`no longer watching · ${dropped.join(", ")}`);
    return parts.length ? parts.join(" | ") : curr.detail;
  },
};
