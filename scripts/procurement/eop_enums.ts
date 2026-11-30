// ЦАИС ЕОП enums the dossier loader needs, read from app.eop.bg's main bundle
// (NX1.Model.Enums.*, 2026-11-30). The register serialises them as NUMBERS; store
// the NAME, which is the register's own identifier and reads without a lookup.

/**
 * NX1.Model.Enums.PublicationFormType — the notice form of one publication: the
 * pre-2024 TED standard forms (F01–F25), the national BG forms, and the eForms
 * subtypes (EF4–EF39, E1, E6) that replaced them. 0 („None") is omitted.
 */
export const PUBLICATION_FORM_TYPE: Readonly<Record<number, string>> = {
  1: "F01PriorInformationNotice",
  2: "F02ContractNotice",
  3: "F03ContractAwardNotice",
  4: "F04PeriodicIndicativeNoticeUtilities",
  5: "F05ContractNoticeUtilities",
  6: "F06ContractAwardNoticeUtilities",
  7: "F07QualificationSystemUtilities",
  8: "F08NoticeOnABuyerProfile",
  9: "F09SimplifiedContractNoticeOnADynamicPurchasingSystem",
  10: "F10PublicWorksConcession",
  11: "F11ContractNoticeContractsToBeAwardedByAConcessionaireWhoIsNotAContractingAuthority",
  12: "F12DesignContestNotice",
  13: "F13ResultsOfDesignContest",
  14: "F14NoticeForChangesOrAdditionalInformation",
  15: "F15VoluntaryExAnteTransparencyNotice",
  16: "F16PriorInformationNoticeForContractsInTheFieldOfDefenseAndSecurity",
  17: "F17ContractNoticeForContractsInTheFieldOfDefenseAndSecurity",
  18: "F18ContractAwardNoticeForContractsInTheFieldOfDefenseAndSecurity",
  19: "F19SubcontractNotice",
  20: "F20ModificationNotice",
  21: "F21SocialAndOtherSpecificServicesPublicContracts",
  22: "F22SocialAndOtherSpecificServicesUtilities",
  23: "F23SocialAndOtherSpecificServicesConcessions",
  24: "F24ConcessionNotice",
  25: "F25ConcessionAwardNotice",
  26: "T1PriorInformationNoticeForPublicServiceContract",
  27: "T2InformationNoticeForAwardOfPublicServiceContract",
  28: "BG01InformationOnAContractNoticePublishedInThePbpUnderTheThresholds",
  29: "BG02InformationOnAnAppealRegardingContractNotice",
  30: "BG03NoticeOnFinishedExpiredAwardContract",
  31: "BG04InformationOnPublicSpendOnProceduresBelowTheThresholdsByGroups",
  32: "BG05DecisionForStartingATenderingProcedure",
  33: "BG06AnnouncementToCollectOffers",
  34: "BG07InvitationToCertainPersons",
  35: "BGF02ContractNotice",
  36: "BGF03ContractAwardNotice",
  37: "BGF05ContractNoticeUtilities",
  38: "BGF06ContractAwardNoticeUtilities",
  39: "BGF14DecisionForApprovalOfAmendmentNoticeOrAdditionalInformation",
  40: "BGF20ModificationNotice",
  41: "BG08ContractAwardNoticeAnnouncementToCollectOffers",
  42: "BG09ContractAwardNoticeInvitation",
  43: "EF4",
  44: "EF5",
  45: "EF6",
  46: "EF7",
  47: "EF8",
  48: "EF9",
  49: "EF10",
  50: "EF11",
  51: "EF12",
  52: "EF13",
  53: "EF15",
  54: "EF16",
  55: "EF17",
  56: "EF18",
  57: "EF20",
  58: "EF21",
  59: "EF22",
  60: "EF23",
  61: "EF24",
  62: "EF25",
  63: "EF26",
  64: "EF27",
  65: "EF29",
  66: "EF30",
  67: "EF31",
  68: "EF33",
  69: "EF34",
  70: "EF36",
  71: "EF37",
  72: "EF38",
  73: "EF39",
  74: "BGEF16",
  75: "BGEF17",
  76: "BGEF29",
  77: "BGEF30",
  78: "BGEF38",
  79: "BGEF39",
  80: "E1",
  81: "E6",
  82: "GeneralInformationOnCleanVehicles",
};

/**
 * The form name for a stored `PublicationFormType`. A code missing from the map
 * (a form the register added after the bundle was read) stays visible as
 * `code:<n>` rather than becoming NULL, which would read as "no form".
 * 0 and anything not an integer are NULL: the register stated no form.
 */
export const publicationFormType = (v: unknown): string | null => {
  if (typeof v === "string") return v.trim() || null; // tolerate a legacy string
  if (typeof v !== "number" || !Number.isInteger(v) || v <= 0) return null;
  return PUBLICATION_FORM_TYPE[v] ?? `code:${v}`;
};
