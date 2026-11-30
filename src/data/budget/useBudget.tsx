// React Query hooks for the budget pillar. The offline pipeline writes three
// small committed files to data/budget/; the SPA fetches them whole (each is
// well under 100 KB) and filters client-side. Same pattern as the procurement
// hooks: dataUrl() seam, staleTime Infinity, 404 → null.

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { dataUrl } from "@/data/dataUrl";
import { rayonFromObshtina } from "./sofiaRayons";
import { kfnFundSlug } from "@/lib/kfnFundSlug";
import { byKfnPeriod } from "@/lib/kfnPeriod";
import type {
  BudgetIndex,
  BudgetDocumentsFile,
  CustomsBreakdownFile,
  KfpFile,
  MinistryProcurementFile,
  MinistryRollup,
  MunicipalTransfersByOblastFile,
  MunicipalTransfersIndexFile,
  MunicipalTransfersOblastShard,
  MunicipalTransfersTotalsFile,
  InvestmentProgramFile,
  InvestmentProgramIndexFile,
  AsenovgradCapitalProgramFile,
  BurgasCapitalProgramFile,
  DobrichCapitalProgramFile,
  NoiFundsFile,
  NoiPensionsFile,
  KfnFundRow,
  KfnFundsFile,
  KfnPeriod,
  NzokBudgetFile,
  NzokExecutionFile,
  NzokExecutionHistoryFile,
  NzokHospitalPaymentsFile,
  NzokHospitalTrendsFile,
  NzokHospitalMomentum,
  NzokHospitalReimbursement,
  NzokHospitalFinancialsFile,
  NzokFinancialsByEik,
  NzokDrugUnitPricesFile,
  NzokDrugPackIndexFile,
  NzokProcedureIndexFile,
  NzokDrugOverpayByEik,
  NzokActivitiesFile,
  NzokActivityByEik,
  NzokHospitalRiskFile,
  NzokHospitalMapFile,
  NzokDrugRiskFile,
  NzokDrugSavingsFile,
  NzokDrugQuarterlyFile,
  NzokDrugQuarterlySeries,
  NzokFinancialsMeasuresByEik,
  NzokFinancialsMeasureFanFile,
  NzokActivityByProcedureFile,
  NzokCasemixFile,
  NzokFinancialsCoverageFile,
  NzokDrugMoleculeFile,
  NzokDrugPackFile,
  NzokDrugReimbursementFile,
  NzokPublicPrivateFile,
  NzokPreventionFile,
  NzokProcedureNamesFile,
  JudiciaryBudgetFile,
  PersonnelFile,
  PitBreakdownFile,
  PlevenCapitalProgramFile,
  PlovdivCapitalProgramFile,
  RuseCapitalProgramFile,
  ShumenCapitalProgramFile,
  SlivenCapitalProgramFile,
  SofiaCapitalProgramFile,
  StaraZagoraCapitalProgramFile,
  DupnitsaCapitalProgramFile,
  GabrovoCapitalProgramFile,
  SamokovCapitalProgramFile,
  VelingradCapitalProgramFile,
  HaskovoCapitalProgramFile,
  KardzhaliCapitalProgramFile,
  LovechCapitalProgramFile,
  YambolCapitalProgramFile,
  PernikCapitalProgramFile,
  VarnaCapitalProgramFile,
  VelikoTarnovoCapitalProgramFile,
  KarlovoCapitalProgramFile,
  KazanlakCapitalProgramFile,
  KyustendilCapitalProgramFile,
  MontanaCapitalProgramFile,
  IpopNationalFile,
  IpopMunicipalityFile,
  VidinCapitalProgramFile,
  VatBreakdownFile,
  MunicipalExecutionFile,
  MunicipalExecutionIndexFile,
  PolicyBaselineFile,
  NoiFundPlanFile,
  ModScheduleFile,
  TzpbRatesFile,
} from "./types";

const fetchJson = async <T,>(path: string): Promise<T | null> => {
  const r = await fetch(dataUrl(path));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`fetch failed: ${r.status} ${r.url}`);
  return (await r.json()) as T;
};

// /api/db endpoints (DB-served via the Cloud Function / dev plugin) — a relative
// URL, NOT the GCS static bucket, so no dataUrl(). The endpoint returns a JSON
// `null` body when there is no record (e.g. a non-hospital EIK), passed through.
const fetchDb = async <T,>(url: string): Promise<T | null> => {
  const r = await fetch(url);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`db fetch failed: ${r.status} ${r.url}`);
  return (await r.json()) as T | null;
};

export const useBudgetIndex = () =>
  useQuery({
    queryKey: ["budget", "index"] as const,
    queryFn: () => fetchJson<BudgetIndex>("/budget/index.json"),
    staleTime: Infinity,
  });

export const useKfp = () =>
  useQuery({
    queryKey: ["budget", "kfp"] as const,
    queryFn: () => fetchJson<KfpFile>("/budget/kfp.json"),
    staleTime: Infinity,
  });

export const useBudgetDocuments = () =>
  useQuery({
    queryKey: ["budget", "documents"] as const,
    queryFn: () => fetchJson<BudgetDocumentsFile>("/budget/documents.json"),
    staleTime: Infinity,
  });

// Phase 4 — the per-ministry procurement cross-link (budget admin unit → its
// public-procurement awarder + footprint).
export const useMinistryProcurement = () =>
  useQuery({
    queryKey: ["budget", "ministry-procurement"] as const,
    queryFn: () =>
      fetchJson<MinistryProcurementFile>(
        "/budget/derived/ministry_procurement.json",
      ),
    staleTime: Infinity,
  });

// One spending unit's self-contained rollup — the single small file the
// ministry detail screen fetches (years of figures + programs + procurement),
// instead of every year's whole-corpus reconciliation. 404 → null.
export const useBudgetMinistryRollup = (nodeId: string | undefined) =>
  useQuery({
    queryKey: ["budget", "ministry", nodeId] as const,
    queryFn: () =>
      fetchJson<MinistryRollup>(`/budget/ministries/${nodeId}.json`),
    enabled: !!nodeId,
    staleTime: Infinity,
  });

// Personnel — per-programme headcount × Персонал spend (from each ministry's
// program-budget execution report) plus the annual Доклад за състоянието на
// администрацията aggregates. Single committed file (~80 KB across 9 years).
export const usePersonnel = () =>
  useQuery({
    queryKey: ["budget", "personnel"] as const,
    queryFn: () => fetchJson<PersonnelFile>("/budget/personnel.json"),
    staleTime: Infinity,
  });

// Revenue-side breakdowns — itemise each Sankey LEFT-side wedge into its
// sub-flows. Coverage is per-fiscal-year-file; pickers fall back to the most
// recent available year when the selected one isn't ingested yet (mirrors
// `usePersonnel`'s pattern).

export const useCustomsBreakdown = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "customs", fiscalYear] as const,
    queryFn: () =>
      fetchJson<CustomsBreakdownFile>(
        `/budget/revenue_breakdown/customs/${fiscalYear}.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

export const useVatBreakdown = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "vat", fiscalYear] as const,
    queryFn: () =>
      fetchJson<VatBreakdownFile>(
        `/budget/revenue_breakdown/vat/${fiscalYear}.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

export const usePitBreakdown = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "pit", fiscalYear] as const,
    queryFn: () =>
      fetchJson<PitBreakdownFile>(
        `/budget/revenue_breakdown/pit/${fiscalYear}.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Municipal transfers — itemise the Sankey RIGHT-side "Общини" wedge into the
// five transfer-type sub-envelopes and the 265 per-община rows. Coverage is
// per-fiscal-year; the index lists the years on disk so consumers can fall
// back to the latest available year when the selected one isn't ingested.

export const useMunicipalTransfersIndex = () =>
  useQuery({
    queryKey: ["budget", "municipal-transfers", "index"] as const,
    queryFn: () =>
      fetchJson<MunicipalTransfersIndexFile>(
        "/budget/municipal_transfers/index.json",
      ),
    staleTime: Infinity,
  });

export const useMunicipalTransfersTotals = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "municipal-transfers", "totals", fiscalYear] as const,
    queryFn: () =>
      fetchJson<MunicipalTransfersTotalsFile>(
        `/budget/municipal_transfers/${fiscalYear}/totals.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

export const useMunicipalTransfersByOblast = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: [
      "budget",
      "municipal-transfers",
      "by-oblast",
      fiscalYear,
    ] as const,
    queryFn: () =>
      fetchJson<MunicipalTransfersByOblastFile>(
        `/budget/municipal_transfers/${fiscalYear}/by_oblast.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// `useMunicipalTransfersByMunicipality` removed in audit pass — the
// per-year 265-row by_municipality.json was 220 KB raw / 25 KB gz per year
// but no UI consumed it. The per-oblast shards
// (/budget/municipal_transfers/oblasts/{code}.json) carry the same per-муни
// rows sliced by region, which is the only access pattern pages use.

// Per-oblast shard with full multi-year history — the unit a region or
// municipality dashboard fetches. One file per oblast (~5-50 KB) carrying
// every year × every municipality in that oblast, so the per-page tile reads
// ONE small file regardless of how many years it surfaces.
export const useMunicipalTransfersForOblast = (
  oblastCode: string | undefined,
) =>
  useQuery({
    queryKey: [
      "budget",
      "municipal-transfers",
      "oblast-shard",
      oblastCode,
    ] as const,
    queryFn: () =>
      fetchJson<MunicipalTransfersOblastShard>(
        `/budget/municipal_transfers/oblasts/${oblastCode}.json`,
      ),
    enabled: !!oblastCode,
    staleTime: Infinity,
  });

// NOI fund-level execution — drives the drilldown on the Sankey's
// "Социалноосигурителни фондове" leaf. Single committed file (~16 KB across
// the available fiscal years).
export const useNoiFunds = () =>
  useQuery({
    queryKey: ["budget", "noi", "funds"] as const,
    queryFn: () => fetchJson<NoiFundsFile>("/budget/noi/funds.json"),
    staleTime: Infinity,
  });

// The ЗБДОО annexes — per-industry МОД floors (~88 KB) and ТЗПБ rates (~34 KB).
// Parsed by scripts/budget/noi/__write_annexes.ts. Only /budget/mod reads them,
// so they are deliberately NOT folded into a shared blob.
export const useModSchedule = () =>
  useQuery({
    queryKey: ["budget", "noi", "mod-schedule"] as const,
    queryFn: () => fetchJson<ModScheduleFile>("/budget/noi/mod_schedule.json"),
    staleTime: Infinity,
  });

export const useTzpbRates = () =>
  useQuery({
    queryKey: ["budget", "noi", "tzpb-rates"] as const,
    queryFn: () => fetchJson<TzpbRatesFile>("/budget/noi/tzpb_rates.json"),
    staleTime: Infinity,
  });

// ЗБДОО per-fund PLAN — the law side beside useNoiFunds' B1 actual. ~2 KB.
// Written by scripts/budget/noi/__write_fund_plan.ts.
//
// The two are NOT directly comparable: this is a gross sum of per-fund lines,
// funds.json is consolidated cash execution. See NoiFundPlanYear.sumOfFunds.
export const useNoiFundPlan = () =>
  useQuery({
    queryKey: ["budget", "noi", "fund-plan"] as const,
    queryFn: () => fetchJson<NoiFundPlanFile>("/budget/noi/fund_plan.json"),
    staleTime: Infinity,
  });

// НОИ pension statistics (the /pensions view) — per-oblast average pension +
// cash-vs-bank, the size distribution, and the national wage/income/pension
// series. ~23 KB. Written by scripts/budget/noi/__write_pensions.ts.
export const useNoiPensions = () =>
  useQuery({
    queryKey: ["budget", "noi", "pensions"] as const,
    queryFn: () => fetchJson<NoiPensionsFile>("/budget/noi/pensions.json"),
    staleTime: Infinity,
  });

// КФН private pension funds (pillars 2 & 3) — per-fund insured + net assets.
// Written by scripts/budget/kfn/__write_funds.ts, which MERGES each quarter, so
// this carries the whole retained series.
export const useKfnFunds = () =>
  useQuery({
    queryKey: ["budget", "kfn", "funds"] as const,
    queryFn: () => fetchJson<KfnFundsFile>("/budget/kfn/funds.json"),
    staleTime: Infinity,
  });

/** One fund's whole history, assembled across the archive's quarters.
 *
 *  Joins on pillar + companyEn (via the slug), NEVER on fundName — the register
 *  writes the name in each archive's own language, so fundName joins 0 of 21
 *  rows across a BG/EN boundary. Returns null for an unknown slug, which is the
 *  page's not-found branch.
 *
 *  `series` is ascending and carries only the quarters this fund appears in: a
 *  fund that launched mid-series has a shorter one, and padding it with zeros
 *  would draw a fund that existed at zero assets rather than one that did not
 *  exist. */
export const useKfnFund = (slug: string | null | undefined) => {
  const { data, isLoading } = useKfnFunds();
  const fund = useMemo(() => {
    if (!slug || !data?.periods?.length) return null;
    const series: {
      period: string;
      periodLabel: string;
      row: KfnFundRow;
    }[] = [];
    // Explicitly ordered, not "as written": the prerendered page for this same
    // fund derives its headline quarter the same way, and an ingest that ever
    // appends an older quarter would otherwise make the two disagree.
    for (const p of [...data.periods].sort(byKfnPeriod)) {
      const row = p.funds.find(
        (f) => kfnFundSlug(f.pillar, f.companyEn) === slug,
      );
      if (row)
        series.push({ period: p.period, periodLabel: p.periodLabel, row });
    }
    if (series.length === 0) return null;
    const latest = series[series.length - 1];
    // The rest of this company's funds in the SAME quarter — "Доверие also runs
    // a professional and a voluntary fund" is the obvious next question.
    const siblings = (
      data.periods.find((p) => p.period === latest.period)?.funds ?? []
    ).filter(
      (f) =>
        f.companyEn === latest.row.companyEn && f.pillar !== latest.row.pillar,
    );
    // Share of its own TYPE in the latest quarter — a fund is big or small
    // relative to comparable funds, not to the whole market. `pillar` here is
    // the fund type (УПФ/ППФ/ДПФ/ДПФПС), NOT the 2nd/3rd pillar: pillar 2 is
    // УПФ + ППФ together, so a type share and a pillar share are different
    // numbers and only one of them is what this computes.
    const typeTotal = (
      data.periods.find((p) => p.period === latest.period)?.funds ?? []
    )
      .filter((f) => f.pillar === latest.row.pillar)
      .reduce((sum, f) => sum + (f.netAssetsEur ?? 0), 0);
    return { slug, latest, series, siblings, typeTotal };
  }, [slug, data]);
  // isLoading is returned separately because a null `fund` is ambiguous — it is
  // both "still fetching" and "unknown slug", and rendering the not-found page
  // while loading gives every valid fund a "no such fund" flash AND a
  // <title>Непознат фонд</title> for as long as the payload takes.
  return { fund, isLoading };
};

/** The newest quarter alone — what a snapshot tile wants. Returns null while
 *  loading or if the archive is empty, so callers keep one guard. */
export const useKfnLatest = (): KfnPeriod | null => {
  const { data } = useKfnFunds();
  return useMemo(() => {
    if (!data?.periods?.length) return null;
    return (
      data.periods.find((p) => p.period === data.latestPeriod) ??
      data.periods[data.periods.length - 1]
    );
  }, [data]);
};

// НЗОК budget-law breakdown — drives the health sector pack's "Къде отиват
// НЗОК budget-bridge tile. Single committed file (~4 KB across the ingested
// fiscal years). Written by scripts/budget/nzok/__write_budget.ts.
export const useNzokBudget = () =>
  useQuery({
    queryKey: ["budget", "nzok", "budget"] as const,
    queryFn: () => fetchJson<NzokBudgetFile>("/budget/nzok/budget.json"),
    staleTime: Infinity,
  });

// Съдебна власт budget-law breakdown (2018→) — drives the judiciary sector
// pack's budget-bridge tile: the judiciary's own revenue (съдебни такси) and the
// per-body expenditure split. Single committed file (~14 KB). Written by
// scripts/budget/__write_judiciary.ts off the same cached ЗДБРБ HTML the rest of
// the budget ingest already uses.
export const useJudiciaryBudget = () =>
  useQuery({
    queryKey: ["budget", "vss", "budget"] as const,
    queryFn: () => fetchJson<JudiciaryBudgetFile>("/budget/vss/budget.json"),
    staleTime: Infinity,
  });

// НЗОК cash-execution (form B1) — cumulative revenue + expenditure YTD, paired
// with the budget-law plan for the execution gauge on the budget-bridge tile.
export const useNzokExecution = () =>
  useQuery({
    queryKey: ["budget", "nzok", "execution"] as const,
    queryFn: () => fetchJson<NzokExecutionFile>("/budget/nzok/execution.json"),
    staleTime: Infinity,
  });

// НЗОК monthly cash-execution history (form B1, 2022→) — the cumulative YTD
// series behind the budget-bridge's plan-vs-actual pace curve. Small committed
// file (~5 KB). Written by scripts/nzok/write_execution.ts.
export const useNzokExecutionHistory = () =>
  useQuery({
    queryKey: ["budget", "nzok", "execution-history"] as const,
    queryFn: () =>
      fetchJson<NzokExecutionHistoryFile>(
        "/budget/nzok/execution_history.json",
      ),
    staleTime: Infinity,
  });

// НЗОК per-hospital БМП payments — the latest-period snapshot of what the fund
// pays hospitals (the biggest non-ЗОП line), now DB-served from the
// nzok_hospital_payments corpus (/api/db, migration 045) instead of the static
// snapshot: the table is multi-period so the tile can grow momentum/history.
// Drives the health pack's hospital-ranking tile.
export const useNzokHospitalPayments = (enabled = true) =>
  useQuery({
    queryKey: ["nzok", "hospital-payments"] as const,
    enabled,
    queryFn: () =>
      fetchDb<NzokHospitalPaymentsFile>("/api/db/nzok-hospital-payments"),
    staleTime: Infinity,
  });

// НЗОК hospital-payment momentum — national monthly series + latest-YTD-vs-
// same-month-prior-year per facility. DB-served (/api/db/nzok-hospital-trends,
// migration 047). Drives the health pack's "Динамика" tile.
export const useNzokHospitalTrends = () =>
  useQuery({
    queryKey: ["nzok", "hospital-trends"] as const,
    queryFn: () =>
      fetchDb<NzokHospitalTrendsFile>("/api/db/nzok-hospital-trends"),
    staleTime: Infinity,
  });

// One hospital's spend-growth percentile among all matched hospitals — the
// transparent peer-comparison badge on /company/:eik. DB-served per-EIK
// (/api/db/nzok-hospital-momentum-by-eik, migration 047). null when the EIK isn't
// a ranked hospital (unmatched, no prior year, or below the base floor).
export const useNzokHospitalMomentumByEik = (eik?: string | null) =>
  useQuery({
    queryKey: ["nzok", "hospital-momentum-by-eik", eik ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokHospitalMomentum>(
        `/api/db/nzok-hospital-momentum-by-eik?eik=${encodeURIComponent(eik!)}`,
      ),
    enabled: !!eik,
    staleTime: Infinity,
  });

// НЗОК hospital-care reimbursement for ONE company (its ЛЗ facilities summed) —
// DB-served per-EIK (/api/db/nzok-hospital-by-eik) so a hospital's /company/:eik
// page fetches only its own figure, not the whole crosswalk. null when the EIK
// has no matched НЗОК payment.
export const useNzokHospitalByEik = (eik?: string | null) =>
  useQuery({
    queryKey: ["nzok", "hospital-by-eik", eik ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokHospitalReimbursement>(
        `/api/db/nzok-hospital-by-eik?eik=${encodeURIComponent(eik!)}`,
      ),
    enabled: !!eik,
    staleTime: Infinity,
  });

// ЕЕОФ quarterly hospital financial + capacity indicators (migration 051) —
// revenue, expense, total and OVERDUE liabilities, beds, occupancy, length of
// stay, cost per patient. The asset class the pack had none of: everything below
// the НЗОК money line, published by МЗ under Наредба № 5 от 2019 since 2019-Q2.
export const useNzokHospitalFinancials = () =>
  useQuery({
    queryKey: ["nzok", "hospital-financials"] as const,
    queryFn: () =>
      fetchDb<NzokHospitalFinancialsFile>("/api/db/nzok-hospital-financials"),
    staleTime: Infinity,
  });

// One hospital's quarterly financial SERIES → the financial-health strip on
// /company/:eik. null when the EIK isn't a matched hospital.
export const useNzokFinancialsByEik = (eik?: string | null) =>
  useQuery({
    queryKey: ["nzok", "financials-by-eik", eik ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokFinancialsByEik>(
        `/api/db/nzok-financials-by-eik?eik=${encodeURIComponent(eik!)}`,
      ),
    enabled: !!eik,
    staleTime: Infinity,
  });

// Per-hospital drug UNIT PRICES (migration 052). Compared at PACK identity, with
// a volume floor. Previously recorded as blocked — the "Брутни разходи по INN"
// file has no quantity column, but НЗОК's „Справка 5" (ПЛС2) carries packs, pack
// size, amount AND the МКБ code.
export const useNzokDrugUnitPrices = () =>
  useQuery({
    queryKey: ["nzok", "drug-unit-prices"] as const,
    queryFn: () =>
      fetchDb<NzokDrugUnitPricesFile>("/api/db/nzok-drug-unit-prices"),
    staleTime: Infinity,
  });

// One hospital's overpay-vs-median drug rows. Dispersion for the same pack has
// legitimate causes (volume discount, delivery period, contract terms) — these
// are pointers for a closer look, never an accusation.
/** The slim procedure index for the /sector/health search box — the servable
 *  /procedure/:code set. GATED on `enabled`, like the pack index. */
export const useNzokProcedureIndex = (enabled: boolean) =>
  useQuery({
    queryKey: ["nzok", "procedure-index"] as const,
    queryFn: () =>
      fetchDb<NzokProcedureIndexFile>("/api/db/nzok-procedure-index"),
    enabled,
    staleTime: Infinity,
  });

/** The slim pack index for the /sector/health search box. GATED on `enabled`
 *  so it is fetched only once the reader focuses the box — a reader who never
 *  searches never pays for it. */
export const useNzokDrugPackIndex = (enabled: boolean) =>
  useQuery({
    queryKey: ["nzok", "drug-pack-index"] as const,
    queryFn: () =>
      fetchDb<NzokDrugPackIndexFile>("/api/db/nzok-drug-pack-index"),
    enabled,
    staleTime: Infinity,
  });

export const useNzokDrugOverpayByEik = (eik?: string | null) =>
  useQuery({
    queryKey: ["nzok", "drug-overpay-by-eik", eik ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokDrugOverpayByEik>(
        `/api/db/nzok-drug-overpay-by-eik?eik=${encodeURIComponent(eik!)}`,
      ),
    enabled: !!eik,
    staleTime: Infinity,
  });

// НЗОК clinical-activity overview (migration 053): national procedure volumes,
// the monthly cases trend, and the pathway-internal cases-per-bed outlier
// leaderboard — the case-mix layer the pack previously lacked. DB-served.
export const useNzokActivities = () =>
  useQuery({
    queryKey: ["nzok", "activities"] as const,
    queryFn: () => fetchDb<NzokActivitiesFile>("/api/db/nzok-activities"),
    staleTime: Infinity,
  });

// One hospital's case-mix (top procedures by cases + national share) — the
// denominator that makes any per-patient figure interpretable. null when the EIK
// has no activity rows (unmatched facility / private not in the crosswalk).
export const useNzokActivitiesByEik = (eik?: string | null) =>
  useQuery({
    queryKey: ["nzok", "activities-by-eik", eik ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokActivityByEik>(
        `/api/db/nzok-activities-by-eik?eik=${encodeURIComponent(eik!)}`,
      ),
    enabled: !!eik,
    staleTime: Infinity,
  });

// Top hospitals by the multi-signal risk index (migration 054): drug-price
// overpay + cases-per-bed outliers + overdue debt, each shown transparently. A
// corroboration aid — high index = elevated on SEVERAL signposts, not a verdict.
export const useNzokHospitalRisk = () =>
  useQuery({
    queryKey: ["nzok", "hospital-risk"] as const,
    queryFn: () => fetchDb<NzokHospitalRiskFile>("/api/db/nzok-hospital-risk"),
    staleTime: Infinity,
  });

// Geolocated hospitals for the health-pack marker map (migration 073): one point
// per hospital, three latest-period metrics folded on so the map recolours
// client-side. null-body until the geo crosswalk is loaded.
export const useNzokHospitalMap = () =>
  useQuery({
    queryKey: ["nzok", "hospital-map"] as const,
    queryFn: () => fetchDb<NzokHospitalMapFile>("/api/db/nzok-hospital-map"),
    staleTime: Infinity,
  });

// Risk by drug (migration 054): molecules (INN) ranked by total euros paid above
// the peer median, each expandable to its packs so the comparison stays at pack
// identity (the cardinal rule of the drug-price tile).
export const useNzokDrugRisk = () =>
  useQuery({
    queryKey: ["nzok", "drug-risk"] as const,
    queryFn: () => fetchDb<NzokDrugRiskFile>("/api/db/nzok-drug-risk"),
    staleTime: Infinity,
  });

// Drug-savings leaderboard (migration 055): the national avoidable-overpay
// headline + per-hospital ranking, framed as recoverable euros. A second reading
// of the overpay aggregates — a price gap is a signpost, not a verdict.
export const useNzokDrugSavings = () =>
  useQuery({
    queryKey: ["nzok", "drug-savings"] as const,
    queryFn: () => fetchDb<NzokDrugSavingsFile>("/api/db/nzok-drug-savings"),
    staleTime: Infinity,
  });

// Per-INN QUARTERLY reimbursement trend (migration 066): national curve + the top
// molecules' quarterly series — the multi-period drug view a one-year corpus can't
// draw. null-body until the corpus is loaded.
export const useNzokDrugQuarterly = (enabled = true) =>
  useQuery({
    queryKey: ["nzok", "drug-quarterly"] as const,
    enabled,
    queryFn: () =>
      fetchDb<NzokDrugQuarterlyFile>("/api/db/nzok-drug-quarterly"),
    staleTime: Infinity,
  });

// One molecule's full quarterly series — the searchable picker drill-down.
export const useNzokDrugQuarterlyByInn = (inn?: string | null) =>
  useQuery({
    queryKey: ["nzok", "drug-quarterly-by-inn", inn ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokDrugQuarterlySeries>(
        `/api/db/nzok-drug-quarterly-by-inn?inn=${encodeURIComponent(inn!)}`,
      ),
    enabled: !!inn,
    staleTime: Infinity,
  });

// One hospital's financial report card (migration 056): each ratio measure vs the
// national median + the p40/p60 "around the median" band + percentile. The
// CMS-Care-Compare "how does this hospital compare?" reading. null when the
// hospital has no latest-quarter row past the bed floor.
export const useNzokFinancialsMeasuresByEik = (eik?: string | null) =>
  useQuery({
    queryKey: ["nzok", "financials-measures-by-eik", eik ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokFinancialsMeasuresByEik>(
        `/api/db/nzok-financials-measures-by-eik?eik=${encodeURIComponent(eik!)}`,
      ),
    enabled: !!eik,
    staleTime: Infinity,
  });

// One measure's decile fan over time (migration 056): p10..p90 bands + median per
// quarter, with the selected hospital threaded through — the OpenPrescribing
// "you are here in the whole distribution" chart. null for an unknown measure.
export const useNzokFinancialsMeasureFan = (
  measure?: string | null,
  eik?: string | null,
) =>
  useQuery({
    queryKey: [
      "nzok",
      "financials-measure-fan",
      measure ?? "",
      eik ?? "",
    ] as const,
    queryFn: () =>
      fetchDb<NzokFinancialsMeasureFanFile>(
        `/api/db/nzok-financials-measure-fan?measure=${encodeURIComponent(
          measure!,
        )}&eik=${encodeURIComponent(eik ?? "")}`,
      ),
    enabled: !!measure,
    staleTime: Infinity,
  });

// One hospital's ЕЕОФ reporting coverage (migration 058): which quarters are
// present vs missing — the "gap vs drop" context for the report card. null when
// the hospital never reports.
export const useNzokFinancialsCoverageByEik = (eik?: string | null) =>
  useQuery({
    queryKey: ["nzok", "financials-coverage-by-eik", eik ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokFinancialsCoverageFile>(
        `/api/db/nzok-financials-coverage-by-eik?eik=${encodeURIComponent(eik!)}`,
      ),
    enabled: !!eik,
    staleTime: Infinity,
  });

// Pathway navigation (migration 059): which hospitals bill one clinical pathway,
// ranked by cases — the NHSU "who delivers this service package" view. VOLUME,
// not spend (the activity corpus has no per-pathway euros). null for an unknown
// procedure / until the activities corpus reaches the DB.
export const useNzokActivityByProcedure = (procedure?: string | null) =>
  useQuery({
    queryKey: ["nzok", "activity-by-procedure", procedure ?? ""] as const,
    queryFn: () =>
      // The migration-059 "spend" variant, which also carries the НРД list tariff
      // + implied spend once tariffs are loaded (null before).
      fetchDb<NzokActivityByProcedureFile>(
        `/api/db/nzok-activity-by-procedure-spend?procedure=${encodeURIComponent(
          procedure!,
        )}`,
      ),
    enabled: !!procedure,
    staleTime: Infinity,
  });

// Case-mix expected-vs-actual for one hospital (migration 059): expected Σ(НРД
// list tariff × cases) vs actual БМП paid — the STAR-PU / MSPB signal. null until
// pathway tariffs are loaded (a BG-egress ingest).
export const useNzokCasemixByEik = (eik?: string | null) =>
  useQuery({
    queryKey: ["nzok", "casemix-by-eik", eik ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokCasemixFile>(
        `/api/db/nzok-casemix-by-eik?eik=${encodeURIComponent(eik!)}`,
      ),
    enabled: !!eik,
    staleTime: Infinity,
  });

// One molecule's (INN) detail → the /molecule/:inn page: headline, its packs,
// and every hospital that paid above the year median for those packs. null when
// the INN has no above-median rows in the latest full year.
export const useNzokDrugMolecule = (inn?: string | null) =>
  useQuery({
    queryKey: ["nzok", "drug-molecule", inn ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokDrugMoleculeFile>(
        `/api/db/nzok-drug-molecule?inn=${encodeURIComponent(inn!)}`,
      ),
    enabled: !!inn,
    staleTime: Infinity,
  });

// One pack's detail → the /molecule/:inn/pack page: the latest dispersion band,
// the whole monthly median/p25/p75 trend (the "is the gap widening?" evidence),
// and the above-median facilities. Pack identity is (nationalNo, nzokCode); one
// side may be blank. null when the pack has no priced rows.
export const useNzokDrugPack = (
  nationalNo?: string | null,
  nzokCode?: string | null,
) =>
  useQuery({
    queryKey: ["nzok", "drug-pack", nationalNo ?? "", nzokCode ?? ""] as const,
    queryFn: () =>
      fetchDb<NzokDrugPackFile>(
        `/api/db/nzok-drug-pack?nationalNo=${encodeURIComponent(
          nationalNo ?? "",
        )}&nzokCode=${encodeURIComponent(nzokCode ?? "")}`,
      ),
    enabled: !!(nationalNo || nzokCode),
    staleTime: Infinity,
  });

// НЗОК prevention breakdown (~3 KB): preventive check-ups, immunisations and
// the maternal/child programmes, itemised from the annual execution report.
// Written by scripts/nzok/write_prevention.ts.
export const useNzokPrevention = () =>
  useQuery({
    queryKey: ["budget", "nzok", "prevention"] as const,
    queryFn: () =>
      fetchJson<NzokPreventionFile>("/budget/nzok/prevention.json"),
    staleTime: Infinity,
  });

// Public-vs-private hospital comparison (~31 KB precomputed blob). Powers the
// "ЕК съди България" band: the ownership split of НЗОК money, the 50%-threshold
// distribution, and the majority-public-but-no-tenders leaderboard.
export const useNzokPublicPrivate = () =>
  useQuery({
    queryKey: ["budget", "nzok", "public-private"] as const,
    queryFn: () =>
      fetchJson<NzokPublicPrivateFile>("/budget/nzok/public_private.json"),
    staleTime: Infinity,
  });

// НЗОК annual drug reimbursement by INN — the second-largest non-ЗОП line.
// Small (~7 KB: top-25 INN + ATC-group rollup). Drives the health pack's
// top-reimbursed-medicines tile.
export const useNzokDrugReimbursement = () =>
  useQuery({
    queryKey: ["budget", "nzok", "drug-reimbursement"] as const,
    queryFn: () =>
      fetchJson<NzokDrugReimbursementFile>(
        "/budget/nzok/drug_reimbursement.json",
      ),
    staleTime: Infinity,
  });

// Procedure code → official НРД name (клинична пътека / амбулаторна / клинична
// процедура). Static reference (~40 KB) generated by
// scripts/nzok/write_procedure_names.ts; the activity feed carries only the code.
// Returns the flat { code: name } map (or null / empty until the pipeline populates
// it); the tiles resolve via resolveProcedureName in @/lib/nzokProcedures.
export const useNzokProcedureNames = () =>
  useQuery({
    queryKey: ["budget", "nzok", "procedure-names"] as const,
    queryFn: async () => {
      const f = await fetchJson<NzokProcedureNamesFile>(
        "/budget/nzok/procedures.json",
      );
      return f?.names ?? null;
    },
    staleTime: Infinity,
  });

// Investment program — per-year per-project list parsed from the budget law's
// Приложение III. Drives the drilldown on the Sankey's "Капиталови разходи"
// leaf and per-region investment tiles.
export const useInvestmentProgramIndex = () =>
  useQuery({
    queryKey: ["budget", "investment-program", "index"] as const,
    queryFn: () =>
      fetchJson<InvestmentProgramIndexFile>(
        "/budget/investment_program/index.json",
      ),
    staleTime: Infinity,
  });

export const useInvestmentProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "investment-program", fiscalYear] as const,
    queryFn: () =>
      fetchJson<InvestmentProgramFile>(
        `/budget/investment_program/${fiscalYear}.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Sofia's annual капиталова програма — per-project capital-spending list
// extracted from Приложение №3 to the city's budget law. The Capital
// Projects tile on a Sofia settlement page filters this down to the
// settlement's parent район and shows the top items + a total. ~440 KB
// uncompressed; gzip on the GCS bucket brings it well under 50 KB.
//
// Known recap-vs-sum gap: ~18% of the headline figure is unattributed
// at project grain — the recap is the published city-wide ОБЩО (which
// includes some city-wide commitments not enumerated as individual
// objects). The tile shows the recap as the headline and the per-район
// breakdown from the attributed projects; both are honest views.
export const useSofiaCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "sofia", fiscalYear] as const,
    queryFn: () =>
      fetchJson<SofiaCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/sofia-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Varna's annual Капиталова програма (Приложение №4) — OCR'd via Gemini
// Vision from the rasterized varnacouncil.bg PDF, then rolled up into
// the same shape as Plovdiv. Five райони (Одесос, Приморски, Младост,
// Аспарухово, Владислав Варненчик) rendered stacked on the city's
// settlement / município page. Tile headline is the itemised sum
// (Ruse/SZ convention); the OCR'd "ОБЩО" figure is preserved on
// `publishedRecap` for reference.
export const useVarnaCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "varna", fiscalYear] as const,
    queryFn: () =>
      fetchJson<VarnaCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/varna-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Pleven's annual Капиталова програма (Приложения №4 + №10А) — OCR'd via
// Gemini Vision from the budget docket PDF. Single município, no райони.
// The structural dimension we expose is per-settlement (city + outlying
// villages) + per-funding-source (преходни остатъци / целеви субсидии /
// EU projects). Itemised sum 9.5M EUR matches published combined recap
// (Прил. №4 + №10А) exactly. Tile mirrors the Stara Zagora pattern.
export const usePlevenCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "pleven", fiscalYear] as const,
    queryFn: () =>
      fetchJson<PlevenCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/pleven-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Plovdiv's annual Капиталова програма — parsed from a borderless PDF on
// plovdiv.bg into ~567 line items + per-район rollup. Plovdiv has a single
// settlement record for the whole city, so the tile renders all 6 райони
// stacked instead of filtering to one (Sofia's pattern).
//
// Parser quality: project-sum is ~46M EUR (recap headline 71.4M EUR).
// The 25M EUR gap reflects the source-document convention: the recap is
// the published city-wide ОБЩО including non-itemized commitments
// (transfers, some EU-cofinanced items, paragraph-level rollups that
// don't decompose to individual line items). The same pattern appears
// in Ruse (recap 49.5M EUR vs per-sheet sum 26.2M EUR). The tile shows
// the recap as the headline (correct) and the per-project list contains
// only the items that DO carry a specific § code + description — no
// generic Дейност-category labels leak into top-N.
export const usePlovdivCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "plovdiv", fiscalYear] as const,
    queryFn: () =>
      fetchJson<PlovdivCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/plovdiv-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Burgas's annual Капиталова програма — extracted from the city's draft-
// budget XLSX workbook. Not районирана, so the tile groups by funding
// source (state subsidy / own / debt / EU / other / carry-over) instead
// of by район, plus a per-settlement strip for the ~14% of projects that
// name a village or city quarter in their description.
export const useBurgasCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "burgas", fiscalYear] as const,
    queryFn: () =>
      fetchJson<BurgasCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/burgas-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Ruse's annual капиталова програма — parsed from the обshtinaruse.bg
// year-end XLSX. Single município, but with DEDICATED PER-VILLAGE
// SHEETS — sub-settlement attribution is via workbook structure, so the
// LOCALISATION of any captured project to a village is 100% accurate
// (no free-text regex).
//
// Per-project amount = col F (Уточнен план = revised plan for the
// fiscal year). The recap headline is computed as the sum of per-sheet
// ОБЩО col F values across all 70 spending-unit sheets — this matches
// the per-project list to the byte. The Общо sheet's own R8 col F
// shows a HIGHER figure (~96.8M BGN vs 51.3M BGN per-sheet sum for
// 2025) because it includes a city-wide "Преходен остатък ДДД"
// (delegated-state-activity carry-over, idx 21 ≈ 49.5M BGN) that
// doesn't decompose to any individual spending unit. Using it as the
// recap would make the tile show a number the per-project list can't
// substantiate, so we deliberately don't.
export const useRuseCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "ruse", fiscalYear] as const,
    queryFn: () =>
      fetchJson<RuseCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/ruse-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Stara Zagora's annual Капиталова програма (Приложение №4) — parsed
// from the council-budget PDF via `pdftotext -layout` (clean row-based
// extraction). The tile shows the itemised sum (~14M EUR) as the
// headline so it equals what the per-project list sums to — same
// Ruse-style convention. The PDF's own "КАПИТАЛОВИ РАЗХОДИ - ОБЩО"
// recap (29.3M EUR) is kept on the JSON's `publishedRecap` field for
// reference but not surfaced as the tile headline because the gap
// (city-wide commitments, paragraph-level rollups) can't be substantiated
// from the line-item list users can drill into.
export const useStaraZagoraCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: [
      "budget",
      "capital_programs",
      "stara_zagora",
      fiscalYear,
    ] as const,
    queryFn: () =>
      fetchJson<StaraZagoraCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/stara_zagora-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Shumen — Tier-2 oblast capital (SHU30, 27 settlements). 15-page
// born-digital PDF found via the Playwright budget-portal harvester.
// Same shape as Sliven (per-village rollup + top projects).
export const useShumenCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "shumen", fiscalYear] as const,
    queryFn: () =>
      fetchJson<ShumenCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/shumen-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Asenovgrad — large second-tier town (PDV01, Plovdiv oblast). Single
// município with 29 settlements; OCR-derived from a 10-page born-digital
// PDF. Same shape as Sliven (per-village rollup + top projects).
export const useAsenovgradCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "asenovgrad", fiscalYear] as const,
    queryFn: () =>
      fetchJson<AsenovgradCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/asenovgrad-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Dobrich — Tier-2 oblast capital, single-settlement município (DOB28).
// Sourced from an inline HTML table on dobrich.bg (no OCR / PDF needed).
// Tile pattern: Burgas-style funding-source mini-grid + top projects.
export const useDobrichCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "dobrich", fiscalYear] as const,
    queryFn: () =>
      fetchJson<DobrichCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/dobrich-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Sliven — Tier-2 oblast capital, single município (SLV20, EKATTE 67338).
// Same shape as Stara Zagora (per-village rollup, "honest tile" with
// itemised total as headline + publishedRecap preserved). Source is a
// 23-page rasterized PDF on mun.sliven.bg, OCR'd by sliven_ocr.ts.
export const useSlivenCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "sliven", fiscalYear] as const,
    queryFn: () =>
      fetchJson<SlivenCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/sliven-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Vidin — Tier-2 oblast capital (VID09, 34 settlements). The
// year-end "Отчет капиталови разходи" .doc is parsed directly by
// vidin.ts (no OCR — born-text). 2023 ingest covers a 90%
// settlement-tagged execution report, currently the only year on
// disk; back-years exist on vidin.bg and could be added the same way.
export const useVidinCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "vidin", fiscalYear] as const,
    queryFn: () =>
      fetchJson<VidinCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/vidin-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Самоков — Sofia-oblast município (SFO39, 28 settlements). Born-
// digital PDF on samokov.bg; OCR via Gemini Vision.
export const useSamokovCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "samokov", fiscalYear] as const,
    queryFn: () =>
      fetchJson<SamokovCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/samokov-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Велинград — Pazardjik-oblast município (PAZ08, 21 settlements).
// Born-digital PDF on m.velingrad.bg; OCR via Gemini Vision.
export const useVelingradCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "velingrad", fiscalYear] as const,
    queryFn: () =>
      fetchJson<VelingradCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/velingrad-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Дупница — Kyustendil-oblast município (KNL48, 17 settlements).
// Born-digital MINFIN B3 PDF on dupnitsa.bg; OCR via Gemini Vision.
export const useDupnitsaCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "dupnitsa", fiscalYear] as const,
    queryFn: () =>
      fetchJson<DupnitsaCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/dupnitsa-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Ловеч — Oblast capital (LOV18, 35 settlements). Scanned PDF, capital
// section on pages 36-42, OCR via Gemini Vision. Multi-column layout
// where OCR sometimes mis-picks a column; publishedRecap is overridden
// with the council's authoritative total and the tile uses it for the
// headline. Per-village breakdown remains useful for relative rankings.
export const useLovechCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "lovech", fiscalYear] as const,
    queryFn: () =>
      fetchJson<LovechCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/lovech-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Кърджали — Oblast capital (KRZ16, 118 settlements). Born-digital
// landscape PDF discovered via Google indexing. OCR via Gemini Vision.
export const useKardzhaliCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "kardzhali", fiscalYear] as const,
    queryFn: () =>
      fetchJson<KardzhaliCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/kardzhali-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Ямбол — Oblast capital (JAM26), single-settlement. Capital list
// from Прил. 4 (2022-2024) / Прил. 5 (2025) inside the council budget
// archive. PDF via Gemini Vision OCR.
export const useYambolCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "yambol", fiscalYear] as const,
    queryFn: () =>
      fetchJson<YambolCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/yambol-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Габрово — Oblast capital (GAB05, 134 settlements). 9-page born-
// digital landscape PDF on gabrovo.bg; OCR via Gemini Vision.
export const useGabrovoCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "gabrovo", fiscalYear] as const,
    queryFn: () =>
      fetchJson<GabrovoCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/gabrovo-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Хасково — Oblast capital (HKV34, 37 settlements). 19-page born-
// digital landscape PDF on haskovo.bg; OCR via Gemini Vision.
export const useHaskovoCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "haskovo", fiscalYear] as const,
    queryFn: () =>
      fetchJson<HaskovoCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/haskovo-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Перник — Oblast capital (PER32, 24 settlements). Single-sheet XLS
// on pernik.bg, already in EUR (post-euro). No OCR needed.
export const usePernikCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "pernik", fiscalYear] as const,
    queryFn: () =>
      fetchJson<PernikCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/pernik-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Велико Търново — Tier-2 oblast capital (VTR04, 89 settlements). Source
// is a clean XLSX with a dedicated "Pril15" sheet (Инвестиционна програма) —
// no OCR. 2025 plan covers 382 projects totalling ~€47.1M.
export const useVelikoTarnovoCapitalProgram = (
  fiscalYear: number | undefined,
) =>
  useQuery({
    queryKey: [
      "budget",
      "capital_programs",
      "veliko_tarnovo",
      fiscalYear,
    ] as const,
    queryFn: () =>
      fetchJson<VelikoTarnovoCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/veliko_tarnovo-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Карлово — Plovdiv-oblast município (PDV13, 27 settlements). Source is
// a clean XLSX (Приложение № 7 — план за финансиране на капиталови
// разходи) on karlovo.bg — no OCR. 2025 plan covers 136 projects
// totalling ~€15.0M.
export const useKarlovoCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "karlovo", fiscalYear] as const,
    queryFn: () =>
      fetchJson<KarlovoCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/karlovo-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// МРРБ IPOP — Инвестиционна програма за общински проекти. National
// summary file (~80KB) carries totals + per-município / per-oblast
// aggregates; per-município shard files carry the full project list
// for that município.
export const useIpopNational = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "ipop", "national", fiscalYear] as const,
    queryFn: () =>
      fetchJson<IpopNationalFile>(`/budget/ipop/${fiscalYear}.json`),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

export const useIpopMunicipality = (obshtinaCode: string | undefined) =>
  useQuery({
    queryKey: ["budget", "ipop", "municipality", obshtinaCode] as const,
    queryFn: () =>
      fetchJson<IpopMunicipalityFile>(
        `/budget/ipop/municipalities/${obshtinaCode}.json`,
      ),
    enabled: !!obshtinaCode,
    staleTime: Infinity,
  });

// Монтана — Montana oblast capital (MON29, 24 settlements). Source is
// the council's 5-page scanned "Капиталова програма за 2025 г." on
// montana.bg — OCR via Gemini Vision. Parser uses page 5 (consolidated
// summary) only; pages 1-4 are funding-source sub-appendices that
// would double-count. 2025: 9 projects, ~€29.1M.
export const useMontanaCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "montana", fiscalYear] as const,
    queryFn: () =>
      fetchJson<MontanaCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/montana-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Кюстендил — Kyustendil oblast capital (KNL29, 72 settlements).
// Source is Прил. №6 inside the council's "Окончателен годишен план"
// PDF on obs.kyustendil.bg — OCR via Gemini Vision after pre-slicing
// pages 30-40. 2025 final plan: 246 projects, ~€11.0M.
export const useKyustendilCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "kyustendil", fiscalYear] as const,
    queryFn: () =>
      fetchJson<KyustendilCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/kyustendil-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Казанлък — Stara Zagora oblast município (SZR12, 20 settlements).
// Source is the council's "Приложения" PDF (Приложение №4 — Проект на
// инвестиционна програма); URL discovered via the kazanlak.bg Nuxt
// _payload.json. OCR via Gemini Vision. 2025 plan covers 201 projects
// totalling ~€7.9M.
export const useKazanlakCapitalProgram = (fiscalYear: number | undefined) =>
  useQuery({
    queryKey: ["budget", "capital_programs", "kazanlak", fiscalYear] as const,
    queryFn: () =>
      fetchJson<KazanlakCapitalProgramFile>(
        `/budget/capital_programs/${fiscalYear}/kazanlak-tile.json`,
      ),
    enabled: !!fiscalYear,
    staleTime: Infinity,
  });

// Generic top-projects-from-capital-programme reader for the My-Area
// tile. The per-município hooks above each return tile-specific typed
// shapes (Sofia has byRayon, Burgas has bySettlement, Pleven has
// byFundingSource, etc.); this hook returns a slim, schema-agnostic
// view — top N projects by amountEur + grand total + fiscal year —
// suitable for surfacing on a card that doesn't need the full plan.
//
// Most wired municípios ship a 2025-cycle plan. CAPITAL_PROGRAMS_LATEST
// records the most recent fiscal year on disk per município (2025 by
// default; older for the few stragglers, 2026 for Pernik). When a new
// year lands for a slug, update this table.

const OBSHTINA_TO_CAPITAL_SLUG: Record<string, string> = {
  SOF00: "sofia",
  SOF46: "sofia", // Sofia município shape (vs the per-район S2xxx)
  VAR06: "varna",
  PDV22: "plovdiv",
  BGS04: "burgas",
  PVN24: "pleven",
  RSE25: "ruse",
  SZR23: "stara_zagora",
  SHU30: "shumen",
  PDV01: "asenovgrad",
  DOB28: "dobrich",
  SLV20: "sliven",
  VID09: "vidin",
  SFO39: "samokov",
  PAZ08: "velingrad",
  KNL48: "dupnitsa",
  LOV18: "lovech",
  KRZ16: "kardzhali",
  JAM26: "yambol",
  GAB05: "gabrovo",
  HKV34: "haskovo",
  PER32: "pernik",
  VTR04: "veliko_tarnovo",
  PDV13: "karlovo",
  MON29: "montana",
  KNL29: "kyustendil",
  SZR12: "kazanlak",
};

const CAPITAL_PROGRAMS_DEFAULT_YEAR = 2025;
const CAPITAL_PROGRAMS_LATEST: Record<string, number> = {
  pernik: 2026,
  haskovo: 2024, // 2025 not yet ingested
  vidin: 2023, // 2024-2025 not yet ingested
};
const capitalProgramLatestYear = (slug: string): number =>
  CAPITAL_PROGRAMS_LATEST[slug] ?? CAPITAL_PROGRAMS_DEFAULT_YEAR;

/** Resolve an obshtina code to its capital-programme slug. Sofia districts
 *  (S2xxx) roll up to "sofia" — the city-wide programme covers them. */
const capitalProgramSlugForObshtina = (
  obshtina: string | undefined,
): string | null => {
  if (!obshtina) return null;
  if (/^S2\d{3}$/.test(obshtina)) return "sofia";
  return OBSHTINA_TO_CAPITAL_SLUG[obshtina] ?? null;
};

export type CapitalProgramTopProject = {
  id?: number | string;
  name: string;
  totalEur: number;
};

export type CapitalProgramTileSlim = {
  fiscalYear: number;
  grandTotalEur: number;
  topProjects: CapitalProgramTopProject[];
  /** "rayon" when the projects are filtered to a Sofia район (we found
   *  enough tagged projects to fill the top-N); "city" when we're
   *  showing the município-wide list. */
  scope: "rayon" | "city";
  /** When scope is "rayon", the район code we filtered by (e.g.
   *  "SREDETS"). Null otherwise. */
  rayonCode: string | null;
};

type CapitalProgramRawTile = {
  fiscalYear: number;
  recapitulation?: { total?: { amountEur?: number } };
  projects?: Array<{
    id?: number | string;
    name?: string;
    total?: { amountEur?: number };
    rayons?: string[];
  }>;
  // Sofia tile only: per-район rollup with the район's own topProjects
  // list. tile.json's top-level `projects[]` carries only the city-wide
  // top ~30 — too few to give most districts three rows. byRayon[].topProjects
  // is pre-computed against the full project set.
  byRayon?: Array<{
    code: string;
    projectCount: number;
    topProjects?: Array<{
      id?: number | string;
      name?: string;
      total?: { amountEur?: number };
    }>;
  }>;
};

export const useCapitalProgramsTopProjects = (
  obshtina: string | undefined,
  topN = 3,
) => {
  const slug = capitalProgramSlugForObshtina(obshtina);
  // For Sofia districts (S2xxx) we try to filter the city-wide capital
  // programme to projects tagged with this район — more personally
  // relevant than the city-wide top-3. The Sofia tile schema records
  // each project's rayons[] (capital_programs/sofia.ts emits these from
  // the район text in the project name + a curated mapping). If the
  // район has fewer than topN tagged projects we fall back to city-wide.
  const rayonCode = obshtina ? rayonFromObshtina(obshtina) : null;
  return useQuery({
    queryKey: [
      "budget",
      "capital_programs",
      "top_projects",
      slug,
      rayonCode,
      topN,
    ] as const,
    queryFn: async (): Promise<CapitalProgramTileSlim | null> => {
      if (!slug) return null;
      const year = capitalProgramLatestYear(slug);
      const file = await fetchJson<CapitalProgramRawTile>(
        `/budget/capital_programs/${year}/${slug}-tile.json`,
      );
      // fetchJson returns null on 404. Guard against that so a stale
      // CAPITAL_PROGRAMS_LATEST entry doesn't surface as an exception.
      if (!file) return null;

      const cityProjects = (file.projects ?? []).filter(
        (p) => (p.total?.amountEur ?? 0) > 0 && !!p.name,
      );
      const cityTop = [...cityProjects]
        .sort((a, b) => (b.total?.amountEur ?? 0) - (a.total?.amountEur ?? 0))
        .slice(0, topN);

      // Sofia район path — use the pre-computed byRayon[].topProjects
      // for the user's район (it ranks against the full project set,
      // whereas tile.json's top-level `projects[]` is only the city-wide
      // top ~30, which leaves most districts with 0-1 hits even when they
      // have a dozen projects). Fall back to city-wide if the район
      // isn't in byRayon or has < topN projects.
      let scope: "rayon" | "city" = "city";
      let topProjects: Array<{
        id?: number | string;
        name?: string;
        total?: { amountEur?: number };
      }> = cityTop;
      if (rayonCode && slug === "sofia") {
        const rayonEntry = file.byRayon?.find((r) => r.code === rayonCode);
        const rayonTop = (rayonEntry?.topProjects ?? [])
          .filter((p) => (p.total?.amountEur ?? 0) > 0 && !!p.name)
          .slice(0, topN);
        if (rayonTop.length >= topN) {
          scope = "rayon";
          topProjects = rayonTop;
        }
      }

      const mapped = topProjects.map((p) => ({
        id: p.id,
        name: p.name!,
        totalEur: p.total?.amountEur ?? 0,
      }));
      return {
        fiscalYear: file.fiscalYear,
        grandTotalEur: file.recapitulation?.total?.amountEur ?? 0,
        topProjects: mapped,
        scope,
        rayonCode: scope === "rayon" ? rayonCode : null,
      };
    },
    enabled: !!slug,
    staleTime: Infinity,
  });
};

// Policy-simulator baseline — one small derived file carrying the executed
// revenue lines, pre-scaled VAT consumption slices + calibration, and the
// МОД-cap identity aggregates. Assembled by run_policy_baseline.ts.
export const usePolicyBaseline = () =>
  useQuery({
    queryKey: ["budget", "policy-baseline"] as const,
    queryFn: () =>
      fetchJson<PolicyBaselineFile>("/budget/derived/policy_baseline.json"),
    staleTime: Infinity,
  });

// Municipal cash-execution (касово изпълнение по ЕБК) — plan-vs-actual revenue
// and expense by economic paragraph, sourced from the MINFIN B3 report a few
// общини publish to data.egov.bg. The index lists covered munis + years; the
// per-(muni, year) file is small (~12 KB), so no tile-shrink sidecar.
export const useMunicipalExecutionIndex = () =>
  useQuery({
    queryKey: ["budget", "municipal-execution", "index"] as const,
    queryFn: () =>
      fetchJson<MunicipalExecutionIndexFile>(
        "/budget/municipal_execution/index.json",
      ),
    staleTime: Infinity,
  });

export const useMunicipalExecution = (
  muniSlug: string | undefined,
  fiscalYear: number | undefined,
) =>
  useQuery({
    queryKey: ["budget", "municipal-execution", muniSlug, fiscalYear] as const,
    queryFn: () =>
      fetchJson<MunicipalExecutionFile>(
        `/budget/municipal_execution/${muniSlug}/${fiscalYear}.json`,
      ),
    enabled: !!muniSlug && !!fiscalYear,
    staleTime: Infinity,
  });
