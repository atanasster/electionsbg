// /indicators/fiscal — Fiscal % GDP, Fiscal nominal, Fiscal reserve, Debt
// emissions, Government size, EU funds. Carries the #debt-emissions anchor
// that GovernanceDebtTile deep-links to.

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { useHashScroll } from "@/ux/useHashScroll";
import { useGovernments } from "@/data/governments/useGovernments";
import { MacroPayload, MacroPoint, useMacro } from "@/data/macro/useMacro";
import { useMacroPeers } from "@/data/macro/useMacroPeers";
import { useCompareToggle } from "@/data/macro/useCompareToggle";
import {
  CabinetStrip,
  GovernmentTimeline,
  type PeerOverlay,
} from "@/screens/components/governments/GovernmentTimeline";
import {
  initialIndicatorToggle,
  type IndicatorToggle,
} from "@/screens/components/governments/indicatorToggle";
import type { MacroIndicatorKey } from "@/data/macro/useMacro";
import { DebtEmissionsTable } from "@/screens/components/governments/DebtEmissionsTable";
import { xDomainFor } from "@/screens/components/governments/governmentTimelineUtils";
import { PeerSnapshotTable } from "@/screens/components/macro/PeerSnapshotTable";
import { PeerSnapshotStripAnnual } from "@/screens/components/macro/PeerSnapshotStripAnnual";
import { FdiMonthlyTile } from "@/screens/components/macro/FdiMonthlyTile";
import { MunicipalCommitmentsTile } from "@/screens/components/macro/MunicipalCommitmentsTile";
import {
  ChartSources,
  IndicatorsPageHeader,
  SectionAsOf,
} from "./indicatorsShared";
import { pickAtOrBefore } from "@/data/macro/kpiSelectors";

// Private debt by sector — annual, % of GDP, on a DIFFERENT basis from
// govDebt (consolidated loans + debt securities vs Maastricht gross debt), so
// it gets its own chart rather than two more lines on the fiscal one.
const PRIVATE_DEBT_KEYS: MacroIndicatorKey[] = [
  "householdDebt",
  "corporateDebt",
];

const FISCAL_INDICATOR_KEYS: MacroIndicatorKey[] = [
  "govDebt",
  "budgetBalance",
  "currentAccount",
];

export const IndicatorsFiscalScreen = () => {
  const { t, i18n } = useTranslation();
  const { search } = useLocation();
  const { data: governments } = useGovernments();
  const { data: macro, isPending: macroPending } = useMacro();
  const { data: peers } = useMacroPeers();
  const [compare, toggleCompare] = useCompareToggle();
  const lang: "en" | "bg" = i18n.language === "bg" ? "bg" : "en";

  useHashScroll([macro, governments]);

  // The period of the newest debt-to-GDP point, for `SectionAsOf` — read from the series this
  // section plots, never from anything the incoming link carried.
  const debtAsOf = useMemo(
    () => pickAtOrBefore(macro?.series?.govDebt, null),
    [macro],
  );

  const peerOverlay = useMemo<PeerOverlay | undefined>(() => {
    if (!peers?.indicators) return undefined;
    return peers.indicators as PeerOverlay;
  }, [peers]);

  const [fiscalEnabled, setFiscalEnabled] = useState<IndicatorToggle>(() =>
    initialIndicatorToggle(FISCAL_INDICATOR_KEYS),
  );

  const xDomain = useMemo<[number, number] | null>(
    () => (governments ? xDomainFor(governments) : null),
    [governments],
  );

  // Derive net-new-debt-per-quarter from the cumulative debt stock. Same
  // formula the legacy IndicatorsScreen used.
  const enrichedMacro = useMemo<MacroPayload | undefined>(() => {
    if (!macro) return undefined;
    const debt = macro.series.govDebtNominal ?? [];
    if (debt.length < 2) return macro;
    const debtIssuance: MacroPoint[] = [];
    for (let i = 1; i < debt.length; i++) {
      debtIssuance.push({
        year: debt[i].year,
        quarter: debt[i].quarter,
        period: debt[i].period,
        value: Math.round((debt[i].value - debt[i - 1].value) * 100) / 100,
      });
    }
    return {
      ...macro,
      indicators: {
        ...macro.indicators,
        debtIssuance: {
          titleEn: "Net new debt issued (per quarter)",
          titleBg: "Нов дълг, емитиран за тримесечие",
          unitLabelEn: "EUR million (Δ debt stock, quarter-on-quarter)",
          unitLabelBg: "млн. евро (Δ дълг спрямо предходно тримесечие)",
          cadence: "quarterly",
          source: "eurostat",
          sourceUrl:
            "https://ec.europa.eu/eurostat/databrowser/view/gov_10q_ggdebt/default/table",
          datasetCode: "gov_10q_ggdebt",
        },
      },
      series: { ...macro.series, debtIssuance },
    };
  }, [macro]);

  // Rendered identically in both the loading and loaded returns — see
  // IndicatorsPageHeader for why that is load-bearing rather than tidiness.
  const header = (
    <IndicatorsPageHeader
      title={t("indicators_fiscal_title")}
      description={t("indicators_fiscal_description")}
      compare={{ enabled: compare, onToggle: toggleCompare }}
    />
  );

  if (!governments) {
    return <div className="pb-12">{header}</div>;
  }

  return (
    <div className="pb-12">
      {header}

      {xDomain ? (
        <CabinetStrip
          governments={governments}
          xDomain={xDomain}
          lang={lang}
          mobileScrollable
        />
      ) : null}

      <section className="mb-10">
        <Link
          to={{ pathname: "/indicators/budgets", search }}
          className="block rounded-lg border border-border p-4 transition-colors hover:bg-accent/10"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold mb-1">
                {t("cabinet_budgets_heading")}
              </h2>
              <p className="text-xs text-muted-foreground max-w-2xl">
                {t("cabinet_budgets_teaser")}
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap text-sm text-primary">
              {t("cabinet_budgets_open")} →
            </span>
          </div>
        </Link>
      </section>

      {/* ⚠️ THIS section, not `…_fiscal_nominal_stock` below it. The home head's „Държавен
          дълг" cell is debt as a SHARE OF GDP, which is the series plotted here; the nominal
          section plots the same debt in EUR billions, so anchoring there would land a „28,5%"
          click on a chart whose axis reads „€45B". */}
      <section id="government-debt" className="mb-10 scroll-mt-20">
        <h2 className="text-lg font-semibold mb-3">
          {t("governments_chart_fiscal")}
        </h2>
        <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
          {t("governments_chart_fiscal_explainer")}
        </p>
        <SectionAsOf
          period={debtAsOf?.period}
          year={debtAsOf?.year}
          quarter={debtAsOf?.quarter}
          lang={lang === "bg" ? "bg" : "en"}
        />
        <ChartSources
          prefix={t("governments_chart_sources_prefix")}
          sources={[
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/gov_10q_ggdebt/default/table",
              label:
                "Eurostat gov_10q_ggdebt (government gross debt, % of GDP)",
            },
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/gov_10q_ggnfa/default/table",
              label: "Eurostat gov_10q_ggnfa (net lending/borrowing, % of GDP)",
            },
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/ei_bpm6ca_q/default/table",
              label: "Eurostat ei_bpm6ca_q (current account balance, % of GDP)",
            },
          ]}
        />
        {compare && (
          <PeerSnapshotTable
            rows={[
              { indicatorKey: "govDebt" },
              { indicatorKey: "budgetBalance" },
              { indicatorKey: "currentAccount" },
            ].filter((r) => fiscalEnabled[r.indicatorKey as MacroIndicatorKey])}
          />
        )}
        <GovernmentTimeline
          governments={governments}
          macro={macro}
          macroPending={macroPending}
          indicatorKeys={FISCAL_INDICATOR_KEYS}
          enabled={fiscalEnabled}
          onEnabledChange={setFiscalEnabled}
          yAxisFormatter={(v) => `${v}%`}
          unitFormatter={(_k, v) => `${v.toFixed(1)}%`}
          showZeroLine
          height={320}
          peerOverlay={peerOverlay}
          peerCompareEnabled={compare}
        />
      </section>

      <section id="private-debt" className="mb-10 scroll-mt-20">
        <h2 className="text-lg font-semibold mb-3">
          {t("indicators_private_debt")}
        </h2>
        <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
          {t("indicators_private_debt_explainer")}
        </p>
        <ChartSources
          prefix={t("governments_chart_sources_prefix")}
          sources={[
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/tipspd22/default/table",
              label:
                "Eurostat tipspd22 (household debt, consolidated, % of GDP)",
            },
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/tipspd30/default/table",
              label:
                "Eurostat tipspd30 (non-financial corporate debt, consolidated, % of GDP)",
            },
          ]}
        />
        {/* Annual peers ride strips, not ghost-lines: `peerOverlay` reads the
            QUARTERLY block and these land in `indicatorsAnnual` — the same
            arrangement as the tax wedge on /indicators/economy. The strip has
            no title of its own, so each is labelled here. */}
        {compare &&
          PRIVATE_DEBT_KEYS.map((key) => (
            <div key={key} className="mb-2">
              <div className="text-xs font-medium text-muted-foreground">
                {
                  macro?.indicators?.[key]?.[
                    lang === "bg" ? "titleBg" : "titleEn"
                  ]
                }
              </div>
              <PeerSnapshotStripAnnual
                indicatorKey={key}
                formatValue={(v) =>
                  `${v.toFixed(1).replace(".", lang === "bg" ? "," : ".")}%`
                }
              />
            </div>
          ))}
        <GovernmentTimeline
          governments={governments}
          macro={macro}
          macroPending={macroPending}
          indicatorKeys={PRIVATE_DEBT_KEYS}
          yAxisFormatter={(v) => `${v}%`}
          unitFormatter={(_k, v) => `${v.toFixed(1)}%`}
          height={260}
        />
      </section>

      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-3">
          {t("governments_chart_fiscal_nominal")}
        </h2>
        <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
          {t("governments_chart_fiscal_nominal_explainer")}
        </p>
        <ChartSources
          prefix={t("governments_chart_sources_prefix")}
          sources={[
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/gov_10q_ggdebt/default/table",
              label: "Eurostat gov_10q_ggdebt (gross debt, EUR million)",
            },
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/gov_10q_ggnfa/default/table",
              label:
                "Eurostat gov_10q_ggnfa (net lending/borrowing, EUR million)",
            },
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/ei_bpm6ca_q/default/table",
              label:
                "Eurostat ei_bpm6ca_q (current account balance, EUR million)",
            },
          ]}
        />
        <h3 className="text-sm font-medium mb-2">
          {t("governments_chart_fiscal_nominal_stock")}
        </h3>
        <GovernmentTimeline
          governments={governments}
          macro={enrichedMacro}
          macroPending={macroPending}
          indicatorKeys={["govDebtNominal"]}
          yAxisFormatter={(v) => `€${(v / 1000).toFixed(0)}B`}
          unitFormatter={(_k, v) => `€${(v / 1000).toFixed(2)}B`}
          height={260}
        />
        <h3 className="text-sm font-medium mt-6 mb-2">
          {t("governments_chart_fiscal_nominal_flows")}
        </h3>
        <GovernmentTimeline
          governments={governments}
          macro={enrichedMacro}
          macroPending={macroPending}
          indicatorKeys={[
            "debtIssuance",
            "budgetBalanceNominal",
            "currentAccountNominal",
          ]}
          yAxisFormatter={(v) => `€${v.toLocaleString()}M`}
          unitFormatter={(_k, v) => `€${v.toFixed(0)}M`}
          showZeroLine
          height={320}
        />
      </section>

      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-3">
          {t("governments_chart_fiscal_reserve")}
        </h2>
        <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
          {t("governments_chart_fiscal_reserve_explainer")}
        </p>
        <ChartSources
          prefix={t("governments_chart_sources_prefix")}
          sources={[
            {
              href: "https://www.minfin.bg/bg/statistics/5",
              label:
                "Министерство на финансите — месечни бюлетини по КФП (ред „Фискален резерв“; архивирани чрез Wayback Machine)",
            },
          ]}
        />
        <GovernmentTimeline
          governments={governments}
          macro={enrichedMacro}
          macroPending={macroPending}
          indicatorKeys={["fiscalReserve"]}
          yAxisFormatter={(v) => `€${(v / 1000).toFixed(1)}B`}
          unitFormatter={(_k, v) => `€${(v / 1000).toFixed(2)}B`}
          height={280}
          horizontalReferences={[
            {
              y: 2300,
              label: t("governments_chart_fiscal_reserve_floor"),
              color: "#b45309",
            },
          ]}
        />
      </section>

      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-3">
          {t("governments_chart_government_size")}
        </h2>
        <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
          {t("governments_chart_government_size_explainer")}
        </p>
        <ChartSources
          prefix={t("governments_chart_sources_prefix")}
          sources={[
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/gov_10q_ggnfa/default/table",
              label:
                "Eurostat gov_10q_ggnfa (general government revenue + expenditure, EUR million, SCA)",
            },
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/nama_10_gdp/default/table",
              label: "Eurostat nama_10_gdp (nominal GDP, annual, EUR million)",
            },
            {
              href: "https://ec.europa.eu/eurostat/databrowser/view/bop_fdi6_flow/default/table",
              label:
                "Eurostat bop_fdi6_flow (net FDI inward, BPM6, annual, EUR million)",
            },
          ]}
        />
        <GovernmentTimeline
          governments={governments}
          macro={enrichedMacro}
          macroPending={macroPending}
          indicatorKeys={["govRevenue", "govExpenditure"]}
          yAxisFormatter={(v) => `€${(v / 1000).toFixed(0)}B`}
          unitFormatter={(_k, v) => `€${(v / 1000).toFixed(2)}B`}
          height={280}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-6">
          <div>
            <div className="text-xs font-medium text-muted-foreground mb-1">
              {macro?.indicators.nominalGdp &&
                (lang === "bg"
                  ? macro.indicators.nominalGdp.titleBg
                  : macro.indicators.nominalGdp.titleEn)}
            </div>
            <GovernmentTimeline
              governments={governments}
              macro={macro}
              macroPending={macroPending}
              indicatorKeys={["nominalGdp"]}
              yAxisFormatter={(v) => `€${(v / 1000).toFixed(0)}B`}
              unitFormatter={(_k, v) => `€${(v / 1000).toFixed(1)}B`}
              hideToggles
              height={220}
            />
          </div>
          <div>
            <div className="text-xs font-medium text-muted-foreground mb-1">
              {enrichedMacro?.indicators.fdiInward &&
                (lang === "bg"
                  ? enrichedMacro.indicators.fdiInward.titleBg
                  : enrichedMacro.indicators.fdiInward.titleEn)}
            </div>
            <GovernmentTimeline
              governments={governments}
              macro={enrichedMacro}
              macroPending={macroPending}
              indicatorKeys={["fdiInward"]}
              yAxisFormatter={(v) => `€${(v / 1000).toFixed(1)}B`}
              unitFormatter={(_k, v) => `€${(v / 1000).toFixed(2)}B`}
              showZeroLine
              hideToggles
              height={220}
            />
          </div>
        </div>
      </section>

      {/* Фискален съвет, 2015–2024. Two bases on one axis, deliberately labelled
          apart: ДБ against the UPDATED plan, КФП against the annual plan — the
          100% line is the only thing they share. A dated publication, so the
          series ends at 2024 rather than following the КФП feed. */}
      <section id="capital-spending" className="mb-10 scroll-mt-20">
        <h2 className="text-lg font-semibold mb-3">
          {t("capex_execution_heading")}
        </h2>
        <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
          {t("capex_execution_explainer")}
        </p>
        <ChartSources
          prefix={t("governments_chart_source_prefix")}
          sources={[
            {
              href: "https://www.fiscal-council.bg/bg/publikacii/analiz-na-publichnite-investicionni-razhodi-v-bulgaria-2015-2024",
              label: t("capex_execution_source"),
            },
          ]}
        />
        <GovernmentTimeline
          governments={governments}
          macro={macro}
          macroPending={macroPending}
          indicatorKeys={["capexExecStateBudget", "capexExecKfp"]}
          yAxisFormatter={(v) => `${v}%`}
          unitFormatter={(_k, v) => `${v.toFixed(1)}%`}
          yDomain={[0, 120]}
          height={280}
          horizontalReferences={[
            {
              y: 100,
              label: t("capex_execution_plan_line"),
              color: "#64748b",
            },
          ]}
        />
      </section>

      <section id="fdi-monthly" className="mb-10 scroll-mt-20">
        <h2 className="text-lg font-semibold mb-3">
          {t("fdi_monthly_heading")}
        </h2>
        <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
          {t("fdi_monthly_explainer")}
        </p>
        <ChartSources
          prefix={t("governments_chart_sources_prefix")}
          sources={[
            {
              href: "https://www.bnb.bg/Statistics/StExternalSector/StDirectInvestments/StDIBulgaria/index.htm",
              label:
                "БНБ — Преки чуждестранни инвестиции в България (РПБ6/BPM6, monthly net flow by investment type, EUR million)",
            },
          ]}
        />
        <FdiMonthlyTile />
      </section>

      {/* Gated on the series rather than rendered unconditionally: the tile
          self-suppresses when the corpus is absent or still loading, and a
          heading + explainer + sources block standing over nothing reads as a
          broken section rather than an unpublished one. */}
      {(macro?.series.municipalCommitments?.length ?? 0) > 0 && (
        <section id="municipal-commitments" className="mb-10 scroll-mt-20">
          <h2 className="text-lg font-semibold mb-3">
            {t("municipal_fiscal_heading")}
          </h2>
          <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
            {t("municipal_fiscal_explainer")}
          </p>
          <ChartSources
            prefix={t("governments_chart_sources_prefix")}
            sources={[
              {
                href: "https://www.minfin.bg/bg/810",
                label: t("municipal_fiscal_minfin_source"),
              },
            ]}
          />
          <MunicipalCommitmentsTile />
        </section>
      )}

      <section id="debt-emissions" className="mb-10 scroll-mt-20">
        <h2 className="text-lg font-semibold mb-3">
          {t("debt_emissions_heading")}
        </h2>
        <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
          {t("debt_emissions_explainer")}
        </p>
        <ChartSources
          prefix={t("governments_chart_sources_prefix")}
          sources={[
            {
              href: "https://www.bnb.bg/FiscalAgent/FAGSAuctions/FAAuctionResults/index.htm",
              label:
                "BNB — domestic government securities auction results (2019+)",
            },
            {
              href: "https://www.minfin.bg/bg/statistics/20",
              label:
                "Bulgarian Ministry of Finance — monthly debt bulletin (Eurobond press releases)",
            },
            {
              href: "https://www.luxse.com/issuer/Bulgaria",
              label:
                "Luxembourg Stock Exchange — Republic of Bulgaria listings",
            },
          ]}
        />
        <DebtEmissionsTable />
      </section>

      <section id="eu-funds" className="mb-10 scroll-mt-20">
        <h2 className="text-lg font-semibold mb-3">
          {t("governments_chart_eu_funds")}
        </h2>
        <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
          {t("governments_chart_eu_funds_explainer")}
        </p>
        <ChartSources
          prefix={t("governments_chart_source_prefix")}
          sources={[
            {
              href: "https://commission.europa.eu/strategy-and-policy/eu-budget/performance-and-reporting_en",
              label:
                "European Commission — EU budget performance & reporting (annual financial reports)",
            },
          ]}
        />
        <GovernmentTimeline
          governments={governments}
          macro={macro}
          macroPending={macroPending}
          indicatorKeys={["euFunds", "euContribution"]}
          yAxisFormatter={(v) => `€${v}B`}
          unitFormatter={(_k, v) => `€${v.toFixed(2)}B`}
          yDomain={[0, 4]}
          height={280}
          eventMarkers={[
            {
              x: 2008.55,
              label: t("governments_chart_eu_funds_2008_marker"),
              labelPosition: "insideTopRight",
            },
          ]}
        />
      </section>
    </div>
  );
};
