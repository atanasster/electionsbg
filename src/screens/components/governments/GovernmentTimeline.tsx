import { FC, ReactElement, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Government,
  GovernmentEndReason,
} from "@/data/governments/useGovernments";
import {
  MacroIndicatorKey,
  MacroPayload,
  labelForFractionalX,
  pointToFractionalX,
} from "@/data/macro/useMacro";
import { cabinetMetricsFor } from "@/data/macro/kpiSelectors";
import {
  cabinetFullLabel,
  cabinetShortLabel,
} from "@/data/governments/cabinetLabel";
import { ChartEventsStrip } from "./ChartEventsStrip";
import type { ChartEvent } from "./chartEvents";
import type {
  PeerGeo,
  PeerIndicatorBlock,
  PeerQuarterlyPoint,
} from "@/data/macro/useMacroPeers";
import { Tooltip as UxTooltip } from "@/ux/Tooltip";
import { useMeasuredWidth } from "@/ux/useMeasuredWidth";
import { tooltipSurfaceClass } from "@/components/ui/tooltipSurface";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useMps } from "@/data/parliament/useMps";
import { useCanonicalParties } from "@/data/parties/useCanonicalParties";
import { MpAvatar } from "@/screens/components/candidates/MpAvatar";
import {
  toFractionalYear,
  xDomainFor,
} from "@/screens/components/governments/governmentTimelineUtils";
import {
  colorForGovernment,
  colorForGovernmentSolid,
} from "@/screens/components/governments/governmentColors";
import { useChartInsets } from "@/screens/components/governments/governmentChartInsets";
import type {
  IndicatorGroup,
  IndicatorSpec,
  IndicatorToggle,
} from "@/screens/components/governments/indicatorToggle";
import { useMediaQueryMatch } from "@/ux/useMediaQueryMatch";
import { formatDate } from "@/lib/formatDate";
import { STOCKS } from "@/screens/components/macro/municipalStocks";

const ELECTION_DATES = [
  "2005_06_25",
  "2009_07_05",
  "2013_05_12",
  "2014_10_05",
  "2017_03_26",
  "2021_04_04",
  "2021_07_11",
  "2021_11_14",
  "2022_10_02",
  "2023_04_02",
  "2024_06_09",
  "2024_10_27",
  "2026_04_19",
];

const isoFromElectionKey = (key: string) => key.replace(/_/g, "-");

// Reused per chart so the line palette stays consistent across the page.
// Colours may repeat across charts (gdpGrowth and inflationCore both green,
// inflation and inflationEnergy both red) — they never appear in the same
// chart together, so within-chart contrast is what matters.
const MUNICIPAL_STOCK_COLORS = Object.fromEntries(
  STOCKS.map((s) => [s.key, s.color]),
) as Record<(typeof STOCKS)[number]["key"], string>;

const SERIES_COLORS: Record<MacroIndicatorKey, string> = {
  // economy
  gdpGrowth: "#10b981",
  inflation: "#ef4444",
  unemployment: "#3b82f6",
  // Same blue as the quarterly `unemployment` — it is the same metric at
  // monthly cadence (the labour panel's main line); the quarterly series then
  // renders as faint reference dots in the same hue.
  unemploymentMonthly: "#3b82f6",
  // …and the same red as the quarterly `inflation`, for the same reason: one
  // metric at two cadences, monthly as the line and quarterly as the reference.
  inflationMonthly: "#ef4444",
  // labour market — participation panel (teal/violet, high mutual contrast);
  // labourSlack is a callout, never a chart line, but the palette map is total.
  employmentRate: "#0d9488",
  activityRate: "#7c3aed",
  labourSlack: "#b45309",
  gdpPerCapita: "#a855f7",
  nominalGdp: "#d946ef",
  // fiscal / external
  govDebt: "#0891b2",
  budgetBalance: "#e11d48",
  currentAccount: "#7c3aed",
  // authoritative annual ESA deficit/surplus ratio (EDP notification)
  esaBalanceAnnual: "#be123c",
  // nominal fiscal / external
  govDebtNominal: "#0891b2",
  debtIssuance: "#0d9488",
  budgetBalanceNominal: "#e11d48",
  currentAccountNominal: "#7c3aed",
  govRevenue: "#15803d",
  govExpenditure: "#c2410c",
  fdiInward: "#c026d3",
  fiscalReserve: "#0f766e",
  // Minfin КФП — cash balance + arrears (annual)
  cashBalance: "#f43f5e",
  arrears: "#b45309",
  // Фискален съвет capex execution (% of plan) — ДБ darker, КФП lighter
  capexExecStateBudget: "#1d4ed8",
  capexExecKfp: "#0891b2",
  // The three municipal liability stocks. They are never drawn on THIS
  // timeline — they belong to MunicipalCommitmentsTile, which owns the palette
  // — but this map is total, so they need an entry. Read from that tile's own
  // STOCKS rather than restated, so a palette tweak cannot leave the two
  // disagreeing in the one place nobody would look.
  ...MUNICIPAL_STOCK_COLORS,
  // HICP breakdown (stacked area uses these directly)
  inflationFood: "#f59e0b",
  inflationEnergy: "#dc2626",
  inflationServices: "#3b82f6",
  inflationCore: "#10b981",
  // activity (index 2021 = 100) + labour income (% YoY)
  industrialProd: "#047857",
  retailVolume: "#0d9488",
  labourIncome: "#65a30d",
  // productivity block (index 2015 = 100) — cost lines warm, output line cool,
  // so "what we pay" and "what we produce" never read as the same family.
  labourProductivity: "#0284c7",
  unitLabourCost: "#ea580c",
  compensationPerEmployee: "#b45309",
  priceIndex: "#9f1239",
  taxWedge: "#7c3aed",
  // private debt by sector — warm for households, cool for firms, both
  // distinct from govDebt's cyan on the same page
  householdDebt: "#db2777",
  corporateDebt: "#4f46e5",
  // sentiment (different scales — own chart)
  consumerConfidence: "#38bdf8",
  economicSentiment: "#4f46e5",
  // social — youth unemployment in orange so it contrasts with the blue
  // total-unemployment line when both share the labour-market panel (it
  // renders solo elsewhere, where the hue is arbitrary).
  youthUnemployment: "#ea580c",
  housePricesYoY: "#a16207",
  gini: "#7c3aed",
  povertyRate: "#be185d",
  // criminal justice
  intentionalHomicideRate: "#b91c1c",
  prisonPopulationRate: "#475569",
  // governance / curated
  wgiRuleOfLaw: "#0ea5e9",
  wgiControlOfCorruption: "#8b5cf6",
  wgiGovEffectiveness: "#06b6d4",
  cpi: "#f59e0b",
  trustParliament: "#dc2626",
  trustGovernment: "#0d9488",
  trustEu: "#2563eb",
  euFunds: "#6366f1",
  euContribution: "#f97316",
};

// Per-indicator peer block. Threading this through makes the chart render
// muted peer lines underneath the BG line; the EU27 dashed reference is
// always shown when present, the four peer-country lines (RO/GR/HU/HR) only
// when the parent flips `peerCompareEnabled` (the IndicatorsScreen-wide
// "Compare" toggle). Optional everywhere — existing callers on Governments
// and dashboard tiles pass nothing and render identically to before.
export type PeerOverlay = Partial<
  Record<MacroIndicatorKey, PeerIndicatorBlock>
>;

// Per-geo stroke colors for peer lines. EU27 is the headline reference and
// uses a neutral slate; the four peers use desaturated flag-tinged hues so
// each country is identifiable at a glance, but always at lower opacity +
// thinner stroke than the BG line.
const PEER_STROKES: Record<
  Exclude<PeerGeo, "BG">,
  { stroke: string; dash?: string; width: number }
> = {
  EU27_2020: { stroke: "#475569", dash: "6 3", width: 1.6 },
  RO: { stroke: "#f59e0b", width: 1.2 },
  GR: { stroke: "#2563eb", width: 1.2 },
  HU: { stroke: "#16a34a", width: 1.2 },
  HR: { stroke: "#be123c", width: 1.2 },
};

const PEER_COUNTRIES_BEYOND_EU: Exclude<PeerGeo, "BG" | "EU27_2020">[] = [
  "RO",
  "GR",
  "HU",
  "HR",
];

// Compose the dataKey we use inside Recharts rows for a peer point. Kept as
// a helper so the render and the row-builder can't drift apart.
const peerDataKey = (indicator: MacroIndicatorKey, geo: PeerGeo): string =>
  `${indicator}__${geo}`;

// Rows are keyed by fractional year (mid-year for annual, mid-quarter for
// quarterly). Sparse — most cells are undefined when cadences are mixed,
// which is fine because `<Line connectNulls>` handles it.
//
// `MacroIndicatorKey` covers the BG columns; peer columns use the
// `indicator__geo` composite key (string) so we widen the type.
type ChartRow = {
  x: number;
} & Partial<Record<MacroIndicatorKey, number>> &
  Record<string, number | undefined>;

const buildChartData = (
  macro: MacroPayload | undefined,
  keys: MacroIndicatorKey[],
  peerOverlay?: PeerOverlay,
): ChartRow[] => {
  if (!macro) return [];
  const rows = new Map<number, ChartRow>();
  for (const k of keys) {
    for (const p of macro.series[k] ?? []) {
      const x = pointToFractionalX(p);
      const row = rows.get(x) ?? ({ x } as ChartRow);
      row[k] = p.value;
      rows.set(x, row);
    }
    const overlay = peerOverlay?.[k];
    if (overlay) {
      const entries = Object.entries(overlay.series) as [
        PeerGeo,
        PeerQuarterlyPoint[] | undefined,
      ][];
      for (const [geo, points] of entries) {
        if (geo === "BG" || !points) continue;
        for (const p of points) {
          const x = pointToFractionalX(p);
          const row = rows.get(x) ?? ({ x } as ChartRow);
          row[peerDataKey(k, geo)] = p.value;
          rows.set(x, row);
        }
      }
    }
  }
  return [...rows.values()].sort((a, b) => a.x - b.x);
};

type Toggle = Partial<Record<MacroIndicatorKey, boolean>>;

const PEER_TOOLTIP_LABEL: Record<
  Exclude<PeerGeo, "BG">,
  { bg: string; en: string }
> = {
  EU27_2020: { bg: "ЕС", en: "EU" },
  RO: { bg: "РО", en: "RO" },
  GR: { bg: "ГР", en: "GR" },
  HU: { bg: "УН", en: "HU" },
  HR: { bg: "ХР", en: "HR" },
};

const TooltipContent: FC<{
  active?: boolean;
  payload?: { value: number; dataKey: string; color: string }[];
  label?: number;
  governments: Government[];
  lang: "en" | "bg";
  indicatorTitles: MacroPayload["indicators"];
  enabled: Toggle;
  caretakerLabel: string;
  regularLabel: string;
  unitFormatter: (key: MacroIndicatorKey, value: number) => string;
  macro?: MacroPayload;
  cabinetAvgLabel: string;
}> = ({
  active,
  payload,
  label,
  governments,
  lang,
  indicatorTitles,
  enabled,
  caretakerLabel,
  regularLabel,
  unitFormatter,
  macro,
  cabinetAvgLabel,
}) => {
  if (!active || label === undefined) return null;
  // label is the fractional x of the hovered row — match cabinets in office
  // at that instant rather than at year resolution.
  const t = label;
  const matching = governments.filter((g) => {
    const s = toFractionalYear(g.startDate);
    const e = g.endDate ? toFractionalYear(g.endDate) : 9999;
    return s <= t && e >= t;
  });

  // Split the recharts payload into BG (bare indicator key) vs peer (composite
  // `indicator__geo` key) entries. We group peers by indicator below so each
  // BG row gets its own peer summary line.
  const bgEntries: { value: number; dataKey: string; color: string }[] = [];
  const peerByIndicator: Record<
    string,
    { geo: Exclude<PeerGeo, "BG">; value: number; color: string }[]
  > = {};
  for (const p of payload ?? []) {
    if (typeof p.value !== "number") continue;
    const dk = p.dataKey;
    const split = dk.indexOf("__");
    if (split < 0) {
      bgEntries.push(p);
      continue;
    }
    const indicator = dk.slice(0, split) as MacroIndicatorKey;
    const geo = dk.slice(split + 2) as Exclude<PeerGeo, "BG">;
    if (!enabled[indicator]) continue;
    (peerByIndicator[indicator] ??= []).push({
      geo,
      value: p.value,
      color: p.color,
    });
  }

  // Enriched cabinet block: for every cabinet in office at this x, show the
  // tenure-average for the three headline rate metrics (gdp/inflation/unemp).
  // Tells the reader "this cabinet's overall record on these series" without
  // needing to leave the chart. Skipped when macro is unavailable so the
  // tooltip still renders during a partial load.
  const cabinetAverages = matching.map((g) =>
    macro ? cabinetMetricsFor(g, macro) : null,
  );

  return (
    <div className={cn(tooltipSurfaceClass, "px-3 py-2 text-xs max-w-xs")}>
      <div className="font-semibold mb-1">{labelForFractionalX(label)}</div>
      {matching.map((g, i) => {
        const avg = cabinetAverages[i];
        const fmt = (v: number | null) =>
          v == null ? "—" : `${v.toFixed(1)}%`;
        return (
          <div key={g.id} className="mb-1">
            <div>
              <span className="font-semibold">
                {lang === "bg" ? g.pmBg : g.pmEn}
              </span>
              <span className="ml-1 text-muted-foreground">
                ({g.type === "caretaker" ? caretakerLabel : regularLabel})
              </span>
            </div>
            {avg ? (
              <div className="text-[10px] text-muted-foreground tabular-nums mt-0.5">
                {cabinetAvgLabel}
                {": "}
                ВВП {fmt(avg.avgGdpGrowth)} · инфл. {fmt(avg.avgInflation)} ·
                безр. {fmt(avg.avgUnemployment)}
              </div>
            ) : null}
          </div>
        );
      })}
      <div className="mt-1 border-t border-border pt-1 flex flex-col gap-0.5">
        {bgEntries
          .filter((p) => enabled[p.dataKey as MacroIndicatorKey])
          .map((p) => {
            const indicator = p.dataKey as MacroIndicatorKey;
            const meta = indicatorTitles[indicator];
            const peers = peerByIndicator[indicator];
            return (
              <div key={p.dataKey} className="flex flex-col">
                <div className="flex justify-between gap-2">
                  <span style={{ color: p.color }}>
                    {lang === "bg" ? meta.titleBg : meta.titleEn}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {unitFormatter(indicator, p.value)}
                  </span>
                </div>
                {peers && peers.length > 0 ? (
                  <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground tabular-nums pl-1">
                    {peers.map((pp) => (
                      <span key={pp.geo} className="inline-flex gap-0.5">
                        <span style={{ color: pp.color }}>
                          {PEER_TOOLTIP_LABEL[pp.geo][lang]}
                        </span>
                        <span>{unitFormatter(indicator, pp.value)}</span>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
      </div>
    </div>
  );
};

// Cabinet strip rendered as a flex row above the chart. Padding mirrors the
// chart's left margin (8) + YAxis width (36) and right margin (32) so each
// pill aligns with the plot area below.
//
// Cabinets vary widely in tenure (Borisov-III ran 4 years; the Райков caretaker
// ran ~2.5 months). Wide pills get horizontal text; narrow ones use rotated
// (vertical) text so the surname still reads. Pills below ~1% of the timeline
// drop the label entirely — the colour band + tooltip carry the identification.
// On phone-width viewports the timeline is only ~300px wide, so even a 4-year
// pill is too narrow for a 7–9 char Bulgarian surname horizontal. We force
// every pill vertical and make the strip taller (h-24 ≈ 96px) so the full
// surname fits.
const PILL_HORIZONTAL_THRESHOLD_DESKTOP = 5; // pct width
const PILL_HORIZONTAL_THRESHOLD_MOBILE = Infinity; // never horizontal
const PILL_LABEL_THRESHOLD = 1; // pct width
// Mobile: drop labels for cabinets shorter than ~7 months (3% of a 20-year
// span). Without this, the 2021–2024 cluster of short caretakers (two Янев,
// two Главчев, Близнашки, Герджиков) crowds into adjacent vertical labels
// that read as one merged block. The colour band and tooltip still
// identify each cabinet — only the inline label drops.
const PILL_LABEL_THRESHOLD_MOBILE = 3; // pct width

// Mobile-scrollable layout (standalone strip, no chart x-axis alignment).
// Pills get a min-width floor so every cabinet — including short caretakers —
// fits a vertical Cyrillic surname. Above the floor, widths stay proportional
// to tenure so the timeline metaphor survives. The whole strip overflows the
// viewport and scrolls horizontally; pills wider than HORIZONTAL_PX show
// horizontal text instead of rotated.
const MOBILE_SCROLL_MIN_PILL_PX = 32;
const MOBILE_SCROLL_TARGET_TOTAL_PX = 800;
const MOBILE_SCROLL_HORIZONTAL_PX = 64;

// Compact strip: the label threshold is in PIXELS, measured off the rendered
// strip — NOT a percentage. A percentage is width-blind, and the compact strip
// is the one variant that runs at wildly different widths: the same 8% that is
// a readable 64px under a full-width chart is 23px inside a phone-width card,
// where every surname renders as "Б…". Roughly the width of the shortest PM
// surname at text-[10px] plus the pill's px-1 padding.
const COMPACT_LABEL_MIN_PX = 46;

const formatDateLocal = (iso: string | null, lang: "en" | "bg"): string =>
  iso ? formatDate(iso, lang) : "—";

const PillTooltip: FC<{
  g: Government;
  allGovernments: Government[];
  lang: "en" | "bg";
}> = ({ g, allGovernments, lang }) => {
  const { t } = useTranslation();
  const { findMpByName } = useMps();
  const endReasonMap: Record<GovernmentEndReason, string> = {
    term_end: t("gov_end_term_end"),
    election: t("gov_end_election"),
    snap_election: t("gov_end_snap_election"),
    no_confidence: t("gov_end_no_confidence"),
    resignation: t("gov_end_resignation"),
    rotation_failed: t("gov_end_rotation_failed"),
    incumbent: t("gov_end_incumbent"),
  };
  const fullName = cabinetFullLabel(g, allGovernments, lang);
  const parties = lang === "bg" ? g.parties : (g.partiesEn ?? g.parties);
  const endReasonText = lang === "bg" ? g.endReasonBg : g.endReasonEn;
  const mp = findMpByName(g.pmBg);
  const isCaretaker = g.type === "caretaker";
  const pmPartyLabel = isCaretaker
    ? lang === "bg"
      ? g.pmPartyBg
      : (g.pmPartyEn ?? g.pmPartyBg)
    : parties[0];
  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <div className="flex items-center gap-2">
        <MpAvatar
          name={g.pmBg}
          mpId={mp?.id}
          className="h-7 w-7"
          showPartyRing={false}
        />
        <div className="flex flex-col leading-tight min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold">{fullName}</span>
            <span className="opacity-70">
              ({isCaretaker ? t("gov_type_caretaker") : t("gov_type_regular")})
            </span>
          </div>
          {pmPartyLabel ? (
            <span className="text-[10px] uppercase tracking-wide opacity-70">
              {isCaretaker ? `(${pmPartyLabel})` : pmPartyLabel}
            </span>
          ) : null}
        </div>
      </div>
      <div className="opacity-80 tabular-nums">
        {formatDateLocal(g.startDate, lang)} –{" "}
        {formatDateLocal(g.endDate, lang)}
      </div>
      {parties.length > 0 && (
        <div className="opacity-80">{parties.join(", ")}</div>
      )}
      <div className="opacity-90 italic">
        {endReasonMap[g.endReason]}
        {g.endReason !== "incumbent" && endReasonText
          ? ` — ${endReasonText}`
          : ""}
      </div>
    </div>
  );
};

// The strip's band is a FIXED height per variant — the pills tile horizontally
// inside it, so neither the cabinet count nor the label lengths change how tall
// it is. Named once here because two renders need the same answer: the strip
// itself, and the empty slot a caller holds open while governments.json is
// still in flight (CabinetStripSlot below).
const stripBandClass = (o: {
  compact: boolean;
  isSmall: boolean;
  mobileScrollable?: boolean;
}): string =>
  cn(
    "flex mb-1 rounded overflow-hidden",
    // The horizontally scrolling phone variant is ALWAYS the tall band — its
    // narrow pills carry rotated labels that need the height — so it is checked
    // before `compact`. No caller passes both flags today; stating the
    // precedence here is what stops that from becoming a silent height change
    // for whoever first does.
    o.isSmall && o.mobileScrollable
      ? "h-24"
      : o.compact
        ? "h-7"
        : o.isSmall
          ? "h-24"
          : "h-14",
  );

/**
 * The strip's slot, empty — for a screen that renders the strip only once
 * `governments` has arrived.
 *
 * Inserting the strip into an already-laid-out page pushes everything below it
 * down. Measured on /indicators/compare (Pixel 5, 150ms RTT, 1.6Mbps, 4x CPU):
 * the strip's section arrived 149px tall and moved the whole body by that much,
 * scoring 0.1267 of the page's 0.1531 CLS — in all five runs, and the only
 * component of it that was not ordering-dependent. Holding the slot open from
 * first paint takes that term to 0.
 *
 * Unlike the chart placeholders in this file there is no pending/settled
 * distinction to make, because there is nothing to collapse to: the slot IS the
 * strip's own height, so a governments.json that never arrives leaves exactly
 * the band that would have been there — not a page of empty boxes.
 */
export const CabinetStripSlot: FC<{
  mobileScrollable?: boolean;
  compact?: boolean;
}> = ({ mobileScrollable = false, compact = false }) => {
  const isSmall = useMediaQueryMatch("sm");
  const band = stripBandClass({ compact, isSmall, mobileScrollable });
  // Mirrors the `isSmall && mobileScrollable` branch below, whose scroll
  // container adds its own pb-1 to the band height.
  // The fill is a child rather than classes on the band itself, so the band
  // keeps exactly the class list the loaded strip gives it — that equality is
  // what CabinetStrip.test.tsx asserts, and it is the thing that stops the two
  // from drifting apart.
  const fill = <Skeleton className="h-full w-full rounded-none" />;
  return isSmall && mobileScrollable ? (
    <div className="overflow-x-auto pb-1" aria-hidden>
      <div className={cn(band, "w-full")}>{fill}</div>
    </div>
  ) : (
    <div className={band} aria-hidden>
      {fill}
    </div>
  );
};

export const CabinetStrip: FC<{
  governments: Government[];
  xDomain: [number, number];
  lang: "en" | "bg";
  // When true on phone-width viewports, render the strip as a horizontally
  // scrolling row with a per-pill min-width floor so every cabinet — including
  // short caretakers — gets a readable label. On chart-aligned pages this
  // breaks strict x-axis alignment with the chart below on mobile, but every
  // GovernmentTimeline chart already paints its own cabinet bands, so the
  // readability win outweighs the lost alignment. Default off to preserve
  // alignment on desktop (the scrolling layout only kicks in at sm-width).
  mobileScrollable?: boolean;
  // When true, drop the chart x-axis padding from the default (non-scrolling)
  // layout so the strip extends to the full container width. Use on screens
  // where the strip is standalone (no GovernmentTimeline chart directly
  // below to align with) — Landing, Compare, Governments. On chart-aligned
  // screens leave this off so the strip's pills line up with the chart's
  // cabinet bands on tablet/desktop.
  fullWidth?: boolean;
  // When passed, pills become toggle-selectable. Click adds, click again
  // removes — pair with a downstream detail panel on the host screen that
  // renders one card per selected id so two or more cabinets can be compared
  // side by side. Selected pills get a thick high-contrast inset border;
  // non-selected dim so the selection reads at a glance.
  selectedIds?: string[] | null;
  onToggle?: (id: string) => void;
  // Optional anchor handler — when set, every pill click also calls onAnchor
  // so the URL-encoded cabinet anchor follows the most-recently-clicked
  // cabinet. Independent of onToggle: a strip can be anchor-only (no
  // multi-select) by passing onAnchor without onToggle.
  onAnchor?: (id: string) => void;
  // Id of the currently anchored cabinet — gets an amber inset border on top
  // of the selected-pill treatment so anchor and selection read as distinct.
  anchoredId?: string | null;
  // Slim variant for use as a context strip under a chart (not the primary
  // interactive timeline): a short band with horizontal-only labels shown on
  // the wider pills, the rest carried by colour + tooltip. Keeps a long,
  // many-cabinet window elegant instead of a tall block of rotated text.
  compact?: boolean;
}> = ({
  governments,
  xDomain,
  lang,
  mobileScrollable = false,
  fullWidth = false,
  selectedIds,
  onToggle,
  onAnchor,
  anchoredId,
  compact = false,
}) => {
  const { colorFor } = useCanonicalParties();
  const insets = useChartInsets();
  const isSmall = useMediaQueryMatch("sm");
  // Rendered width of the aligned strip, for the compact px label threshold.
  // Deliberately NO fallback guess: 0 means "not measured yet" and suppresses
  // every label for one paint, rather than latching a wrong width and printing
  // a row of one-letter stubs.
  const [setStripEl, stripWidth] = useMeasuredWidth();
  const selectable =
    typeof onToggle === "function" || typeof onAnchor === "function";
  const selectedSet = useMemo(() => new Set(selectedIds ?? []), [selectedIds]);
  const anySelected = selectedSet.size > 0 || anchoredId != null;
  // Click rule: always toggle multi-select; set anchor ONLY when the pill is
  // being added to the selection (or when there's no multi-select at all, as
  // on /compare). De-selecting a pill doesn't promote it to anchor — that
  // would feel like a contradiction ("I un-picked it, why is it focused?").
  const handleClick = (id: string) => {
    const wasSelected = selectedSet.has(id);
    onToggle?.(id);
    if (!onAnchor) return;
    if (!onToggle) {
      // Anchor-only mode (e.g. /compare): every click sets anchor.
      onAnchor(id);
      return;
    }
    if (!wasSelected) onAnchor(id);
  };
  // Distinct visual treatments:
  //   - anchored: amber inset ring (the "this drives the page" indicator)
  //   - selected (multi): white/black inset ring (the "appears in the card
  //     stack below" indicator)
  // Both can apply; amber outranks the selected ring so the user can tell
  // which selected cabinet is the active focus.
  const ANCHOR_SHADOW =
    "shadow-[inset_0_0_0_2px_rgba(0,0,0,0.45),inset_0_0_0_4px_#f59e0b] dark:shadow-[inset_0_0_0_2px_rgba(255,255,255,0.45),inset_0_0_0_4px_#f59e0b]";
  const SELECTED_SHADOW =
    "shadow-[inset_0_0_0_2px_#fff,inset_0_0_0_4px_#000] dark:shadow-[inset_0_0_0_2px_#000,inset_0_0_0_4px_#fff]";

  if (isSmall && mobileScrollable) {
    const span = xDomain[1] - xDomain[0];
    const pillWidthsPx = governments.map((g) => {
      const start = Math.max(xDomain[0], toFractionalYear(g.startDate));
      const end = Math.min(
        xDomain[1],
        toFractionalYear(g.endDate ?? new Date().toISOString()),
      );
      const pct = Math.max(0, (end - start) / span);
      return Math.max(
        MOBILE_SCROLL_MIN_PILL_PX,
        Math.round(pct * MOBILE_SCROLL_TARGET_TOTAL_PX),
      );
    });
    return (
      <div className="overflow-x-auto pb-1">
        <div
          className={cn(
            stripBandClass({ compact, isSmall, mobileScrollable }),
            "w-max",
          )}
        >
          {governments.map((g, i) => {
            const surname = cabinetShortLabel(g, governments, lang);
            const widthPx = pillWidthsPx[i];
            const horizontal = widthPx >= MOBILE_SCROLL_HORIZONTAL_PX;
            const isSelected = selectable && selectedSet.has(g.id);
            const isAnchored = selectable && anchoredId === g.id;
            const highlighted = isSelected || isAnchored;
            const dim = selectable && anySelected && !highlighted;
            return (
              <UxTooltip
                key={`pill-${g.id}`}
                content={
                  <PillTooltip g={g} allGovernments={governments} lang={lang} />
                }
              >
                <div
                  role={selectable ? "button" : undefined}
                  tabIndex={selectable ? 0 : undefined}
                  aria-pressed={selectable ? isSelected : undefined}
                  onClick={selectable ? () => handleClick(g.id) : undefined}
                  onKeyDown={
                    selectable
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleClick(g.id);
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    "h-full flex items-center justify-center text-[11px] font-medium overflow-hidden border-r border-background/40 last:border-r-0",
                    selectable
                      ? "cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-foreground/60"
                      : "cursor-help",
                    isAnchored
                      ? ANCHOR_SHADOW
                      : isSelected
                        ? SELECTED_SHADOW
                        : null,
                  )}
                  style={{
                    width: `${widthPx}px`,
                    backgroundColor: colorForGovernmentSolid(g, colorFor),
                    color:
                      g.type === "caretaker"
                        ? "rgba(255,255,255,0.95)"
                        : "#fff",
                    opacity:
                      g.type === "caretaker"
                        ? highlighted
                          ? 1
                          : dim
                            ? 0.3
                            : 0.6
                        : highlighted
                          ? 1
                          : dim
                            ? 0.45
                            : 0.95,
                  }}
                >
                  {horizontal ? (
                    <span className="truncate px-1">{surname}</span>
                  ) : (
                    <span
                      className="px-0.5 leading-none whitespace-nowrap"
                      style={{
                        writingMode: "vertical-rl",
                        transform: "rotate(180deg)",
                      }}
                    >
                      {surname}
                    </span>
                  )}
                </div>
              </UxTooltip>
            );
          })}
        </div>
      </div>
    );
  }

  // Compact context strip: a slim band with horizontal-only labels, shown only
  // on pills wide enough to READ — a pixel floor converted to this strip's own
  // percentage domain, so the same component stays legible under a full-width
  // chart and inside a phone-width card. Otherwise the standard tall/rotated
  // behaviour, whose thresholds are genuinely about tenure share.
  const horizontalThreshold = compact
    ? 0
    : isSmall
      ? PILL_HORIZONTAL_THRESHOLD_MOBILE
      : PILL_HORIZONTAL_THRESHOLD_DESKTOP;
  const labelThreshold = compact
    ? stripWidth > 0
      ? (COMPACT_LABEL_MIN_PX / stripWidth) * 100
      : Infinity
    : isSmall
      ? PILL_LABEL_THRESHOLD_MOBILE
      : PILL_LABEL_THRESHOLD;
  const lastIdx = governments.length - 1;
  return (
    <div
      ref={setStripEl}
      className={stripBandClass({ compact, isSmall })}
      style={{
        paddingLeft: fullWidth ? 0 : insets.paddingLeft,
        paddingRight: fullWidth ? 0 : insets.paddingRight,
      }}
    >
      {governments.map((g, i) => {
        // Clamp tenure to the visible domain so a cabinet extending past either
        // edge (charts that show only a recent window) still tiles edge-to-edge.
        // A no-op when xDomain is the full span (the tooltip keeps real dates).
        const start = Math.max(xDomain[0], toFractionalYear(g.startDate));
        const end = Math.min(
          xDomain[1],
          toFractionalYear(g.endDate ?? new Date().toISOString()),
        );
        const widthPct = Math.max(
          0,
          ((end - start) / (xDomain[1] - xDomain[0])) * 100,
        );
        const surname = cabinetShortLabel(g, governments, lang);
        const horizontal = widthPct >= horizontalThreshold;
        const showLabel = widthPct >= labelThreshold;
        const isSelected = selectable && selectedSet.has(g.id);
        const isAnchored = selectable && anchoredId === g.id;
        const highlighted = isSelected || isAnchored;
        const dim = selectable && anySelected && !highlighted;
        return (
          // The percentage width lives on a box THIS component owns, never on
          // the tooltip's child: on touch the shared Tooltip inserts a wrapper
          // <span> between the two, and a percentage resolved against that span
          // collapses every pill to its own label width — the strip stops
          // tiling and stops lining up with the chart above it, on phones only.
          // `triggerClassName` makes that wrapper fill this box on the touch
          // path; on desktop the pill IS this box's child and fills it directly.
          <div
            key={`pill-${g.id}`}
            className={cn(
              "h-full min-w-0",
              i < lastIdx && "border-r border-background/40",
            )}
            style={{ width: `${widthPct}%` }}
          >
            <UxTooltip
              triggerClassName="block h-full"
              content={
                <PillTooltip g={g} allGovernments={governments} lang={lang} />
              }
            >
              <div
                role={selectable ? "button" : undefined}
                tabIndex={selectable ? 0 : undefined}
                aria-pressed={selectable ? isSelected : undefined}
                onClick={selectable ? () => handleClick(g.id) : undefined}
                onKeyDown={
                  selectable
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleClick(g.id);
                        }
                      }
                    : undefined
                }
                className={cn(
                  "h-full w-full min-w-0 flex items-center justify-center text-[10px] font-medium overflow-hidden",
                  selectable
                    ? "cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-foreground/60"
                    : "cursor-help",
                  isAnchored
                    ? ANCHOR_SHADOW
                    : isSelected
                      ? SELECTED_SHADOW
                      : null,
                )}
                style={{
                  backgroundColor: colorForGovernmentSolid(g, colorFor),
                  color:
                    g.type === "caretaker" ? "rgba(255,255,255,0.95)" : "#fff",
                  opacity:
                    g.type === "caretaker"
                      ? highlighted
                        ? 1
                        : dim
                          ? 0.3
                          : 0.6
                      : highlighted
                        ? 1
                        : dim
                          ? 0.45
                          : 0.95,
                }}
              >
                {showLabel && horizontal && (
                  <span className="truncate px-1">{surname}</span>
                )}
                {showLabel && !horizontal && (
                  <span
                    className="px-0.5 leading-none whitespace-nowrap"
                    style={{
                      writingMode: "vertical-rl",
                      transform: "rotate(180deg)",
                    }}
                  >
                    {surname}
                  </span>
                )}
              </div>
            </UxTooltip>
          </div>
        );
      })}
    </div>
  );
};

// Either a flat list of indicator keys (one ungrouped row of pills above the
// chart) or labelled groups (one row per group with a small leading label).
// Vertical reference line + label, used to flag a one-off event on the
// chart (e.g. the 2008 EU funds suspension). Drawn on top of the cabinet
// bands and election ticks. Keep markers sparse — they compete visually
// with the election lines.
export type EventMarker = {
  /** Fractional year position (e.g. 2008.55 ≈ late July). */
  x: number;
  /** Short label shown next to the line. */
  label: string;
  /** Line/label colour. Defaults to a muted amber. */
  color?: string;
  /** Where the label sits relative to the line. Defaults to "top" (centered
      above the line). Use "bottom" to stagger labels when markers cluster. */
  labelPosition?:
    | "top"
    | "bottom"
    | "insideTopRight"
    | "insideBottomRight"
    | "insideTopLeft"
    | "insideBottomLeft";
  /** Extra pixels to push the label away from the chart edge along the
      labelPosition axis. Combine with `labelPosition` to give clustered
      markers four distinct visual rows (e.g. two on "top" with offsets 5 and
      22, two on "bottom" with offsets 5 and 22). */
  labelOffset?: number;
};

export type HorizontalReferenceLine = {
  /** Y-axis value to draw the line at. */
  y: number;
  /** Short label rendered next to the line. */
  label?: string;
  /** Line/label colour. Defaults to a muted amber. */
  color?: string;
  /** Recharts dash pattern; defaults to "4 4". */
  strokeDasharray?: string;
};

const flattenSpec = (spec: IndicatorSpec): MacroIndicatorKey[] =>
  Array.isArray(spec) && spec.length > 0 && typeof spec[0] === "string"
    ? (spec as MacroIndicatorKey[])
    : (spec as IndicatorGroup[]).flatMap((g) => g.keys);

const isGrouped = (spec: IndicatorSpec): spec is IndicatorGroup[] =>
  Array.isArray(spec) && spec.length > 0 && typeof spec[0] !== "string";

export const GovernmentTimeline: FC<{
  governments: Government[];
  macro: MacroPayload | undefined;
  /**
   * Which indicator series this chart can show. Pass a flat array for one
   * row of pills, or a list of `{labelKey, keys}` groups for category rows.
   */
  indicatorKeys: IndicatorSpec;
  /**
   * Optional secondary series rendered as faint dots-only (no connecting line,
   * no toggle pill, no tooltip row) — a low-emphasis "reference" layer beneath
   * the main lines. Used e.g. to show the coarser quarterly points beneath a
   * monthly main line. Their values are still plotted at their own cadence.
   */
  referenceKeys?: MacroIndicatorKey[];
  /** Subset of indicator keys enabled by default. Defaults to all. */
  defaultEnabled?: MacroIndicatorKey[];
  /** Y-axis tick formatter. */
  yAxisFormatter?: (v: number) => string;
  /** Optional fixed Y-axis domain (pass to override Recharts' auto-scale). */
  yDomain?: [number, number] | [number | "auto", number | "auto"];
  /** Tooltip value formatter — falls back to yAxisFormatter when omitted. */
  unitFormatter?: (key: MacroIndicatorKey, value: number) => string;
  /** Chart height (px). Default 360. */
  height?: number;
  /**
   * True while the macro query is still in flight. Drives the loading
   * placeholder's height reservation — see the `!macro` branch. Defaults to
   * false so a caller that does not know collapses (the pre-2026-08-11
   * behaviour) rather than reserving space for ever on a failed fetch.
   */
  macroPending?: boolean;
  /** Show a horizontal y=0 reference line. Useful for signed indicators. */
  showZeroLine?: boolean;
  /** Hide the per-series toggle pills above the chart. Used by the dashboard
      tile where a glanceable view matters more than per-series interaction. */
  hideToggles?: boolean;
  /** Optional one-off event markers (vertical line + label) layered on top
      of the cabinet bands and election ticks. Use sparingly. */
  eventMarkers?: EventMarker[];
  /** Optional horizontal reference lines (constants on the y-axis), e.g. a
      legal floor or policy threshold the series should stay above/below. */
  horizontalReferences?: HorizontalReferenceLine[];
  /** Per-indicator peer data. When present, the chart draws an EU27 dashed
      reference line for each enabled BG indicator that has peer data, and
      (when `peerCompareEnabled` is true) RO/GR/HU/HR ghost lines as well. */
  peerOverlay?: PeerOverlay;
  /** Master "Compare" toggle from the IndicatorsScreen — when true, RO/GR/HU/HR
      peer lines render alongside the EU27 dashed reference. When false, only
      EU27 shows. Has no effect if `peerOverlay` is unset. */
  peerCompareEnabled?: boolean;
  /** Controlled toggle state. Pass alongside `onEnabledChange` to lift the
      per-indicator on/off state out of the chart (used by IndicatorsScreen
      so the peer-snapshot table only renders the rows the chart shows).
      When omitted, the chart manages its own state. */
  enabled?: IndicatorToggle;
  /** Companion setter for the controlled `enabled` prop. */
  onEnabledChange?: (next: IndicatorToggle) => void;
  /** Optional handler called when the user clicks a cabinet band in the
   *  chart. Use to anchor the URL ?cabinet= param so band-click matches
   *  pill-click semantics. */
  onCabinetClick?: (id: string) => void;
  /** Id of the cabinet whose band should render highlighted (brighter) when
   *  no hover is active. Used by /governments and /indicators to keep the
   *  anchored cabinet visually distinct even when the chart isn't being
   *  interacted with. */
  highlightedCabinetId?: string | null;
  /** Optional override for the x-axis numeric domain. Default = full span
   *  derived from the governments array. Use to zoom the chart to a single
   *  cabinet's tenure (with padding) on the cabinet-detail page. */
  xDomainOverride?: [number, number];
  /** Optional list of contextual events (protests, crises, pandemic) to
   *  render as a strip directly below the chart. See ChartEventsStrip for
   *  the visual treatment. Pass nothing on screens that don't want the
   *  extra row of historical context (e.g. embedded thumbnails). */
  chartEvents?: ChartEvent[];
}> = ({
  governments,
  macro,
  indicatorKeys,
  referenceKeys,
  defaultEnabled,
  yAxisFormatter = (v) => `${v}`,
  yDomain,
  unitFormatter,
  height = 360,
  macroPending = false,
  showZeroLine,
  hideToggles,
  eventMarkers,
  horizontalReferences,
  peerOverlay,
  peerCompareEnabled,
  enabled: controlledEnabled,
  onEnabledChange,
  onCabinetClick,
  highlightedCabinetId,
  xDomainOverride,
  chartEvents,
}) => {
  const { t, i18n } = useTranslation();
  const lang: "en" | "bg" = i18n.language === "bg" ? "bg" : "en";
  const { colorFor } = useCanonicalParties();
  const insets = useChartInsets();
  // Cabinet-band hover. Hovering a band brightens it and dims the others —
  // a low-cost "drill into this term" affordance that doesn't need a new
  // tooltip. Click commits the focus by calling onCabinetClick (typically
  // the URL anchor setter). highlightedCabinetId is a persistent fallback
  // so the anchored band stays brighter even when no hover is active.
  const [hoveredBandId, setHoveredBandId] = useState<string | null>(null);

  const flatKeys = useMemo(() => flattenSpec(indicatorKeys), [indicatorKeys]);

  const initial = useMemo<Toggle>(() => {
    const on = new Set<MacroIndicatorKey>(defaultEnabled ?? flatKeys);
    const out: Toggle = {};
    for (const k of flatKeys) out[k] = on.has(k);
    return out;
  }, [flatKeys, defaultEnabled]);

  // Dual-mode toggle state. If the parent passes both `enabled` and
  // `onEnabledChange` we run controlled; otherwise we own the state. Mixing
  // the two by passing only one would silently drop changes, so we require
  // both at the type level via the union check below.
  const [internalEnabled, setInternalEnabled] = useState<Toggle>(initial);
  const isControlled =
    controlledEnabled !== undefined && onEnabledChange !== undefined;
  const enabled: Toggle = isControlled ? controlledEnabled : internalEnabled;
  const setEnabled = isControlled
    ? (updater: Toggle | ((prev: Toggle) => Toggle)) => {
        const next =
          typeof updater === "function" ? updater(controlledEnabled) : updater;
        onEnabledChange(next);
      }
    : setInternalEnabled;

  const chartData = useMemo(
    () =>
      buildChartData(
        macro,
        [...flatKeys, ...(referenceKeys ?? [])],
        peerOverlay,
      ),
    [macro, flatKeys, referenceKeys, peerOverlay],
  );

  const xDomain = useMemo<[number, number]>(
    () => xDomainOverride ?? xDomainFor(governments),
    [governments, xDomainOverride],
  );

  const toggle = (key: MacroIndicatorKey) =>
    setEnabled((s) => ({ ...s, [key]: !s[key] }));

  const tooltipFormatter =
    unitFormatter ?? ((_k: MacroIndicatorKey, v: number) => yAxisFormatter(v));

  // While the macro query is in flight, reserve the plot's height instead of
  // collapsing to a line of text.
  //
  // `macro` is undefined for the whole window between governments.json landing
  // (which is what lets a page body render) and macro.json landing, so this
  // branch is the FIRST thing every chart here renders — not a rare error
  // state. Collapsing it to ~40px and then expanding to `height` when the data
  // arrives moved everything below each chart down the page: measured on
  // /indicators/economy (Pixel 5, 150ms RTT, 1.6Mbps, 4x CPU), its seven charts
  // growing at once took the body from 2280px to 5268px and was that page's
  // entire layout shift — CLS 0.1536 in a single event. Reserving took it to 0.
  //
  // `macroPending` is what keeps this from becoming a worse bug than the one it
  // fixes. `!macro` does NOT mean "loading": useMacro's fetcher returns
  // undefined on a non-ok response, which react-query records as SUCCESS, so a
  // failed macro.json leaves `macro` undefined permanently. Reserving on `!macro`
  // alone would hold ~2,160px of empty boxes on this page for ever. Only the
  // unsettled query reserves; a settled-but-empty result collapses as before.
  //
  // `height` is the same value the loaded chart uses below, so the reservation
  // cannot drift from what replaces it. It is not the WHOLE of the loaded
  // block — the indicator toggles sit above the plot and ChartEventsStrip can
  // sit below it, and neither is renderable without `macro` — so a chart with
  // either still moves by that much. Reserving the dominant, knowable term is
  // what is available without inventing placeholders for controls whose labels
  // are not loaded yet.
  if (!macro || chartData.length === 0) {
    return (
      <div
        className={
          macroPending
            ? "w-full flex items-center justify-center text-sm text-muted-foreground"
            : "text-sm text-muted-foreground"
        }
        style={macroPending ? { height } : undefined}
      >
        {t("gov_macro_unavailable")}
      </div>
    );
  }

  return (
    <div className="w-full">
      {!hideToggles &&
        (isGrouped(indicatorKeys) ? (
          <div className="mb-3 flex flex-col gap-1.5">
            {indicatorKeys.map((group) => (
              <div
                key={group.labelKey}
                className="flex flex-wrap items-center gap-2 text-xs"
              >
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground min-w-[64px]">
                  {t(group.labelKey)}
                </span>
                {group.keys.map((k) => {
                  const meta = macro.indicators[k];
                  if (!meta) return null;
                  return (
                    <button
                      key={k}
                      onClick={() => toggle(k)}
                      className={`px-3 py-1 rounded-full border transition-colors ${
                        enabled[k]
                          ? "border-transparent text-white"
                          : "bg-background hover:bg-accent/10"
                      }`}
                      style={
                        enabled[k]
                          ? { backgroundColor: SERIES_COLORS[k] }
                          : {
                              borderColor: SERIES_COLORS[k],
                              color: SERIES_COLORS[k],
                            }
                      }
                    >
                      {lang === "bg" ? meta.titleBg : meta.titleEn}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 mb-3 text-xs">
            {flatKeys.map((k) => {
              const meta = macro.indicators[k];
              if (!meta) return null;
              return (
                <button
                  key={k}
                  onClick={() => toggle(k)}
                  className={`px-3 py-1 rounded-full border transition-colors ${
                    enabled[k]
                      ? "border-transparent text-white"
                      : "bg-background hover:bg-accent/10"
                  }`}
                  style={
                    enabled[k]
                      ? { backgroundColor: SERIES_COLORS[k] }
                      : {
                          borderColor: SERIES_COLORS[k],
                          color: SERIES_COLORS[k],
                        }
                  }
                >
                  {lang === "bg" ? meta.titleBg : meta.titleEn}
                </button>
              );
            })}
          </div>
        ))}

      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{
              top: 8,
              right: insets.marginRight,
              left: insets.marginLeft,
              // Tight bottom margin — x-axis label height (~14px at fontSize
              // 11) + a 4px breathing strip. The rotated event-marker labels
              // render inside the chart's plot area, not in this margin, so
              // we don't need to leave room for them here. ChartEventsStrip
              // then sits flush against the year labels (via negative top
              // margin on the strip) for a compact composition.
              bottom: 18,
            }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              opacity={0.2}
            />
            <XAxis
              dataKey="x"
              type="number"
              domain={xDomain}
              tick={{ fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              ticks={Array.from(
                { length: Math.ceil(xDomain[1]) - Math.floor(xDomain[0]) + 1 },
                (_, i) => Math.floor(xDomain[0]) + i,
              )}
            />
            <YAxis
              tick={{ fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={insets.yAxisWidth}
              domain={yDomain}
              tickFormatter={yAxisFormatter}
            />
            <Tooltip
              content={
                <TooltipContent
                  governments={governments}
                  lang={lang}
                  indicatorTitles={macro.indicators}
                  enabled={enabled}
                  caretakerLabel={t("gov_type_caretaker")}
                  regularLabel={t("gov_type_regular")}
                  unitFormatter={tooltipFormatter}
                  macro={macro}
                  cabinetAvgLabel={t("gov_chart_tenure_avg_label")}
                />
              }
            />

            {governments.map((g) => {
              const x1 = toFractionalYear(g.startDate);
              const x2 = toFractionalYear(
                g.endDate ?? new Date().toISOString(),
              );
              // When the Compare toggle is on, dial the cabinet-band alpha
              // down so the four peer-country ghost lines stay legible
              // against the patchwork background. Hover/anchor amplifies
              // the alpha for the focused band; the others dim further so
              // the contrast reads at a glance.
              const baseAlpha = peerCompareEnabled ? 0.07 : 0.18;
              const isFocused =
                hoveredBandId === g.id ||
                (hoveredBandId == null && highlightedCabinetId === g.id);
              const anyFocused =
                hoveredBandId != null || highlightedCabinetId != null;
              const bandAlpha = isFocused
                ? Math.min(0.4, baseAlpha * 2.4)
                : anyFocused
                  ? baseAlpha * 0.35
                  : baseAlpha;
              const clickable = typeof onCabinetClick === "function";
              return (
                <ReferenceArea
                  key={`band-${g.id}`}
                  x1={x1}
                  x2={x2}
                  fill={colorForGovernment(g, colorFor, bandAlpha)}
                  fillOpacity={1}
                  stroke="none"
                  ifOverflow="visible"
                  onMouseEnter={() => setHoveredBandId(g.id)}
                  onMouseLeave={() => setHoveredBandId(null)}
                  onClick={clickable ? () => onCabinetClick?.(g.id) : undefined}
                  style={clickable ? { cursor: "pointer" } : undefined}
                />
              );
            })}

            {ELECTION_DATES.map((key) => {
              const x = toFractionalYear(isoFromElectionKey(key));
              return (
                <ReferenceLine
                  key={`elec-${key}`}
                  x={x}
                  stroke="#64748b"
                  strokeDasharray="3 3"
                  strokeOpacity={0.5}
                />
              );
            })}

            {eventMarkers?.map((m, i) => {
              const color = m.color ?? "#b45309";
              // The line keeps the amber accent so it reads as a "marker".
              // The label uses foreground + a background-colored stroke halo
              // so it stays readable against any cabinet-band colour
              // (Stanishev red, caretaker purple, Borisov grey) and in both
              // light and dark modes. Plain amber fill blended into the red
              // and purple bands and was effectively invisible there.
              const offset = m.labelOffset ?? 6;
              return (
                <ReferenceLine
                  key={`evt-${i}`}
                  x={m.x}
                  stroke={color}
                  strokeWidth={1.5}
                  strokeOpacity={0.8}
                  label={(p: {
                    viewBox: { x: number; y: number; height: number };
                  }) => {
                    const cx = p.viewBox.x + 4;
                    const cy = p.viewBox.y + p.viewBox.height - offset;
                    return (
                      <text
                        x={cx}
                        y={cy}
                        transform={`rotate(-90, ${cx}, ${cy})`}
                        textAnchor="start"
                        className="fill-foreground"
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          paintOrder: "stroke",
                          stroke: "hsl(var(--background))",
                          strokeWidth: 3,
                          strokeLinejoin: "round",
                        }}
                      >
                        {m.label}
                      </text>
                    );
                  }}
                />
              );
            })}

            {showZeroLine && (
              <ReferenceLine y={0} stroke="#64748b" strokeOpacity={0.3} />
            )}

            {horizontalReferences?.map((r, i) => {
              const color = r.color ?? "#b45309";
              return (
                <ReferenceLine
                  key={`href-${i}`}
                  y={r.y}
                  stroke={color}
                  strokeDasharray={r.strokeDasharray ?? "4 4"}
                  strokeOpacity={0.85}
                  ifOverflow="extendDomain"
                  label={
                    r.label
                      ? {
                          value: r.label,
                          position: "insideTopRight",
                          fill: color,
                          fontSize: 11,
                          fontWeight: 600,
                        }
                      : undefined
                  }
                />
              );
            })}

            {/* Peer lines render BEFORE the BG lines so BG paints on top.
                Entire peer overlay (EU27 dashed reference + the four peer
                countries) is gated behind `peerCompareEnabled` — when off,
                the chart shows pure BG so a first-time reader is not
                distracted by ghost lines they did not ask for. */}
            {peerCompareEnabled
              ? flatKeys.flatMap((k) => {
                  if (!enabled[k]) return [];
                  const overlay = peerOverlay?.[k];
                  if (!overlay) return [];
                  const out: ReactElement[] = [];
                  // EU27 dashed reference.
                  if ((overlay.series.EU27_2020?.length ?? 0) > 0) {
                    const s = PEER_STROKES.EU27_2020;
                    out.push(
                      <Line
                        key={`peer-${k}-EU27_2020`}
                        type="monotone"
                        dataKey={peerDataKey(k, "EU27_2020")}
                        stroke={s.stroke}
                        strokeWidth={s.width}
                        strokeDasharray={s.dash}
                        strokeOpacity={0.85}
                        dot={false}
                        activeDot={false}
                        isAnimationActive={false}
                        connectNulls
                      />,
                    );
                  }
                  // Four peer countries.
                  for (const geo of PEER_COUNTRIES_BEYOND_EU) {
                    if ((overlay.series[geo]?.length ?? 0) === 0) continue;
                    const s = PEER_STROKES[geo];
                    out.push(
                      <Line
                        key={`peer-${k}-${geo}`}
                        type="monotone"
                        dataKey={peerDataKey(k, geo)}
                        stroke={s.stroke}
                        strokeWidth={s.width}
                        strokeDasharray={s.dash}
                        strokeOpacity={0.65}
                        dot={false}
                        activeDot={false}
                        isAnimationActive={false}
                        connectNulls
                      />,
                    );
                  }
                  return out;
                })
              : null}

            {/* Reference layer — faint dots-only, painted BEFORE the main
                lines so the main series sit on top. */}
            {(referenceKeys ?? []).map((k) => (
              <Line
                key={`ref-${k}`}
                type="monotone"
                dataKey={k}
                stroke="none"
                dot={{
                  r: 1.6,
                  fill: SERIES_COLORS[k],
                  fillOpacity: 0.35,
                  stroke: "none",
                }}
                activeDot={false}
                isAnimationActive={false}
                connectNulls={false}
              />
            ))}

            {flatKeys.map((k) => {
              if (!enabled[k]) return null;
              // Denser cadences (quarterly ~4x, monthly ~12x the points across
              // the same span) shrink or drop the dot to keep the line readable.
              const cadence = macro.indicators[k]?.cadence;
              const dense = cadence === "quarterly" || cadence === "monthly";
              return (
                <Line
                  key={k}
                  type="monotone"
                  dataKey={k}
                  stroke={SERIES_COLORS[k]}
                  strokeWidth={2.5}
                  dot={cadence === "monthly" ? false : { r: dense ? 1.5 : 3 }}
                  activeDot={{ r: dense ? 3 : 5 }}
                  isAnimationActive={false}
                  connectNulls
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {chartEvents && chartEvents.length > 0 ? (
        // Negative top margin pulls the strip up into the chart's bottom
        // margin so the event lanes sit immediately below the year axis
        // labels — earlier mt-1 left a visible ~30px gap that read as
        // "the strip is unrelated to the chart above".
        <ChartEventsStrip
          events={chartEvents}
          xDomain={xDomain}
          className="-mt-2"
        />
      ) : null}
    </div>
  );
};

// Re-export so screens can pull the type from the chart module without
// reaching into the events file directly.
export type { ChartEvent };
