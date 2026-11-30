import type { WatchSource } from "../types";
import { parliamentMps } from "./parliament_mps";
import { parliamentVotes } from "./parliament_votes";
import { wikiPolls } from "./wiki_polls";
import { pollsTrend } from "./polls_trend";
import { pollsAlphaResearch } from "./polls_alpha_research";
import { pollsMarketLinks } from "./polls_market_links";
import { pollsSovaHarris } from "./polls_sova_harris";
import { pollsMyara } from "./polls_myara";
import { pollsGlobalMetrics } from "./polls_global_metrics";
import { pollsGallup } from "./polls_gallup";
import { pollsPress } from "./polls_press";
import { wikiGovernments } from "./wiki_governments";
import { cprsRegister } from "./cprs_register";
import { cacbgDeclarations } from "./cacbg_declarations";
import { cacbgOfficials } from "./cacbg_officials";
import { cacbgLocal } from "./cacbg_local";
import { egovCommerce } from "./egov_commerce";
import { egovProcurement } from "./egov_procurement";
import { eopProcurement } from "./eop_procurement";
import { tenderDocumentRoute } from "./tender_document_route";
import { adfiInspections } from "./adfi_inspections";
import { aopExperts } from "./aop_experts";
import { isunCleanDelivery } from "./isun_clean_delivery";
import { aopDebarred } from "./aop_debarred";
import { ofacSanctions } from "./ofac_sanctions";
import { comdosDs } from "./comdos_ds";
import { zdoiPitay } from "./zdoi_pitay";
import { regulatorRosters } from "./regulator_rosters";
import { personLinkOverrides } from "./person_link_overrides";
import { rnflInsolvency } from "./rnfl_insolvency";
import { kzkAppeals } from "./kzk_appeals";
import { kzkDecisions } from "./kzk_decisions";
import { monRiRegister } from "./mon_ri_register";
import { isunEuFunds } from "./isun_eu_funds";
import { isunEuFundsProjects } from "./isun_eu_funds_projects";
import { keepEuInterreg } from "./keep_eu_interreg";
import { dfzSubsidies } from "./dfz_subsidies";
// The OPEN-CALLS half of both registers — what a reader can still apply to, as opposed to the
// awarded/paid corpora the three sources above watch.
import { interregCalls } from "./interreg_calls";
import { ahuCalls } from "./ahu_calls";
import { isunProcedures } from "./isun_procedures";
import { sp2023Indicative } from "./sp2023_indicative";
import { egovBudgetExecution } from "./egov_budget_execution";
import { egovMunicipalExecution } from "./egov_municipal_execution";
import { municipalFiscalDue } from "./municipal_fiscal_due";
import { ministryExecutionReports } from "./ministry_execution_reports";
import { iisdaDoklad } from "./iisda_doklad";
import { iisdaServices } from "./iisda_services";
import { eurostatEgov } from "./eurostat_egov";
import { eurostatDigitalSkills } from "./eurostat_digital_skills";
import { eurostat } from "./eurostat";
import { eurostatPolicy } from "./eurostat_policy";
import { policyBaselineLocal } from "./policy_baseline_local";
import { eurostatRegional } from "./eurostat_regional";
import { eurostatRail } from "./eurostat_rail";
import { eurostatEnv } from "./eurostat_env";
import { nsiRegional } from "./nsi_regional";
import { ecBudgetPerMs } from "./ec_budget_per_ms";
import { ecFts } from "./ec_fts";
import { bnbAuctions } from "./bnb_auctions";
import { bnbFdi } from "./bnb_fdi";
import { minfinMreports } from "./minfin_mreports";
import { minfinEurobond } from "./minfin_eurobond";
import { minfinProgramOtchet } from "./minfin_program_otchet";
import { mfaProgramOtchet } from "./mfa_program_otchet";
import { budgetLaw } from "./budget_law";
import { indicatorsAz } from "./indicators_az";
import { indicatorsMonDzi } from "./indicators_mon_dzi";
import { indicatorsMonNvo } from "./indicators_mon_nvo";
import { indicatorsNsiPop } from "./indicators_nsi_pop";
import { indicatorsNsiVital } from "./indicators_nsi_vital";
import { nsiLanduse } from "./nsi_landuse";
import { nsiWaterStats } from "./nsi_water_stats";
import { grao } from "./grao";
import { smetnaPalata } from "./smetna_palata";
import { financingReports } from "./financing_reports";
import { erikCampaignFinancing } from "./erik_campaign_financing";
import { tedBg } from "./ted_bg";
import { transparencyCpi } from "./transparency_cpi";
import { worldbankWgi } from "./worldbank_wgi";
import { eurobarometer } from "./eurobarometer";
import { customsRevenue } from "./customs_revenue";
import { customsExciseRegister } from "./customs_excise_register";
import { napAnnual } from "./nap_annual";
import { nssiB1 } from "./nssi_b1";
import { nssiYearbook } from "./nssi_yearbook";
import { kfnPensions } from "./kfn_pensions";
import { dvInvestmentAnnex } from "./dv_investment_annex";
import { dvLaws } from "./dv_laws";
import { capitalPrograms } from "./capital_programs";
import { ipop } from "./ipop";
import { bgpostPostcodes } from "./bgpost_postcodes";
import { cikResults } from "./cik_results";
import { cikPresidential } from "./cik_presidential";
import { iisdaMayors } from "./iisda_mayors";
import { iaosAirQuality } from "./iaos_air_quality";
import { tiBgLisi } from "./ti_bg_lisi";
import { vssCourtStatistics } from "./vss_court_statistics";
import { ivssDeclarations } from "./ivss_declarations";
import { natoDefexp } from "./nato_defexp";
import { modDefenseReport } from "./mod_defense_report";
import { moeArmsExports } from "./moe_arms_exports";
import { aspBenefits } from "./asp_benefits";
import { gitInspections } from "./git_inspections";
import { eurostatRoadSafety } from "./eurostat_road_safety";
import { emberGeneration } from "./ember_generation";
import { eurostatEnergyPrices } from "./eurostat_energy_prices";
import { eurostatFoodPli } from "./eurostat_food_pli";
import { ecOilBulletin } from "./ec_oil_bulletin";
import { eurostatTourism } from "./eurostat_tourism";
import { eurostatTourismAnnual } from "./eurostat_tourism_annual";
import { councilMinutes } from "./council_minutes";
import { ipiLocalTaxes } from "./ipi_local_taxes";
import { municipalNaredba } from "./municipal_naredba";
import { kzpPrices } from "./kzp_prices";
import { nzokHospitalBmp } from "./nzok_hospital_bmp";
import { nzokDrugUnitPrices } from "./nzok_drug_unit_prices";
import { mhEeofQuarterly } from "./mh_eeof_quarterly";
import { nzokDrugQuarterly } from "./nzok_drug_quarterly";
import { nzokExecutionB1 } from "./nzok_execution_b1";
import { nzokActivities } from "./nzok_activities";
import { nzokNrdTariffs } from "./nzok_nrd_tariffs";
import { mcDkiRegister } from "./mc_dki_register";
import { nfcFilmRegister } from "./nfc_film_register";
import { ncfGrantResults } from "./ncf_grant_results";
import { nfcCommissions } from "./nfc_commissions";
import { procurementScopeWindows } from "./procurement_scope_windows";
import {
  euTaxRates,
  euExciseRates,
  euAlcoholExcise,
  oecdPitParams,
  oecdFamilyLeave,
  natoDefence,
  ecForecastBg,
} from "./eu_policy_anchors";
import {
  nsiEdp,
  ecVatGap,
  imfWeoBg,
  fiscalCouncilBg,
  apiRoadCharges,
} from "./fiscal_anchors";

import { VACCINE_SOURCES } from "./vaccines";

// `cik` (news/decisions index) is still intentionally omitted — see ./cik.ts
// header. The new `cik_results` source below uses the Playwright bypass
// helper at scripts/parsers_local/cik_fetch.ts; once that proves itself we
// can flip `cik` over to the same helper.
export const SOURCES: WatchSource[] = [
  adfiInspections,
  aopExperts,
  isunCleanDelivery,
  parliamentVotes, // listed first — primary deliverable per PRD
  parliamentMps,
  ofacSanctions, // person-layer sanctions facet (→ update-persons)
  comdosDs, // person-layer ДС/COMDOS facet (→ update-persons)
  regulatorRosters, // person-layer regulator facet (→ update-persons)
  personLinkOverrides, // committed adjudications changed (→ update-persons)
  zdoiPitay, // ЗДОИ requests on pitay.government.bg (→ update-zdoi)
  rnflInsolvency, // РНФЛ личен фалит (→ NO skill — operator reads docs/plans/rnfl-insolvency-v1.md)
  mcDkiRegister,
  nfcFilmRegister,
  ncfGrantResults,
  nfcCommissions,
  wikiPolls, // cross-check only (decision 1) — the eight below are the primary sources
  pollsTrend,
  pollsAlphaResearch,
  pollsMarketLinks,
  pollsSovaHarris,
  pollsMyara,
  pollsGlobalMetrics,
  pollsGallup,
  pollsPress,
  wikiGovernments,
  cprsRegister,
  cacbgDeclarations,
  cacbgOfficials,
  cacbgLocal,
  smetnaPalata,
  financingReports,
  erikCampaignFinancing,
  egovCommerce,
  bgpostPostcodes,
  egovProcurement,
  eopProcurement,
  tenderDocumentRoute,
  aopDebarred,
  kzkAppeals,
  kzkDecisions,
  monRiRegister,
  isunEuFunds,
  isunEuFundsProjects,
  keepEuInterreg,
  dfzSubsidies,
  interregCalls,
  ahuCalls,
  isunProcedures,
  sp2023Indicative,
  egovBudgetExecution,
  egovMunicipalExecution,
  ministryExecutionReports,
  iisdaDoklad,
  iisdaServices,
  eurostatEgov,
  eurostatDigitalSkills,
  customsRevenue,
  customsExciseRegister,
  napAnnual,
  nssiB1,
  nssiYearbook,
  kfnPensions,
  dvInvestmentAnnex,
  dvLaws,
  capitalPrograms,
  ipop,
  eurostat,
  eurostatPolicy,
  eurostatEnergyPrices,
  eurostatTourism,
  eurostatTourismAnnual,
  emberGeneration,
  policyBaselineLocal,
  euTaxRates,
  euExciseRates,
  euAlcoholExcise,
  oecdPitParams,
  oecdFamilyLeave,
  natoDefence,
  ecForecastBg,
  nsiEdp,
  ecVatGap,
  imfWeoBg,
  fiscalCouncilBg,
  apiRoadCharges,
  eurostatRegional,
  eurostatRail,
  eurostatEnv,
  nsiRegional,
  ecBudgetPerMs,
  ecFts,
  bnbAuctions,
  bnbFdi,
  minfinMreports,
  minfinEurobond,
  minfinProgramOtchet,
  mfaProgramOtchet,
  budgetLaw,
  indicatorsAz,
  indicatorsMonDzi,
  indicatorsMonNvo,
  indicatorsNsiPop,
  indicatorsNsiVital,
  nsiLanduse,
  nsiWaterStats,
  grao,
  tedBg,
  transparencyCpi,
  worldbankWgi,
  eurobarometer,
  cikResults,
  cikPresidential,
  iisdaMayors,
  iaosAirQuality,
  tiBgLisi,
  vssCourtStatistics,
  ivssDeclarations,
  councilMinutes,
  ipiLocalTaxes,
  municipalNaredba,
  kzpPrices,
  ecOilBulletin,
  eurostatFoodPli,
  nzokHospitalBmp,
  nzokDrugUnitPrices,
  mhEeofQuarterly,
  nzokDrugQuarterly,
  nzokExecutionB1,
  nzokActivities,
  nzokNrdTariffs,
  natoDefexp,
  modDefenseReport,
  moeArmsExports,
  aspBenefits,
  gitInspections,
  eurostatRoadSafety,
  municipalFiscalDue,
  procurementScopeWindows,
  ...VACCINE_SOURCES,
];
