// DB-backed company page (/company/:eik). Works for ANY registered company —
// including the ~1M TR companies with no procurement (hence no JSON shard). Fed
// live from Postgres via /api/db/company: TR identity + capital, officers with
// ownership %, political connections, and a link out to the full procurement
// dashboard when the company has contracts. Served by /api/db — the Vite plugin
// in dev, the `db` Cloud Function (hosting rewrite) in prod.
// See docs/plans/postgres-migration-v1.md.

import { FC, Suspense, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  Building2,
  Landmark,
  Users,
  ArrowRight,
  Coins,
  FileText,
  Ban,
  Target,
  Sprout,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/ux/Card";
import { type AgriRecipientFile } from "@/data/agri/types";
import { AGRI_PAYER_EIK } from "@/data/agri/constants";
import { formatEur, formatEurCompact, toEur } from "@/lib/currency";
import { useTranslation } from "react-i18next";
import { StatCard } from "../dashboard/StatCard";
import {
  ConsortiumParticipationTile,
  type ConsortiumContract,
} from "../components/procurement/ConsortiumParticipationTile";
import { CompanyTopContractsTile } from "../components/procurement/CompanyTopContractsTile";
import { CompanyTopAwardersTile } from "../components/procurement/CompanyTopAwardersTile";
import { CompanyByYearChart } from "../components/procurement/CompanyByYearChart";
import { CompanyBuyerConcentrationTile } from "../components/procurement/CompanyBuyerConcentrationTile";
import {
  CompanyBuyerCaptureTile,
  type BuyerRelationships,
} from "../components/procurement/CompanyBuyerCaptureTile";
import { type SectorRank } from "../components/procurement/CompanySectorRankTile";
import { CompanySectorsTile } from "../components/procurement/CompanySectorsTile";
import {
  CompanyRelatedTile,
  type RelatedCompany,
} from "../components/procurement/CompanyRelatedTile";
import {
  CompanyGeographyTile,
  type CompanyGeography,
} from "../components/procurement/CompanyGeographyTile";
import { AwarderTopContractorsTile } from "../components/procurement/AwarderTopContractorsTile";
import { AwarderTendersTile } from "../components/procurement/AwarderTendersTile";
import { AwarderAppealsTile } from "../components/procurement/AwarderAppealsTile";
import { ProcurementBreakdownTile } from "../components/procurement/ProcurementBreakdownTile";
import { CompanyPortfolioTreemap } from "../components/procurement/CompanyPortfolioTreemap";
import { EntityFlowTile } from "../components/procurement/EntityFlowTile";
import { type EntityFlowMpEdge } from "@/data/procurement/entityFlow";
import { getSectorPack } from "../components/procurement/sectorPacks";
import { canonicalAwarderName } from "@/lib/awarderNameOverrides";
import { sigmaAuthorityUrl, sigmaCompanyUrl } from "@/lib/sigma";
import { AwarderBreadcrumb } from "../components/procurement/AwarderBreadcrumb";
import { SectorBreadcrumb } from "../components/procurement/SectorBreadcrumb";
import { GovernanceBreadcrumb } from "../components/GovernanceBreadcrumb";
import {
  sectorDashboardForLeadEik,
  sectorDashboardForMemberEik,
} from "../sector/sectorDashboards";
import { sectorCrossLinkCopy } from "../sector/sectorCrossLinkCopy";
import { ProcurementBenchmarksTile } from "../components/procurement/ProcurementBenchmarksTile";
import { type ProcurementBenchmarksFile } from "@/data/procurement/useProcurementBenchmarks";
import { CompanyRiskChips } from "../components/procurement/CompanyRiskChips";
import {
  PlaceSeatLine,
  type SeatPlace,
} from "@/screens/components/place/PlaceSeatLine";
import {
  CompanyRetailChainTile,
  type RetailChainInfo,
} from "../components/procurement/CompanyRetailChainTile";
import {
  CompanyDeclaredStakesTile,
  type DeclaredStakesPayload,
} from "../components/procurement/CompanyDeclaredStakesTile";
import {
  CompanyCleanDeliveryTile,
  type CleanDeliveryInfo,
} from "../components/procurement/CompanyCleanDeliveryTile";
import { cleanContractNumbersOf } from "./cleanContractNumbers";
import {
  EntityRiskGradeCard,
  type EntityRiskGrade,
} from "../components/procurement/EntityRiskGradeCard";
import {
  CompanyFundsTile,
  type FundProjectRow,
} from "../components/procurement/CompanyFundsTile";
import { CompanyInterregTile } from "../components/procurement/CompanyInterregTile";
import { CompanyFilingsTile } from "../components/procurement/CompanyFilingsTile";
import { CompanyConnectionCheck } from "../components/procurement/CompanyConnectionCheck";
import { CompanyPoliticalLinks } from "../components/CompanyPoliticalLinks";
import {
  OfficeLinksBlock,
  type OfficeLinksPayload,
} from "../components/procurement/OfficeLinksBlock";
import {
  useCompanyPolitical,
  companyPoliticalVerdict,
} from "@/data/procurement/useCompanyPolitical";
import { CompanyMagistratesTile } from "../components/procurement/CompanyMagistratesTile";
import { NzokHospitalReimbursementTile } from "../components/procurement/nzok/NzokHospitalReimbursementTile";
import { NzokActivityByEikTile } from "../components/procurement/nzok/NzokActivityByEikTile";
import { NzokReportCardTile } from "../components/procurement/nzok/NzokReportCardTile";
import { NzokDrugOverpayByEikTile } from "../components/procurement/nzok/NzokDrugOverpayByEikTile";
import { NzokFinancialHealthStrip } from "@/screens/components/procurement/nzok/NzokFinancialHealthStrip";
import { NgoSignalPills } from "@/screens/components/procurement/NgoSignalPills";
import { type NgoSignal } from "@/screens/components/procurement/ngoSignalMeta";

interface NgoBoardLink {
  person: string;
  ref: string;
  kind: string;
  role: string | null;
  position: string | null;
  confidence: string;
}
import { SchoolIdentityTile } from "../components/procurement/mon/SchoolIdentityTile";
import { SchoolTextbookSuppliersTile } from "../components/procurement/mon/SchoolTextbookSuppliersTile";
import {
  CabinetTimelineTile,
  type CabinetRow,
} from "../components/procurement/CabinetTimelineTile";
import type {
  ProcurementContractorRollup,
  ProcurementAwarderRollup,
  ProcurementBreakdown,
} from "@/data/dataTypes";
import { procedureBucket, type ProcedureBucket } from "@/lib/cpvSectors";
import { trRoleLabel } from "@/lib/trRole";
import { legalFormLabel } from "@/lib/legalForm";
import { decodeEntities } from "@/lib/decodeEntities";
import { ScopeControl } from "../components/ScopeControl";
import { AllTimeScopeNote } from "../components/procurement/AllTimeScopeNote";
import { scopeYear, useScope, useScopedHref } from "@/data/scope/useScope";
import { scopeRange } from "@/data/scope/scopeRange";
import { useElectionContext } from "@/data/ElectionContext";
import { useHashScroll } from "@/ux/useHashScroll";
import { formatOwnerShare, formatOwnerAmount } from "@/lib/ownerShare";
import { ChartGhost } from "@/ux/motion/ChartGhost";

interface Company {
  uic: string;
  name: string | null;
  legal_form: string | null;
  seat: string | null;
  subject_of_activity: string | null;
  status: string | null;
  funds_amount: string | number | null;
  funds_currency: string | null;
  entity_class: string | null;
  ngo_type: string | null;
}
// ЮЛНЦ metadata sidecar (цели/полза) — null for commercial entities.
interface NgoDetails {
  public_benefit: boolean | null;
  private_benefit: boolean | null;
  objectives: string | null;
  means: string | null;
}
const NGO_CLASSES = new Set(["ngo_assoc", "ngo_found", "chitalishte"]);
// Awarder K-Index — share of a buyer's contract value to politically linked
// suppliers (from awarder_kindex()).
interface KindexSupplier {
  eik: string;
  name: string | null;
  eur: number;
  n: number;
  politicians: { politician: string; ref: string; kind: string }[] | null;
}
interface AwarderKindex {
  totalEur: number;
  supplierCount: number;
  linkedEur: number;
  linkedSupplierCount: number;
  sharePct: number;
  suppliers: KindexSupplier[];
}
// External funding received by an NGO (EU direct / state subsidy / foreign grant).
interface NgoFunding {
  totalEur: number;
  bySource: { source: string; funder: string | null; eur: number; n: number }[];
  rows: {
    source: string;
    funder: string | null;
    year: number | null;
    programme: string | null;
    eur: number;
  }[];
}
const FUNDING_SOURCE_LABEL: Record<string, { bg: string; en: string }> = {
  eu_fts: { bg: "ЕС (пряко управление)", en: "EU (direct)" },
  budget_subsidy: { bg: "Държавна субсидия", en: "State subsidy" },
  abf: { bg: "Фондация Америка за България", en: "America for Bulgaria Fdn" },
  ned: { bg: "NED", en: "NED" },
};
interface Summary {
  /** EVERY tag — this is what gates whether the procurement body renders at all, so an
   *  amendment-only entity must still count. NOT the basis of any money figure here. */
  contracts: number;
  /** `tag = 'contract'`, the basis `contracts_eur` uses. Optional: it arrived with the
   *  all-time note, so a deployed `db` function older than this bundle omits it and the
   *  note renders money only rather than „0 договора". */
  contract_rows?: number;
  contracts_eur: number;
}
interface Officer {
  name: string;
  role: string | null;
  share: string | number | null;
  share_eur: string | number | null;
  share_amount: string | number | null;
  share_currency: string | null;
  added_at: string | null;
  erased_at: string | null;
  active: boolean;
}
interface Debarred {
  name: string;
  debarred_until: string | null;
  details_url: string | null;
  published_at: string | null;
}
interface Funds {
  name: string | null;
  org_type: string | null;
  contract_count: number | null;
  contracted_eur: number | null;
  paid_eur: number | null;
}
// Synthesised identity for an EIK that isn't in the commercial register but
// appears as an awarder / fund beneficiary (state agencies, ministries).
interface Institution {
  name: string | null;
  region: string | null;
  locality: string | null;
  orgType: string | null;
  isAwarder: boolean;
  isBeneficiary: boolean;
  isContractor: boolean;
  buyContractCount: number;
  buyTotalEur: number;
  buyContractorCount: number;
}

// The buy-side rollup from awarder_procurement() — the ProcurementAwarderRollup
// fields (minus eik/name/generatedAt/seat, filled client-side).
type DbAwarderRollup = Pick<
  ProcurementAwarderRollup,
  | "totalEur"
  | "totalOther"
  | "contractCount"
  | "awardCount"
  | "byContractor"
  | "byYear"
  | "topContracts"
> & {
  contractorCount: number;
  amendmentCount: number;
  // awarder_procurement() emits the same breakdown block as company_procurement
  // (CPV divisions + procedure mix + EU share + bid-count competition) — feeds
  // the buy-side "Какво купува" tile and the EU-threshold benchmarks tile.
  breakdown?: {
    totalEur: number;
    cpvKnownEur: number;
    procKnownEur: number;
    euEur: number;
    euKnownEur: number;
    bidKnownN?: number;
    singleBidN?: number;
    noCallN?: number;
    methodKnownN?: number;
    cpvRaw: { d: string; eur: number; n: number }[];
    procRaw: { method: string; eur: number; n: number }[];
  };
};

// The procurement rollup from company_procurement() — the ProcurementContractorRollup
// fields (minus eik/name/generatedAt, filled client-side) + the raw breakdown
// aggregation the CPV/procedure tile buckets client-side.
type DbRollup = Pick<
  ProcurementContractorRollup,
  | "totalEur"
  | "totalOther"
  | "contractCount"
  | "awardCount"
  | "byAwarder"
  | "byYear"
  | "topContracts"
> & {
  awarderCount: number;
  amendmentCount: number;
  // Consortium / framework participation (stored model, migration 087). `totalEur`
  // is now SOLO work only (a member firm's joint rows are €0). `consortiumEur` is
  // the FULL value of the joint contracts this firm took part in as an обединение
  // member — NOT a slice of totalEur, and not an estimate of its share (which isn't
  // public). `frameworkEur` is the part of totalEur won via рамкови споразумения
  // (shared ceiling). `consortiumMembers` lists this entity's members when the page
  // itself IS a consortium (carrier) entity.
  consortiumEur?: number;
  consortiumCount?: number;
  // The joint contracts themselves, and the amendments on their CARRIER rows (087 puts the
  // annex trail there, so a member row carries none). `consortiumAnnexCount` is „these
  // contracts were amended N times", NOT „this firm filed N amendments" — that is
  // `amendmentCount`. Rendered by ConsortiumParticipationTile; never summed into anything.
  consortiumContracts?: ConsortiumContract[];
  consortiumAnnexCount?: number;
  frameworkEur?: number;
  frameworkCount?: number;
  consortiumMembers?: Array<{ eik: string; name: string }>;
  breakdown: {
    totalEur: number;
    cpvKnownEur: number;
    procKnownEur: number;
    euEur: number;
    euKnownEur: number;
    bidKnownN?: number;
    singleBidN?: number;
    noCallN?: number;
    methodKnownN?: number;
    cpvRaw: { d: string; eur: number; n: number }[];
    procRaw: { method: string; eur: number; n: number }[];
  };
};

// Kicker label by entity_class (BG / EN). NGO classes get an "Организация с
// нестопанска цел" framing; foreign branches and state enterprises their own.
const ENTITY_CLASS_KICKER: Record<string, { bg: string; en: string }> = {
  ngo_assoc: { bg: "Сдружение (ЮЛНЦ)", en: "Association (NPO)" },
  ngo_found: { bg: "Фондация (ЮЛНЦ)", en: "Foundation (NPO)" },
  chitalishte: { bg: "Народно читалище", en: "Community centre (chitalishte)" },
  coop: { bg: "Кооперация", en: "Cooperative" },
  foreign_branch: {
    bg: "Клон на чуждестранно лице",
    en: "Foreign entity branch",
  },
  state_enterprise: { bg: "Държавно предприятие", en: "State enterprise" },
};

// Bucket a raw awarder/company breakdown (CPV divisions + per-method sums, as
// emitted by *_procurement()) into the ProcurementBreakdown the breakdown tile
// expects. Shared by the contractor ("В кои сектори печели") and awarder
// ("Какво купува") sides so both use identical procedure bucketing.
const toBreakdown = (
  eik: string,
  bd: {
    totalEur: number;
    cpvKnownEur: number;
    procKnownEur: number;
    euEur: number;
    euKnownEur: number;
    cpvRaw: { d: string; eur: number; n: number }[];
    procRaw: { method: string; eur: number; n: number }[];
  },
): ProcurementBreakdown => {
  const byBucket = new Map<ProcedureBucket, { eur: number; n: number }>();
  for (const p of bd.procRaw) {
    const b = procedureBucket(p.method);
    const cur = byBucket.get(b) ?? { eur: 0, n: 0 };
    cur.eur += p.eur;
    cur.n += p.n;
    byBucket.set(b, cur);
  }
  return {
    eik,
    totalEur: bd.totalEur,
    cpvKnownEur: bd.cpvKnownEur,
    procKnownEur: bd.procKnownEur,
    euEur: bd.euEur,
    euKnownEur: bd.euKnownEur,
    cpv: bd.cpvRaw,
    proc: [...byBucket].map(([b, v]) => ({ b, eur: v.eur, n: v.n })),
  };
};

// EU-threshold benchmark inputs for one entity, taken straight from the four
// competition counts *_procurement() computes the SAME way as the national
// procurement_benchmarks (037) — competitive-only single-bid denominator, the
// direct-method no-call list. So an entity's number is genuinely its slice of
// the national figure, and the ≤10%/>20% thresholds apply unchanged.
const entityBenchmarks = (
  contractCount: number,
  bd: {
    bidKnownN?: number;
    singleBidN?: number;
    noCallN?: number;
    methodKnownN?: number;
  },
): ProcurementBenchmarksFile => ({
  total: contractCount,
  singleBidder: { single: bd.singleBidN ?? 0, known: bd.bidKnownN ?? 0 },
  noCall: { noCall: bd.noCallN ?? 0, methodKnown: bd.methodKnownN ?? 0 },
});

const num = new Intl.NumberFormat("bg-BG");
// Officers shown inline on the dashboard; the rest live on the standalone
// backend-paginated /company/:eik/officers table.
const OFFICERS_PREVIEW = 10;
const day = (s: string | null): string => (s ? String(s).slice(0, 10) : "—");

export const CompanyDbScreen: FC = () => {
  const { eik = "" } = useParams();
  // This same screen backs both /company/:eik (contractor view) and
  // /awarder/:eik (buyer view); the route decides which breadcrumb trail to show.
  const isAwarderRoute = useLocation().pathname.startsWith("/awarder/");

  const [company, setCompany] = useState<Company | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  // All-time (UNSCOPED) awarder activity — "does this entity award anything, ever?".
  // Lets an empty scope say where the data actually is instead of rendering blank.
  const [awarderAllTime, setAwarderAllTime] = useState<{
    contracts: number;
    total_eur: number;
  } | null>(null);
  const [officers, setOfficers] = useState<Officer[]>([]);
  // ⚠️ THE CHIP AND THE STAT CARD MUST COUNT THE SAME THING THE TILE LISTS. `politicians` is
  // `company_politicians` alone — 347 EIKs, money-gated — while the tile below now shows the
  // union of that with the ИСУН shard and the person layer (26,047 EIKs). Left on the PG count,
  // /company/175155542 printed «Свързани с властта — 0 лица» a few hundred pixels above a tile
  // naming a former Deputy PM, and the risk chip vanished entirely (it renders only when the
  // count is > 0) — the same false denial the rewrite deleted, re-published in a larger font.
  //
  // React Query caches this under ["company-political", eik] with staleTime: Infinity, so asking
  // again on the same screen is a cache read rather than a second request.
  const { data: political, isPending: politicalPending } =
    useCompanyPolitical(eik);
  const politicalVerdict = companyPoliticalVerdict(political);
  // ⚠️ `null`, NEVER `0`, while the answer is unknown. Both surfaces are bare numbers with no
  // room for a caveat, so a zero there IS the unsupported denial, in numeral form.
  const politicalCount =
    politicalPending || politicalVerdict.state === "unknown"
      ? null
      : politicalVerdict.state === "links"
        ? politicalVerdict.direct.length
        : 0;
  const [procurement, setProcurement] = useState<DbRollup | null>(null);
  const [cabinets, setCabinets] = useState<CabinetRow[]>([]);
  const [debarred, setDebarred] = useState<Debarred[]>([]);
  const [funds, setFunds] = useState<Funds | null>(null);
  const [fundProjects, setFundProjects] = useState<FundProjectRow[]>([]);
  const [relationships, setRelationships] = useState<BuyerRelationships | null>(
    null,
  );
  const [sectors, setSectors] = useState<SectorRank[] | null>(null);
  const [naceDivision, setNaceDivision] = useState<string | null>(null);
  const [related, setRelated] = useState<RelatedCompany[] | null>(null);
  const [institution, setInstitution] = useState<Institution | null>(null);
  const [geography, setGeography] = useState<CompanyGeography | null>(null);
  const [seatPlace, setSeatPlace] = useState<SeatPlace | null>(null);
  const [awarderProc, setAwarderProc] = useState<DbAwarderRollup | null>(null);
  const [ngoDetails, setNgoDetails] = useState<NgoDetails | null>(null);
  const [awarderKindex, setAwarderKindex] = useState<AwarderKindex | null>(
    null,
  );
  const [ngoFunding, setNgoFunding] = useState<NgoFunding | null>(null);
  const [ngoSignals, setNgoSignals] = useState<NgoSignal[] | null>(null);
  const [ngoBoardLinks, setNgoBoardLinks] = useState<NgoBoardLink[] | null>(
    null,
  );
  const [subsidies, setSubsidies] = useState<AgriRecipientFile | null>(null);
  const [retailChain, setRetailChain] = useState<RetailChainInfo | null>(null);
  // 177, via /api/db/company. NULL means nothing survived 096's gates — NOT that no stake
  // was declared here — so the tile is mounted only on a present payload and never draws a
  // zero state. See CompanyDeclaredStakesTile's header.
  const [declaredStakes, setDeclaredStakes] =
    useState<DeclaredStakesPayload | null>(null);
  const [cleanDelivery, setCleanDelivery] = useState<CleanDeliveryInfo | null>(
    null,
  );
  // Which hospital/school tiles can have data (/api/db/company `entityKinds`). NULL =
  // unknown (older function, or the probe degraded): mount them all, as before. Only an
  // explicit `false` skips a tile — each one fetches its own route, and ten such fetches
  // on every company page were 22% of all db requests (2026-11-23→29).
  const [entityKinds, setEntityKinds] = useState<{
    nzok: boolean;
    school: boolean;
  } | null>(null);
  const showSchoolTiles = entityKinds?.school !== false;
  const showNzokTiles = entityKinds?.nzok !== false;
  // See cleanContractNumbers.ts for why this is `undefined` and never an empty Set.
  const cleanContractNumbers = useMemo(
    () => cleanContractNumbersOf(cleanDelivery),
    [cleanDelivery],
  );

  const [awarderGrade, setAwarderGrade] = useState<EntityRiskGrade | null>(
    null,
  );
  const [supplierGrade, setSupplierGrade] = useState<EntityRiskGrade | null>(
    null,
  );
  // Name as it appears in the procurement corpus — the only identity we have
  // for a contractor/awarder absent from the TR register.
  const [corpusName, setCorpusName] = useState<string | null>(null);
  // The INDIRECT registry political arm (migration 200). NULL when 200 is not applied on the
  // serving database — the block self-suppresses rather than claiming zero.
  const [officeLinks, setOfficeLinks] = useState<OfficeLinksPayload | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // Section scope, URL-backed via ?pscope — the SAME semantics as the rest of
  // the procurement section (absent = "this parliament"; "all"/"y:<year>" are
  // written to the URL). Sharing useScope means the scope no longer
  // silently flips when you navigate between the hub/section and an entity page,
  // which used to happen because this page treated an absent param as "all".
  const { scope, setScope } = useScope();
  // Latches true once the entity is known to be an awarder, so narrowing the
  // scope to an empty window can't hide the control (which would strand the user
  // with no way back to "all").
  const [hadAwarder, setHadAwarder] = useState(false);
  const { selected } = useElectionContext();
  const { t, i18n } = useTranslation();
  // Предмет на дейност is clamped by default (the field reaches 1,100+ chars);
  // this is the „покажи всичко“ toggle that makes the quotation readable.
  const [subjectOpen, setSubjectOpen] = useState(false);

  // The active [from, to] window from the local scope control — INCLUSIVE, as the
  // scoped DB endpoints (awarder_procurement …) filter `date <= to`.
  const [from, to] = useMemo(
    () => scopeRange(scope, selected),
    [scope, selected],
  );
  // Sector packs re-scope CLIENT-SIDE with `scopeByWindow`, which is HALF-OPEN
  // (`date < to`). Feeding it the inclusive `to = YYYY-12-31` from scopeRange
  // silently drops contracts dated exactly 31 Dec under a `y:YYYY` scope, so
  // convert a single-year scope to its half-open next-year bound for the pack.
  // (`ns`'s `to` is already the next election date — correctly exclusive — and
  // `all` is null, so only `y:YYYY` needs adjusting.)
  const packWindow = useMemo(() => {
    const year = scopeYear(scope);
    return year != null
      ? { from: `${year}-01-01`, to: `${year + 1}-01-01` }
      : { from, to };
  }, [scope, from, to]);
  // A domain pack (e.g. roads for АПИ) rendered as a hero inside the awarder
  // section; null for the vast majority of awarders (generic page only).
  const SectorPack = useMemo(() => getSectorPack(eik), [eik]);
  // When this awarder IS the lead of a sector dashboard, its disbursement/
  // delivery pack has moved to /sector/:id — the awarder page stays the
  // institution's own ЗОП financials. This drives pack suppression ONLY; the
  // cross-link below is keyed on membership, which is a wider set.
  const sectorDash = useMemo(() => sectorDashboardForLeadEik(eik), [eik]);
  const showPack = SectorPack && !sectorDash;
  // The sector this awarder BELONGS to — a different question from the one above,
  // and the reason the two lookups are separate. Keying the cross-link on `sectorDash`
  // made every non-lead member a dead end; keying pack suppression on THIS would
  // suppress the pack for all of them. `sectorDash` is a subset, so a lead resolves
  // here too and the copy below tells the two apart.
  const sectorMembership = useMemo(
    () => sectorDashboardForMemberEik(eik),
    [eik],
  );
  // Both cross-links out of this page land on `?pscope`-reading destinations
  // (/sector/:id and /subsidies each mount their own ScopeControl), so a bare
  // pathname would silently re-anchor the reader to the default window — the same
  // heading answering for a different period.
  const scopedHref = useScopedHref();

  // Cross-link up to the sector dashboard, rendered by BOTH branches below —
  // deliberately not inside the „Като възложител" section, which is gated on
  // `awarderRollup`, the SCOPE-FILTERED rollup, so it vanishes whenever the entity
  // awarded nothing in the selected window and used to take this link with it.
  // Belonging to a sector is an identity fact, true whether or not this body signed
  // a contract this parliament, so it consults neither the scope nor the corpus.
  //
  // Keyed on MEMBERSHIP, so it reaches all 161 non-lead members and not just the
  // 14 leads. Measured on the default `ns` scope, 98 of the 160 servable member
  // pages have no contracts in that window — those are the pages the old placement
  // could never have reached, whatever it was keyed on.
  //
  // The sentence branches lead-vs-member and lives in sectorCrossLinkCopy, which
  // says why the two are not interchangeable and is unit-tested — the branch is
  // the risky part here, and a ternary inside JSX cannot be asserted.
  //
  // `isAwarderRoute` keeps it off /company/<lead-eik>, which is a change: the old
  // site was route-blind. That page is the TR record, not the institution, so the
  // sector trail belongs with the awarder breadcrumb it now sits under.
  const sectorCrossLink =
    isAwarderRoute && sectorMembership ? (
      <Link
        to={scopedHref(`/sector/${sectorMembership.id}`)}
        className="flex items-center justify-between rounded-xl border bg-muted/20 px-4 py-3 text-sm hover:border-primary/50"
      >
        <span>
          {sectorCrossLinkCopy(
            sectorMembership,
            eik,
            i18n.language === "bg",
            // The agency acronym rather than a raw i18n key if the bundle has not
            // loaded — every other string on this banner is hardcoded, so the key
            // would be the one piece of scaffolding showing.
            t(sectorMembership.titleKey, {
              defaultValue: sectorMembership.agency,
            }),
          )}
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-primary">
          {i18n.language === "bg" ? "Към сектора" : "Open sector"}
          <ArrowRight className="h-4 w-4" />
        </span>
      </Link>
    ) : null;

  // Deep links into a pack band (e.g. /awarder/121858220#nzok-drugs) must scroll
  // once the page settles. The generic awarder tiles above the pack load async
  // and shift height, so re-run the scroll as the main payloads arrive; the pack
  // itself runs the same hook for its own late-loading tiles.
  useHashScroll([loading, procurement, awarderProc]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    const qs =
      `/api/db/company?eik=${encodeURIComponent(eik)}` +
      (from ? `&from=${from}` : "") +
      (to ? `&to=${to}` : "");
    fetch(qs)
      .then((r) => r.json())
      .then((j) => {
        if (!live) return;
        if (j.error) setError(j.error);
        else {
          // Names from TR/OCDS can carry HTML entities (&quot; …) — decode at the
          // boundary so every downstream use (header, awarder heading) is clean.
          setCompany(
            j.company
              ? { ...j.company, name: decodeEntities(j.company.name) }
              : null,
          );
          setSummary(j.summary);
          setOfficers(j.officers ?? []);
          setProcurement(j.procurement ?? null);
          setCabinets(j.cabinets ?? []);
          setDebarred(j.debarred ?? []);
          setFunds(j.funds ?? null);
          setFundProjects(j.fundProjects ?? []);
          setRelationships(j.relationships ?? null);
          setSectors(j.sectors ?? null);
          setNaceDivision(j.nkid?.nace_div ?? null);
          setRelated(j.related ?? null);
          setInstitution(
            j.institution
              ? { ...j.institution, name: decodeEntities(j.institution.name) }
              : null,
          );
          setGeography(j.geography ?? null);
          setSeatPlace(j.seatPlace ?? null);
          setAwarderProc(j.awarderProcurement ?? null);
          setAwarderAllTime(j.awarderAllTime ?? null);
          // Latch on EITHER the scoped rollup or the all-time probe: the scoped one
          // is absent when you LAND on an empty window, which used to hide the scope
          // control and strand the reader (see the awarderAllTime note in db_routes).
          if (j.awarderProcurement || (j.awarderAllTime?.contracts ?? 0) > 0)
            setHadAwarder(true);
          setNgoDetails(j.ngoDetails ?? null);
          setAwarderKindex(j.awarderKindex ?? null);
          setNgoFunding(j.ngoFunding ?? null);
          setNgoSignals(j.ngoSignals ?? null);
          setNgoBoardLinks(j.ngoBoardLinks ?? null);
          setSubsidies(j.subsidies ?? null);
          setRetailChain(j.retailChain ?? null);
          setCleanDelivery(j.cleanDelivery ?? null);
          setEntityKinds(j.entityKinds ?? null);
          setDeclaredStakes(j.declaredStakes ?? null);
          setAwarderGrade(j.awarderRiskGrade ?? null);
          setSupplierGrade(j.supplierRiskGrade ?? null);
          setCorpusName(j.corpusName ? decodeEntities(j.corpusName) : null);
          setOfficeLinks(j.officeLinks ?? null);
        }
      })
      .catch((e) => live && setError(String(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [eik, from, to]);

  const contracts = Number(summary?.contracts ?? 0);
  // A contractor can appear in the procurement corpus without a TR record (~32%
  // of distinct EIKs — foreign / deregistered suppliers the search deliberately
  // surfaces). We still have their contracts, so render the procurement body
  // instead of dead-ending on "Няма фирма …".
  const hasProcurement = contracts > 0 || hadAwarder;
  // Best available display name: curated override (collided shared-Булстат
  // EIKs) → TR record → synthesised institution → the procurement-corpus name →
  // bare EIK as a last resort.
  const displayName =
    canonicalAwarderName(eik) ??
    company?.name ??
    institution?.name ??
    corpusName ??
    eik;
  // Corpus-only entity: has procurement but no TR record and no institution
  // identity — surface it with a procurement kicker, not the TR-register one.
  const corpusOnly = !company && !institution && hasProcurement;

  // Assemble the ProcurementContractorRollup the existing tiles expect (add the
  // eik/name/generatedAt the endpoint omits).
  const rollup = useMemo<ProcurementContractorRollup | null>(
    () =>
      procurement
        ? {
            eik,
            name: displayName,
            totalEur: procurement.totalEur,
            totalOther: procurement.totalOther,
            contractCount: procurement.contractCount,
            awardCount: procurement.awardCount,
            awarderCount: procurement.awarderCount,
            byAwarder: procurement.byAwarder,
            byYear: procurement.byYear,
            topContracts: procurement.topContracts,
            generatedAt: "",
          }
        : null,
    [procurement, eik, displayName],
  );

  // Buy-side rollup for the DB awarder dashboard (when the EIK is an awarder).
  const awarderName = displayName;
  const awarderRollup = useMemo<ProcurementAwarderRollup | null>(
    () =>
      awarderProc
        ? {
            eik,
            name: awarderName,
            totalEur: awarderProc.totalEur,
            totalOther: awarderProc.totalOther,
            contractCount: awarderProc.contractCount,
            awardCount: awarderProc.awardCount,
            contractorCount: awarderProc.contractorCount,
            byContractor: awarderProc.byContractor,
            byYear: awarderProc.byYear,
            topContracts: awarderProc.topContracts,
            generatedAt: "",
          }
        : null,
    [awarderProc, eik, awarderName],
  );
  // The top-contracts tile takes a contractor-shaped rollup; feed it the
  // awarder's topContracts (party = the CONTRACTOR that was paid).
  const awarderContractsRollup = useMemo<ProcurementContractorRollup | null>(
    () =>
      awarderProc
        ? {
            eik,
            name: awarderName,
            totalEur: awarderProc.totalEur,
            totalOther: awarderProc.totalOther,
            contractCount: awarderProc.contractCount,
            awardCount: awarderProc.awardCount,
            awarderCount: awarderProc.contractorCount,
            byAwarder: [],
            byYear: awarderProc.byYear,
            topContracts: awarderProc.topContracts,
            generatedAt: "",
          }
        : null,
    [awarderProc, eik, awarderName],
  );

  // Bucket the raw procedure-method sums into the ProcedureBucket the breakdown
  // tile expects (same procedureBucket() the offline builder uses → identical
  // buckets); the CPV part is already division-grouped (d = left(cpv,2)).
  const breakdown = useMemo<ProcurementBreakdown | null>(
    () => (procurement ? toBreakdown(eik, procurement.breakdown) : null),
    [procurement, eik],
  );

  // Buy-side "Какво купува" breakdown — the awarder's spend by CPV division +
  // how it procures (procedure mix). Same shape/tile as the contractor side.
  const awarderBreakdown = useMemo<ProcurementBreakdown | null>(
    () =>
      awarderProc?.breakdown ? toBreakdown(eik, awarderProc.breakdown) : null,
    [awarderProc, eik],
  );

  // EU-threshold competition benchmarks (single-bid % / no-call %) for the
  // awarder and contractor sides — the tile hides itself below the coverage
  // floor, so small entities simply don't show it.
  const awarderBenchmarks = useMemo<ProcurementBenchmarksFile | null>(
    () =>
      awarderProc?.breakdown
        ? entityBenchmarks(awarderProc.contractCount, awarderProc.breakdown)
        : null,
    [awarderProc],
  );
  const contractorBenchmarks = useMemo<ProcurementBenchmarksFile | null>(
    () =>
      procurement
        ? entityBenchmarks(procurement.contractCount, procurement.breakdown)
        : null,
    [procurement],
  );

  // MP overlay for the awarder money-flow sankey: any politically-linked
  // supplier (from awarder_kindex) whose link is a sitting/former MP, keyed by
  // the /candidate/mp-<id> ref the connections graph uses.
  const awarderMpEdges = useMemo<EntityFlowMpEdge[]>(() => {
    if (!awarderKindex) return [];
    const edges: EntityFlowMpEdge[] = [];
    for (const s of awarderKindex.suppliers) {
      for (const p of s.politicians ?? []) {
        const m = /mp-(\d+)/.exec(p.ref);
        if (!m) continue;
        edges.push({
          contractorEik: s.eik,
          mpId: Number(m[1]),
          mpName: p.politician,
          valueEur: s.eur,
        });
      }
    }
    return edges;
  }, [awarderKindex]);

  return (
    <div className="w-full px-4 py-6 md:px-6">
      {/* Hierarchy breadcrumb — at the TOP, above the header, the same order
          /person/:slug always renders in (PersonProfileScreen.tsx). On an
          awarder page (/awarder/:eik) the trail is Управление › Обществени
          поръчки › Възложители › <name>. On a company page it stays
          sector-scoped for the packed sector awarder seats (АПИ / НОИ / НЗОК
          / МОН / НАП / Митници), linking up to the sectors hub. Every other
          company — the common case — gets the generic Управление › Фирми ›
          <name> trail. Rendered unconditionally (not gated on loading/error):
          `displayName` falls back to the bare EIK, so navigation stays
          available even before the fetch resolves. */}
      {isAwarderRoute ? (
        <AwarderBreadcrumb current={displayName} />
      ) : SectorPack ? (
        <SectorBreadcrumb current={displayName} />
      ) : (
        <GovernanceBreadcrumb
          sectionKey="companies_browse_title"
          sectionTo="/companies"
          current={displayName}
        />
      )}
      {/* data-og: stable anchor for the OG-card capture of the packed
          institution pages (roads / НОИ / НЗОК / ДФЗ). See
          scripts/og/capture-screens.ts — the clip is top-aligned here so the
          card leads with the institution name, identity chips and headline
          KPI cards. */}
      <div className="mt-3 mb-6" data-og="awarder-hero">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">
          {company
            ? company.entity_class && ENTITY_CLASS_KICKER[company.entity_class]
              ? ENTITY_CLASS_KICKER[company.entity_class][
                  i18n.language === "bg" ? "bg" : "en"
                ]
              : "Фирма (Търговски регистър)"
            : institution
              ? "Институция / възложител"
              : corpusOnly
                ? "Изпълнител / възложител по поръчки"
                : "Фирма (Търговски регистър)"}
        </div>
        <h1 className="text-2xl font-bold">
          {displayName}{" "}
          {company?.legal_form && (
            <span className="text-base font-normal text-muted-foreground">
              {legalFormLabel(company.legal_form)}
            </span>
          )}
        </h1>
        {/* Identity only — contract counts / totals / political links live in the
            stat cards + the political-links card below, so they aren't repeated. */}
        {!loading && !error && (
          <div className="mt-2 flex flex-wrap gap-4 text-sm text-muted-foreground">
            <span>ЕИК {eik}</span>
            {/* Dev-only cross-check against the government SIGMA mirror
                (/authorities for buyers, /companies for bidders). Gated on
                import.meta.env.DEV so it never ships — see src/lib/sigma.ts. */}
            {import.meta.env.DEV && (
              <a
                href={
                  isAwarderRoute ? sigmaAuthorityUrl(eik) : sigmaCompanyUrl(eik)
                }
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline inline-flex items-center gap-0.5"
              >
                SIGMA (само dev) <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {company?.status && <span>{company.status}</span>}
            {institution?.orgType && <span>{institution.orgType}</span>}
            {company?.funds_amount != null && (
              <span>
                капитал{" "}
                {formatEur(
                  toEur(Number(company.funds_amount), company.funds_currency) ??
                    Number(company.funds_amount),
                  i18n.language,
                )}
              </span>
            )}
          </div>
        )}
        {/* The registered seat as a composed, linkable place (settlement · obshtina ·
            oblast) from place_dim — awarders resolve here. The raw free-text registered
            office (often a full street address) rides along below when it adds detail. */}
        {seatPlace ? (
          <>
            <PlaceSeatLine place={seatPlace} />
            {/* The raw registered office rides along only when it adds detail beyond the
                composed line's first segment (i.e. it's a street address, not just the
                settlement name). */}
            {company?.seat &&
              company.seat.trim() !== (seatPlace.settlement ?? "").trim() && (
                <div className="mt-0.5 text-xs text-muted-foreground/80">
                  {company.seat}
                </div>
              )}
          </>
        ) : (
          (company?.seat || institution?.locality) && (
            <div className="mt-1 text-sm text-muted-foreground">
              {company?.seat ?? institution?.locality}
            </div>
          )
        )}
        {/* Предмет на дейност — the prose a firm registered as its purpose. Free text the
            register does not normalise, so it is presented as a quotation of the filing and
            never parsed: `company_nkid` (140) is the structured answer, and the two disagree
            often enough that reading a sector out of this string would be a claim the
            register does not make. Clamped because the field runs to paragraphs. */}
        {!loading && !error && company?.subject_of_activity && (
          <div className="mt-2 max-w-3xl text-sm text-muted-foreground">
            {/* A LABEL/VALUE STACK, written as one — `line-clamp-N` emits
                `display: -webkit-box`, which is block-level, so an inline reading with a
                {" "} separator silently renders as two lines anyway. Saying so in the
                markup keeps the next reader from "fixing" a space that never applied. */}
            <div className="text-muted-foreground/70">
              {t("company_subject_of_activity")}
            </div>
            {/* Clamped because the field runs to 1,100+ characters, but a quotation
                nobody can finish reading is not a quotation: the toggle is what makes it
                one. `title` covers the hover case; the button covers everyone else. */}
            <div
              className={subjectOpen ? "" : "line-clamp-3"}
              title={company.subject_of_activity}
            >
              {company.subject_of_activity}
            </div>
            {company.subject_of_activity.length > 240 && (
              <button
                type="button"
                onClick={() => setSubjectOpen((v) => !v)}
                className="mt-0.5 text-xs text-primary hover:underline"
              >
                {subjectOpen
                  ? t("company_subject_collapse")
                  : t("company_subject_expand")}
              </button>
            )}
          </div>
        )}
        {!loading && !error && (
          <CompanyRiskChips
            debarredCount={debarred.length}
            sectors={sectors}
            relationships={relationships}
            politicianCount={politicalCount ?? 0}
            fundsContractedEur={Number(funds?.contracted_eur ?? 0)}
            declaredNaceDivision={naceDivision}
          />
        )}
        {!loading && !error && retailChain && (
          <div className="mt-3">
            <CompanyRetailChainTile eik={eik} info={retailChain} />
          </div>
        )}
      </div>

      {loading && <div className="text-muted-foreground">Зареждане…</div>}
      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {error}
        </div>
      )}
      {!loading && !error && !company && !institution && !hasProcurement && (
        // The sector trail rides along here too. A member with no TR record, no
        // institution_identity and no contracts is the ONE page in the set that is
        // otherwise a pure dead end — regional 125043455 (Областна администрация —
        // Търговище, the `noAwarderPage` member) is exactly that — and „не е в
        // базата" plus a route onward beats „не е в базата" alone.
        <div className="space-y-4">
          <div className="text-sm text-muted-foreground">
            Няма фирма с ЕИК {eik} в базата.
          </div>
          {sectorCrossLink}
        </div>
      )}

      {/* Corpus-only entity: appears in contracts but has no Commerce-Register
          record in our data (may simply be un-ingested, or a foreign /
          deregistered entity). Soft-worded — we can't assert it's unregistered —
          then fall through to the procurement body below. */}
      {!loading && !error && corpusOnly && (
        <div className="mb-4 text-sm text-muted-foreground">
          Няма запис от Търговския регистър в нашата база — показани са данните
          от обществените поръчки.
        </div>
      )}

      {!loading && !error && (company || institution || hasProcurement) && (
        <div className="space-y-6">
          {/* Page-level time scope (same pill UI as the procurement pages) — at
              the very top so it reads as the page control, above the subsidies /
              НЗОК / procurement sections. Drives the scoped DB fetch for the
              procurement sections (awarder + contractor); the subsidies + НЗОК
              tiles are all-time. Shown once the entity has any procurement. */}
          {(hadAwarder || contracts > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">Обхват</span>
              <ScopeControl value={scope} onChange={setScope} />
            </div>
          )}
          {sectorCrossLink}
          {/* Entity-graph identity — this EIK is a school (schools.eik join).
              Self-hides unless the EIK matched a school; links to its report
              card on /school/:id. */}
          {showSchoolTiles && <SchoolIdentityTile eik={eik} />}
          {/* …and what a school spends its own procurement on that is specific to
              being a school: which publishers it buys textbooks from. The market
              blob behind /sector/edu is aggregate-only, so this is computed from
              the school's own CPV-22112 rows. Self-hides unless the EIK is a
              school with textbook contracts. */}
          {showSchoolTiles && <SchoolTextbookSuppliersTile eik={eik} />}
          {/* Money IN — НЗОК hospital-care reimbursement. Self-hides unless this
              EIK is a matched hospital; sits above the ЗОП (money-out) tiles. */}
          {showNzokTiles && <NzokHospitalReimbursementTile eik={eik} />}
          {/* The WORK behind that money — this hospital's case-mix (top pathways
              by cases + national share). The per-patient denominator. Self-hides
              unless this EIK matched a facility in the activity crosswalk. */}
          {showNzokTiles && <NzokActivityByEikTile eik={eik} />}
          {/* This hospital's own drug packs priced above the national year-median
              — the per-entity view of the health pack's price-dispersion tile.
              Rows link to /molecule/:inn and the pack trend. Self-hides unless
              this EIK has above-median drug rows. */}
          {showNzokTiles && <NzokDrugOverpayByEikTile eik={eik} />}
          {/* Everything BELOW the НЗОК money line — revenue vs expense, total and
              overdue liabilities, occupancy, length of stay. Self-hides unless
              this EIK matched a hospital in the МЗ quarterly financials. */}
          {showNzokTiles && <NzokFinancialHealthStrip eik={eik} />}
          {/* The peer-comparison reading of those same financials — each ratio
              measure badged vs the national median (CMS Care Compare) + a decile
              fan over time (OpenPrescribing). Self-hides unless matched. */}
          {showNzokTiles && <NzokReportCardTile eik={eik} />}
          {/* Procurement risk exposure — hoisted here (below the page controls +
              identity tiles, above the money-detail tiles) so the buyer/supplier
              risk grade is prominent instead of buried under funding/subsidies.
              Each card self-hides when the entity has no contracts in that role;
              the awarder grade is all-time, so it now shows regardless of the
              selected scope (previously it was gated by the scoped awarder rollup). */}
          <EntityRiskGradeCard grade={awarderGrade} />
          <EntityRiskGradeCard grade={supplierGrade} />
          {company &&
            company.entity_class &&
            NGO_CLASSES.has(company.entity_class) &&
            ngoSignals &&
            ngoSignals.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4" />
                    {i18n.language === "bg"
                      ? "Сигнали за публичен интерес"
                      : "Public-interest signals"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <NgoSignalPills signals={ngoSignals} />
                  {ngoBoardLinks && ngoBoardLinks.length > 0 && (
                    <div className="space-y-1 border-t pt-2">
                      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {i18n.language === "bg"
                          ? "Свързани лица в ръководството"
                          : "Connected people on the board"}
                      </div>
                      <ul className="space-y-1">
                        {ngoBoardLinks.map((l, i) => (
                          <li key={`${l.ref}-${i}`} className="text-sm">
                            <Link
                              to={l.ref}
                              className="font-medium text-accent hover:underline"
                            >
                              {decodeEntities(l.person)}
                            </Link>
                            <span className="text-muted-foreground">
                              {" · "}
                              {l.kind === "magistrate"
                                ? i18n.language === "bg"
                                  ? "магистрат"
                                  : "magistrate"
                                : l.kind === "mp"
                                  ? i18n.language === "bg"
                                    ? "депутат"
                                    : "MP"
                                  : i18n.language === "bg"
                                    ? "служител"
                                    : "official"}
                            </span>
                            {l.position && (
                              <span className="text-muted-foreground">
                                {" · "}
                                {decodeEntities(l.position)}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                      <p className="text-xs text-muted-foreground">
                        {i18n.language === "bg"
                          ? "Съвпадение по име с рядко срещано име (непотвърдено). Проверете лицето за детайли."
                          : "Matched on a rare exact name (unverified). Open the person for details."}
                      </p>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {i18n.language === "bg"
                      ? "Показателите са индикатори за публичен интерес, следа, не доказателство за нарушение."
                      : "Public-interest indicators — a trace, not proof of wrongdoing."}
                  </p>
                </CardContent>
              </Card>
            )}
          {company &&
            company.entity_class &&
            NGO_CLASSES.has(company.entity_class) &&
            (ngoDetails?.objectives ||
              ngoDetails?.public_benefit != null ||
              company.ngo_type) && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Target className="h-4 w-4" />
                    {i18n.language === "bg"
                      ? "Организация с нестопанска цел"
                      : "Non-profit organisation"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex flex-wrap gap-2">
                    {ngoDetails?.public_benefit && (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        {i18n.language === "bg"
                          ? "Общественополезна дейност"
                          : "Public benefit"}
                      </span>
                    )}
                    {ngoDetails?.private_benefit && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {i18n.language === "bg"
                          ? "Частна дейност"
                          : "Private benefit"}
                      </span>
                    )}
                    {company.ngo_type && company.ngo_type !== "other" && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {t(`ngo_type_${company.ngo_type}`, company.ngo_type)}
                      </span>
                    )}
                  </div>
                  {ngoDetails?.objectives && (
                    <div>
                      <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {i18n.language === "bg" ? "Цели" : "Objectives"}
                      </div>
                      <p className="whitespace-pre-line text-muted-foreground">
                        {ngoDetails.objectives.length > 600
                          ? ngoDetails.objectives.slice(0, 600) + "…"
                          : ngoDetails.objectives}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          {ngoFunding && ngoFunding.totalEur > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Coins className="h-4 w-4" />
                  {i18n.language === "bg"
                    ? "Външно финансиране"
                    : "External funding"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-2xl font-bold tabular-nums">
                    {formatEurCompact(ngoFunding.totalEur, i18n.language)}
                  </span>
                  <span className="text-muted-foreground">
                    {i18n.language === "bg"
                      ? "получено от именувани донори (абсолютни суми)"
                      : "received from named funders (absolute amounts)"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ngoFunding.bySource.map((s) => {
                    const l = FUNDING_SOURCE_LABEL[s.source];
                    return (
                      <span
                        key={s.source}
                        className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                      >
                        {(l
                          ? i18n.language === "bg"
                            ? l.bg
                            : l.en
                          : s.source) +
                          ": " +
                          formatEurCompact(s.eur, i18n.language)}
                      </span>
                    );
                  })}
                </div>
                <ul className="divide-y">
                  {ngoFunding.rows.slice(0, 6).map((r, idx) => (
                    <li
                      key={idx}
                      className="flex items-center justify-between gap-2 py-1.5"
                    >
                      <span className="min-w-0 text-muted-foreground line-clamp-1">
                        {r.funder ||
                          FUNDING_SOURCE_LABEL[r.source]?.bg ||
                          r.source}
                        {r.year ? ` · ${r.year}` : ""}
                        {r.programme ? ` · ${r.programme}` : ""}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatEurCompact(r.eur, i18n.language)}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  {i18n.language === "bg"
                    ? "Източници: EU Financial Transparency System, Закон за държавния бюджет. Публични данни за публично и международно финансиране."
                    : "Sources: EU Financial Transparency System, State Budget Law. Public data on public and international funding."}
                </p>
              </CardContent>
            </Card>
          )}
          {/* ДФ „Земеделие" administers the CAP subsidy programme (it doesn't
              receive farm money — its own rows are техническа помощ / публично
              складиране), so instead of the per-recipient "received" tile it gets
              a card linking to the whole /subsidies pack. */}
          {eik === AGRI_PAYER_EIK && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sprout className="h-4 w-4 text-emerald-600" />
                  {i18n.language === "bg"
                    ? "Земеделски субсидии"
                    : "Farm subsidies"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-muted-foreground">
                  {i18n.language === "bg"
                    ? "ДФ „Земеделие“ е разплащателната агенция по Общата селскостопанска политика — изплаща директните плащания и мерките за развитие на селските райони на земеделските стопани."
                    : "The State Fund Agriculture is the CAP paying agency — it disburses the direct payments and rural-development measures to farmers."}
                </p>
                <Link
                  to={scopedHref("/subsidies")}
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  {i18n.language === "bg"
                    ? "Разгледай земеделските субсидии"
                    : "Explore farm subsidies"}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </CardContent>
            </Card>
          )}
          {subsidies && subsidies.totalEur > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sprout className="h-4 w-4 text-emerald-600" />
                  {i18n.language === "bg"
                    ? "Земеделски субсидии"
                    : "Farm subsidies"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-2xl font-bold tabular-nums">
                    {formatEurCompact(subsidies.totalEur, i18n.language)}
                  </span>
                  <span className="text-muted-foreground">
                    {i18n.language === "bg"
                      ? `от ДФ „Земеделие“ · ${subsidies.paymentCount.toLocaleString("bg-BG")} плащания · ${subsidies.firstYear}–${subsidies.lastYear}`
                      : `from the State Fund Agriculture · ${subsidies.paymentCount.toLocaleString("en-US")} payments · ${subsidies.firstYear}–${subsidies.lastYear}`}
                  </span>
                </div>
                <ul className="divide-y">
                  {subsidies.byScheme.slice(0, 5).map((s) => (
                    <li
                      key={s.scheme}
                      className="flex items-center justify-between gap-2 py-1.5"
                    >
                      <span className="min-w-0 text-muted-foreground line-clamp-1">
                        {s.scheme}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatEurCompact(s.totalEur, i18n.language)}
                      </span>
                    </li>
                  ))}
                </ul>
                <Link
                  to={`/farm/${eik}`}
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  {i18n.language === "bg"
                    ? "Пълна история на субсидиите"
                    : "Full subsidy history"}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </CardContent>
            </Card>
          )}
          {awarderRollup && (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <Landmark className="h-5 w-5 text-muted-foreground" />
                <h2 className="text-lg font-semibold">Като възложител</h2>
              </div>
              <div
                className="grid gap-3 grid-cols-2 lg:grid-cols-3"
                data-og="awarder-kpis"
              >
                <StatCard label="Общо възложени">
                  <div className="flex items-baseline gap-2">
                    <Coins className="h-5 w-5 text-muted-foreground shrink-0" />
                    <span
                      className="text-lg md:text-xl font-bold tabular-nums"
                      title={formatEur(awarderRollup.totalEur, i18n.language)}
                    >
                      {formatEurCompact(awarderRollup.totalEur, i18n.language)}
                    </span>
                  </div>
                  {/* Same note as the sell side. The all-time probe was already fetched
                      for the EMPTY-window case below; a window that is merely small is
                      the commoner one and had nothing. */}
                  <AllTimeScopeNote
                    side="buyer"
                    scope={scope}
                    scopedEur={awarderRollup.totalEur}
                    allTimeEur={Number(awarderAllTime?.total_eur ?? 0)}
                    onShowAll={() => setScope("all")}
                    lang={i18n.language}
                  />
                </StatCard>
                <StatCard label="Договори">
                  <div className="flex items-baseline gap-2">
                    <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                    <span className="text-lg md:text-xl font-bold tabular-nums">
                      {num.format(awarderRollup.contractCount)}
                    </span>
                    {awarderProc && awarderProc.amendmentCount > 0 && (
                      <span className="text-xs text-muted-foreground">
                        + {num.format(awarderProc.amendmentCount)} анекса
                      </span>
                    )}
                  </div>
                </StatCard>
                <StatCard label="Изпълнители">
                  <div className="flex items-baseline gap-2">
                    <Users className="h-5 w-5 text-muted-foreground shrink-0" />
                    <span className="text-lg md:text-xl font-bold tabular-nums">
                      {num.format(awarderRollup.contractorCount ?? 0)}
                    </span>
                  </div>
                </StatCard>
              </div>
              {/* (Risk scorecard hoisted to the top of the page — see the
                  EntityRiskGradeCard block above the money-detail tiles.) */}
              {/* Domain pack hero (roads for АПИ …) — kept the focus of the page
                  for the buyers that have one; renders nothing for the rest.
                  Sector-lead awarders (НЗОК/НАП/…) instead cross-link to their
                  /sector/:id dashboard, where the disbursement pack now lives. */}
              {showPack && (
                <Suspense fallback={<ChartGhost className="my-4 h-[280px]" />}>
                  <SectorPack eik={eik} scopeWindow={packWindow} />
                </Suspense>
              )}
              <div className="grid gap-4 lg:grid-cols-2">
                <CompanyTopContractsTile
                  eik={eik}
                  rollup={awarderContractsRollup}
                  partyHref={(e) => `/company/${e}`}
                  // ⚠️ `/awarder/:eik/contracts`, NOT `/awarder/:eik` — the latter is
                  // routed to THIS screen (routes.tsx), so the see-all was a self-link
                  // back to the same ten-row tile, on 1,900 awarder pages. Harmless-
                  // looking until the note started carrying a count, at which point it
                  // promises N contracts and lands on a page showing ten.
                  seeAllHref={`/awarder/${eik}/contracts`}
                />
                <AwarderTopContractorsTile
                  eik={eik}
                  rollup={awarderRollup}
                  contractorHref={(e) => `/company/${e}`}
                />
              </div>
              {/* Какво купува — CPV-division spend + procedure mix, buy-side. */}
              {awarderBreakdown && (
                <ProcurementBreakdownTile
                  kind="a"
                  breakdown={awarderBreakdown}
                />
              )}
              {/* Competition vs the EU red lines (single-bid % / no-call %). */}
              <ProcurementBenchmarksTile
                data={awarderBenchmarks}
                title={
                  i18n.language === "bg"
                    ? "Конкуренция спрямо праговете на ЕС"
                    : "Competition vs the EU thresholds"
                }
              />
              {/* Where the money goes — top suppliers with the MP overlay. */}
              {awarderRollup.byContractor.length > 0 && (
                <EntityFlowTile
                  role="awarder"
                  centerEik={eik}
                  centerName={awarderRollup.name}
                  counterparties={awarderRollup.byContractor.map((c) => ({
                    eik: c.eik,
                    name: c.name,
                    totalEur: c.totalEur,
                  }))}
                  mpEdges={awarderMpEdges}
                />
              )}
              {/* Static composition of spend across suppliers. */}
              {awarderRollup.byContractor.length > 1 && (
                <CompanyPortfolioTreemap
                  role="awarder"
                  items={awarderRollup.byContractor.map((c) => ({
                    eik: c.eik,
                    name: c.name,
                    totalEur: c.totalEur,
                  }))}
                />
              )}
              {awarderRollup.byYear.length > 0 && (
                <CompanyByYearChart rows={awarderRollup.byYear} />
              )}
              {/* Lifecycle — announced procedures (forecast) → awarded (actual)
                  via the ocid join, then the КЗК appeals filed against them.
                  Both self-fetching; render nothing when there's none. */}
              <AwarderTendersTile eik={eik} />
              <AwarderAppealsTile eik={eik} />
            </section>
          )}
          {/* Awarder with no awards inside the chosen window — keep the section
              present (and the scope control reachable) instead of vanishing. */}
          {hadAwarder && !awarderRollup && scope !== "all" && (
            <section className="space-y-2">
              <div className="flex items-center gap-2">
                <Landmark className="h-5 w-5 text-muted-foreground" />
                <h2 className="text-lg font-semibold">Като възложител</h2>
              </div>
              {/* Don't dead-end on "нищо намерено": say what was searched, and —
                  when the entity DOES award outside this window — where the data
                  actually is, with a one-click way to get there. Now the SAME component
                  the sell side uses, so the two sides cannot drift in what they say or
                  in which basis they say it on. */}
              {/* ⚠️ Branch on the MONEY, matching the component's own guard. Branching on
                  the COUNT while the component bails on the sum renders this section's
                  „Като възложител" heading with no text under it — 0 awarders are in that
                  state today, which makes it latent rather than live, and the same shape as
                  the supplier block below. */}
              {Number(awarderAllTime?.total_eur ?? 0) > 0 ? (
                <AllTimeScopeNote
                  emptyWindow
                  side="buyer"
                  scope={scope}
                  allTimeEur={Number(awarderAllTime?.total_eur ?? 0)}
                  allTimeCount={awarderAllTime?.contracts}
                  onShowAll={() => setScope("all")}
                  lang={i18n.language}
                />
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Няма възложени договори за избрания период.
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Проверихме договорите, поръчките и връзките — няма намерени
                    записи за тази институция.
                  </p>
                </>
              )}
            </section>
          )}
          {/* (Supplier risk scorecard hoisted to the top of the page.) */}
          {awarderKindex &&
            awarderKindex.linkedSupplierCount > 0 &&
            awarderKindex.totalEur > 0 && (
              <Card className="border-amber-300/60 dark:border-amber-800/60">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Landmark className="h-4 w-4" />
                    {i18n.language === "bg"
                      ? "Свързани с политиката изпълнители"
                      : "Politically linked suppliers"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                      {/* A genuine but sub-1% share (e.g. €0.9M of a €350M
                          all-time total) must not round to a flat "0%" — that
                          reads as "nothing", contradicting the linked total and
                          the supplier list right below it. */}
                      {awarderKindex.sharePct > 0 &&
                      awarderKindex.sharePct < 0.01
                        ? "<1%"
                        : `${Math.round(awarderKindex.sharePct * 100)}%`}
                    </span>
                    <span className="text-muted-foreground">
                      {/* linkedEur (the money going TO the linked suppliers)
                          reads as the total if placed next to "awarded funds";
                          attach it to the suppliers at the end instead. */}
                      {i18n.language === "bg"
                        ? `от възложените средства отиват към ${awarderKindex.linkedSupplierCount} свързан(и) изпълнител(и) — ${formatEurCompact(awarderKindex.linkedEur, i18n.language)}`
                        : `of awarded value goes to ${awarderKindex.linkedSupplierCount} linked supplier(s) — ${formatEurCompact(awarderKindex.linkedEur, i18n.language)}`}
                    </span>
                  </div>
                  <ul className="divide-y">
                    {awarderKindex.suppliers.slice(0, 8).map((s) => (
                      <li
                        key={s.eik}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <div className="min-w-0">
                          <Link
                            to={`/company/${s.eik}`}
                            className="hover:text-primary hover:underline"
                          >
                            {decodeEntities(s.name) || s.eik}
                          </Link>
                          {s.politicians && s.politicians.length > 0 && (
                            <span className="ml-1 text-xs text-muted-foreground">
                              (
                              {s.politicians
                                .map((p) => p.politician)
                                .slice(0, 2)
                                .join(", ")}
                              )
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {formatEurCompact(s.eur, i18n.language)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          {debarred.length > 0 && (
            <div className="rounded-md border border-red-300 bg-red-100 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-900/30 dark:text-red-100">
              <div className="flex items-center gap-2 font-semibold">
                <Ban className="h-4 w-4 shrink-0" />
                Фирмата е в Регистъра на отстранените изпълнители (АОП)
              </div>
              <ul className="mt-1.5 space-y-0.5 pl-6 text-xs">
                {debarred.map((d, i) => (
                  <li key={i}>
                    {d.debarred_until
                      ? `отстранена до ${d.debarred_until}`
                      : "отстранена"}
                    {d.details_url ? (
                      <>
                        {" · "}
                        <a
                          href={d.details_url}
                          target="_blank"
                          rel="noreferrer"
                          className="underline"
                        >
                          решение на КЗК
                        </a>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* Contractor with no contracts inside the chosen window. ⚠️ It must SAY WHERE
              THE MONEY IS, not merely that this window is empty: only 3.8% of the
              corpus's contract money sits inside the default parliament window, so this
              is the state most readers arriving from a search or a leaderboard land in,
              and a bare „нищо намерено" strands them with the figure they came for
              nowhere on the page. Mirrors the awarder block ABOVE, which has said this
              since it was written. */}
          {/* ⚠️ SUPPRESSED FOR A MEMBER-ONLY FIRM, and that is the point of the extra
              condition. `contracts` counts EVERY tag, so a firm whose only rows are €0
              consortium-member placeholders satisfies `contracts > 0 && contractCount === 0`
              in EVERY window — including `?pscope=all`. So this note used to tell 1,172
              companies „nothing in this window, try all time", the widening changed nothing,
              and the reader was in a loop. It is a scope note; „this firm won nothing on its
              own" is not a scope problem, and the participation tile below says what IS
              there.

              ⚠️ KEYED ON `summary.contract_rows` — the ALL-TIME, member-EXCLUDING count —
              and NOT on participation in the current window. Those differ for a MIXED
              company: one with solo work outside this window and joint work inside it has
              `consortiumCount > 0` here while its solo total is exactly what the note exists
              to route the reader to. Measured on the 2022 window alone, 158 mixed companies
              would have lost that route. `contract_rows === 0` is the real question — „does
              this firm have any solo contracts at all?" — and it is window-independent. */}
          {contracts > 0 &&
            (!rollup || rollup.contractCount === 0) &&
            Number(summary?.contract_rows ?? 0) > 0 && (
              <div className="flex items-start gap-2">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <AllTimeScopeNote
                  emptyWindow
                  side="supplier"
                  scope={scope}
                  allTimeEur={Number(summary?.contracts_eur ?? 0)}
                  allTimeCount={summary?.contract_rows}
                  onShowAll={() => setScope("all")}
                  lang={i18n.language}
                />
              </div>
            )}

          {/* THE MEMBER-ONLY BRANCH. Deliberately NOT a relaxation of the
              `contractCount > 0` gate below: that section's StatCards divide by
              `contractCount` (→ Infinity at zero) and its tiles read `awarderCount`,
              `byAwarder`, `byYear` and `breakdown`, none of which carry the 087 member
              exclusion — so for these firms they are computed entirely from €0 placeholders
              and would print „Договори 0 · Възложители 1" above a single-bidder statistic
              about a firm that won nothing alone (plan §3, invariant 7). A firm with BOTH
              solo and joint work keeps the existing sub-line inside that section instead, so
              nothing moves for the 2,063 mixed companies. */}
          {procurement &&
            procurement.contractCount === 0 &&
            (procurement.consortiumCount ?? 0) > 0 && (
              <ConsortiumParticipationTile
                count={procurement.consortiumCount ?? 0}
                eur={procurement.consortiumEur ?? 0}
                annexCount={procurement.consortiumAnnexCount}
                contracts={procurement.consortiumContracts}
                lang={i18n.language}
              />
            )}
          {rollup && rollup.contractCount > 0 && (
            <>
              {/* Section header. When the entity is BOTH an awarder and a
                  contractor (e.g. a state EAD), "Като изпълнител" distinguishes
                  this from the awarder dashboard; otherwise "Обществени поръчки". */}
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-muted-foreground" />
                <h2 className="text-lg font-semibold">
                  {awarderRollup ? "Като изпълнител" : "Обществени поръчки"}
                </h2>
              </div>
              <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <StatCard label="Общо възложени">
                  <div className="flex items-baseline gap-2">
                    <Coins className="h-5 w-5 text-muted-foreground shrink-0" />
                    <span
                      className="text-lg md:text-xl font-bold tabular-nums"
                      title={formatEur(rollup.totalEur, i18n.language)}
                    >
                      {formatEurCompact(rollup.totalEur, i18n.language) || "—"}
                    </span>
                  </div>
                  {/* Directly under the HEADLINE, matching the awarder card — it
                      qualifies that figure, and a note placed after „средно" reads as
                      qualifying the average instead. Self-hides on `?pscope=all` and
                      when the window already holds everything. */}
                  <AllTimeScopeNote
                    side="supplier"
                    scope={scope}
                    scopedEur={rollup.totalEur}
                    allTimeEur={Number(summary?.contracts_eur ?? 0)}
                    onShowAll={() => setScope("all")}
                    lang={i18n.language}
                  />
                  <div className="text-xs text-muted-foreground tabular-nums">
                    средно{" "}
                    {formatEur(
                      rollup.totalEur / rollup.contractCount,
                      i18n.language,
                    )}{" "}
                    / договор
                  </div>
                  {procurement && (procurement.consortiumCount ?? 0) > 0 && (
                    <Link
                      to={`/company/${eik}/contracts`}
                      className="block text-xs text-muted-foreground tabular-nums hover:underline hover:text-foreground"
                      title="Пълната стойност на договорите, спечелени като член на обединение (ДЗЗД). Реалният дял на всеки член не е публичен, затова показваме пълната стойност на договора — тя НЕ е включена в горната сума (тя е само за самостоятелните договори)."
                    >
                      + участник в{" "}
                      {num.format(procurement.consortiumCount ?? 0)} обединения
                      (общо{" "}
                      {formatEurCompact(
                        procurement.consortiumEur ?? 0,
                        i18n.language,
                      )}
                      ; дялът не е публичен)
                    </Link>
                  )}
                  {procurement && (procurement.frameworkCount ?? 0) > 0 && (
                    <div
                      className="text-xs text-muted-foreground tabular-nums"
                      title="Част от горната сума е спечелена по рамкови споразумения с няколко изпълнители — стойността е споделен таван, а не гарантиран приход."
                    >
                      вкл.{" "}
                      {formatEurCompact(
                        procurement.frameworkEur ?? 0,
                        i18n.language,
                      )}{" "}
                      по рамкови споразумения
                    </div>
                  )}
                </StatCard>
                <StatCard label="Договори">
                  <Link
                    to={`/company/${eik}/contracts`}
                    className="flex items-baseline gap-2 hover:underline"
                  >
                    <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                    <span className="text-2xl font-bold tabular-nums">
                      {num.format(rollup.contractCount)}
                    </span>
                  </Link>
                  {procurement && procurement.amendmentCount > 0 && (
                    <Link
                      to={`/company/${eik}/annexes`}
                      className="text-xs text-muted-foreground tabular-nums hover:underline hover:text-foreground"
                    >
                      + {num.format(procurement.amendmentCount)} анекса
                    </Link>
                  )}
                </StatCard>
                <StatCard label="Възложители">
                  <div className="flex items-baseline gap-2">
                    <Building2 className="h-5 w-5 text-muted-foreground shrink-0" />
                    <span className="text-2xl font-bold tabular-nums">
                      {num.format(
                        rollup.awarderCount ?? rollup.byAwarder.length,
                      )}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Брой държавни институции
                  </div>
                </StatCard>
                <StatCard label="Свързани с властта">
                  <div className="flex items-baseline gap-2">
                    <Users className="h-5 w-5 text-muted-foreground shrink-0" />
                    <span className="text-2xl font-bold tabular-nums">
                      {politicalCount == null
                        ? "—"
                        : num.format(politicalCount)}
                    </span>
                    <span className="text-sm text-muted-foreground">лица</span>
                  </div>
                </StatCard>
              </div>

              {procurement &&
                (procurement.consortiumMembers?.length ?? 0) > 0 && (
                  <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
                    <div className="mb-1 font-medium">
                      Обединение — участници
                    </div>
                    <div className="text-xs text-muted-foreground mb-2">
                      Това е обединение (ДЗЗД). Пълната стойност на договорите е
                      записана тук; фирмите по-долу са членовете — дялът на
                      всеки не е публичен.
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {procurement.consortiumMembers?.map((m) => (
                        <Link
                          key={m.eik}
                          to={`/company/${m.eik}`}
                          className="text-xs hover:underline hover:text-foreground text-muted-foreground"
                        >
                          {m.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

              <div className="grid gap-4 xl:grid-cols-2">
                <CompanyTopContractsTile
                  eik={eik}
                  rollup={rollup}
                  partyHref={(e) => `/company/${e}`}
                  seeAllHref={`/company/${eik}/contracts`}
                />
                {rollup.byAwarder.length > 0 && (
                  <CompanyTopAwardersTile
                    eik={eik}
                    rollup={rollup}
                    awarderHref={(e) => `/company/${e}`}
                    showBars
                  />
                )}
              </div>

              {breakdown && (
                <CompanySectorsTile
                  eik={eik}
                  breakdown={breakdown}
                  sectors={sectors}
                />
              )}
              {/* Competition vs the EU red lines, sell-side (contracts this
                  supplier won with a single bidder / without a call). */}
              <ProcurementBenchmarksTile
                data={contractorBenchmarks}
                title={
                  i18n.language === "bg"
                    ? "Конкуренция спрямо праговете на ЕС"
                    : "Competition vs the EU thresholds"
                }
              />
              {geography && <CompanyGeographyTile data={geography} />}
              <CompanyBuyerConcentrationTile rollup={rollup} />
              {relationships && (
                <CompanyBuyerCaptureTile data={relationships} />
              )}
              {rollup.byYear.length > 0 && (
                <CompanyByYearChart rows={rollup.byYear} />
              )}
            </>
          )}

          {/* All-time (not date-scoped) — its per-cabinet shares use the all-time
              total, so it's correct regardless of the scope filter above.
              ⚠️ GATED ON `contract_rows`, the member-EXCLUDING all-time count, not on
              `contracts` (every tag). A consortium-member-only firm satisfies the latter
              while its all-time money is €0, so this rendered „Най-висок темп при <PM>:
              €0 / мес" for 1,172 companies — a money-per-month tile whose every share is
              0/0, on firms that won nothing on their own. Same rule as plan §3 invariant 7:
              a surface built from the solo money must not render where there is none. */}
          {Number(summary?.contract_rows ?? 0) > 0 && (
            <CabinetTimelineTile
              cabinets={cabinets}
              totalEur={Number(summary?.contracts_eur ?? 0)}
            />
          )}

          {funds && Number(funds.contracted_eur ?? 0) > 0 && (
            <CompanyFundsTile
              eik={eik}
              funds={funds}
              projects={fundProjects}
              cleanContracts={cleanContractNumbers}
              absenceMeaning={cleanDelivery?.absence_meaning ?? null}
            />
          )}

          {/* Sits under the ИСУН money because it qualifies THAT money: how much
              of it was delivered without a correction. Deliberately NOT gated on
              the funds tile's own condition — measured, that would hide 77 of the
              32,420 listed beneficiaries (12 have no `fund_beneficiaries` row at
              all, 65 have one with a zero contracted total), because the two
              registers come from different ИСУН exports. It renders only on a
              present row and never a zero: absence is not a correction (175). */}
          {cleanDelivery && <CompanyCleanDeliveryTile info={cleanDelivery} />}
          {declaredStakes && (
            <CompanyDeclaredStakesTile data={declaredStakes} />
          )}

          {/* NOT gated on the ИСУН tile above: Interreg is a separate corpus,
              and an organisation can have cross-border money with no ИСУН
              projects at all. The tile self-hides on an empty answer. */}
          {eik && <CompanyInterregTile eik={eik} />}

          {company && (
            <div className="flex items-center gap-2 pt-2">
              <Users className="h-5 w-5 text-muted-foreground" />
              <h2 className="text-lg font-semibold">Собственост и връзки</h2>
            </div>
          )}

          {company && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-4 w-4" /> Лица (
                  {num.format(officers.length)})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {officers.length === 0 ? (
                  <div className="text-sm text-muted-foreground">
                    Няма вписани лица.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm [&_td]:px-2 [&_td]:first:pl-0 [&_th]:px-2 [&_th]:first:pl-0">
                      <thead className="text-left text-xs text-muted-foreground">
                        <tr>
                          <th className="py-1">Лице</th>
                          <th className="py-1">Роля</th>
                          <th className="py-1 text-right">Дял</th>
                          <th className="py-1">От</th>
                          <th className="py-1">Статус</th>
                        </tr>
                      </thead>
                      <tbody>
                        {officers.slice(0, OFFICERS_PREVIEW).map((o, i) => (
                          <tr
                            key={`${o.name}-${o.role}-${i}`}
                            className="border-t border-border"
                          >
                            <td className="py-1">
                              <Link
                                to={`/person/${encodeURIComponent(o.name)}`}
                                className="text-accent hover:underline"
                              >
                                {o.name}
                              </Link>
                            </td>
                            <td className="py-1 text-muted-foreground">
                              {trRoleLabel(o.role, t)}
                            </td>
                            <td className="py-1 text-right tabular-nums">
                              {formatOwnerShare(o.share)}
                              {formatOwnerAmount(
                                o.share_eur,
                                o.share_amount,
                                o.share_currency,
                              ) && (
                                <span className="ml-1 text-xs text-muted-foreground/70">
                                  (
                                  {formatOwnerAmount(
                                    o.share_eur,
                                    o.share_amount,
                                    o.share_currency,
                                  )}
                                  )
                                </span>
                              )}
                            </td>
                            <td className="py-1 tabular-nums text-muted-foreground">
                              {day(o.added_at)}
                            </td>
                            <td className="py-1">
                              {o.active ? (
                                <span className="text-emerald-600">
                                  активен
                                </span>
                              ) : (
                                <span className="text-muted-foreground">
                                  бивш · {day(o.erased_at)}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {officers.length > OFFICERS_PREVIEW && (
                  <Link
                    to={`/company/${eik}/officers`}
                    className="mt-3 inline-flex items-center gap-1 text-sm text-accent hover:underline"
                  >
                    Виж всички {num.format(officers.length)} лица{" "}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </CardContent>
            </Card>
          )}

          {/* The registry documents the company announced (ГФО, доклад, декларация,
              устав …), each linking to the registry PDF. Self-hides when nothing is
              indexed — an empty list there is „not indexed", never „filed nothing". */}
          {company && <CompanyFilingsTile eik={eik} />}

          {related && related.length > 0 && (
            <CompanyRelatedTile data={related} />
          )}

          {company && <CompanyPoliticalLinks eik={eik} />}

          {/* The INDIRECT registry arm (migration 200). The block above answers the DIRECT
              question — „is anyone registered at THIS company an office-holder?" — and for a
              company with none, its „Няма лице на публична длъжност…" is honestly true and
              still left МЛГ ЕООД reading as unconnected while it sat one hop from a sitting
              MP through its own sole owner. This is that hop, with the bridge person named so
              the claim is checkable. Self-suppresses when empty or when 200 is not applied. */}
          <OfficeLinksBlock data={officeLinks} indirect />

          {company && <CompanyConnectionCheck eik={eik} />}

          {/* Magistrates who declared this company (ИВСС чл. 175а ЗСВ). Renders
              nothing unless there is a match — sparse by design. */}
          {company && <CompanyMagistratesTile eik={eik} />}

          {company && contracts === 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Building2 className="h-4 w-4" /> Фирмата няма обществени поръчки
              в базата.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
