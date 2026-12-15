// When is a stored ЦАИС dossier worth fetching again? The rule behind
// `ingest_eop_dossier.ts --refresh-open`.
//
// ⚠️ NOT "once the offer phase has ended". The original dossier plan assumed a row
// past `offer_phase_end` was immutable; measured, it is not. The AWARD TRAIL — the
// протоколи and решения in `announcements`, the contracts in `contract_items`, their
// exports — is by definition written after the offer phase, and it lands for months.
// Measured 2026-11-30 by re-fetching 192 tenders stored ~3.5 months earlier, token
// fields (Version, Guid, Id, ModifiedDate) ignored, by the tender's age when fetched:
//
//   age at fetch   any real change   award trail changed
//   0–6 months          25/25              23/25
//   6–12                10/25               7/25
//   18–24               11/27               8/27
//   24–36                5/25               4/25
//   36+                  7/90               3/90
//
// So the discriminator is the tender's AGE AT ITS LAST FETCH, and the rule retires
// itself: a refresh stamps a new `fetched_at`, so a tender stops qualifying once it
// has been fetched at 24+ months old. Status cannot do this job alone —
// ExplicitTenderStatus 0 („None") is 79% of the corpus and covers live and finished
// procedures alike — but a CANCELLED or ARCHIVED procedure is terminal and is never
// re-fetched.
//
// ⚠️ THE 90-DAY CADENCE ALONE LEAVES A HOLE AT THE MOMENT THAT MATTERS MOST. A tender
// is typically crawled while its offer phase is still open — the day it is published
// — and the opening, the протоколи, the award decision and the contract all land in
// the weeks AFTER. Under MIN_REFETCH_DAYS alone a tender crawled the day before its
// deadline is next looked at three months later, so a live award is invisible for a
// quarter. Measured on 00640-2026-0051 (СУ / INSAIT servers, €7.5m): fetched
// 2026-11-30, offers due 2026-12-10, earliest refresh 2027-02-28.
//
// So there is a SECOND, faster lane — AWARD_PENDING: the offer phase has ended within
// AWARD_WATCH_DAYS, the stored dossier holds no contract yet, and the stored copy
// either predates the offer deadline (re-fetch at once: it cannot contain the
// opening) or is AWARD_REFETCH_DAYS old. It retires itself the same way the slow lane
// does: a stored contract, or the window closing, drops the tender out.

/** NX1.Model.Enums.ExplicitTenderStatus, read from app.eop.bg's main bundle. */
export const ExplicitTenderStatus = {
  None: 0,
  Paused: 1,
  Resumed: 2,
  Canceled: 3,
  Activated: 4,
  Archived: 5,
  Unarchived: 6,
} as const;

const TERMINAL = new Set<number>([
  ExplicitTenderStatus.Canceled,
  ExplicitTenderStatus.Archived,
]);

/** A dossier fetched while the tender was younger than this may still be moving. */
export const SETTLE_MONTHS = 24;
/**
 * …but not more often than this. 90 days is the interval the table above was
 * measured over (~3.5 months), so it is the one cadence whose yield is known. It is
 * also what keeps the steady state affordable: every tender younger than
 * SETTLE_MONTHS qualifies (~46k at today's volume), i.e. ~15k re-fetches a month at
 * 90 days against ~46k at 30.
 */
export const MIN_REFETCH_DAYS = 90;

const DAY_MS = 86_400_000;
const MONTH_MS = 30.44 * DAY_MS;

/** The award-pending lane watches a tender for this long after its offer deadline.
 *  Measured 2026-12-15 over the dossiers in local Postgres: of tenders whose offer
 *  phase ended 0–30 / 30–90 / 90–180 / 180–270 days ago, 1% / 19% / 46% / 51% hold a
 *  contract — the curve flattens after ~6 months, and a tender still contract-less
 *  then is mostly one that never gets one in the dossier (lot-level or cancelled),
 *  which the slow lane still covers at its own cadence. */
export const AWARD_WATCH_DAYS = 180;
/** …re-fetched weekly. ~6.9k tenders sit in the window at today's volume, so ~1k
 *  re-fetches a night, ~6k calls, ~11 min at the crawl's measured 9 req/s. */
export const AWARD_REFETCH_DAYS = 7;

export type RefreshReason = "award-pending" | "unsettled";

export type RefreshInput = {
  /** tenders.publication_date (ISO date or datetime). Null → never refreshed. */
  publishedAt: string | null | undefined;
  /** eop_dossier.fetched_at of the stored `details` row. Null → not stored. */
  fetchedAt: string | null | undefined;
  /** ExplicitTenderStatus from the stored details body, if any. */
  explicitStatus?: number | null;
  /** tenders.is_cancelled — terminal, like a Canceled ExplicitTenderStatus. */
  cancelled?: boolean | null;
  /** OfferPhaseEndDate of the STORED details (tender_dossier.offer_phase_end). */
  offerPhaseEnd?: string | null;
  /** Whether the stored dossier holds a contract. Null/undefined = unknown, and the
   *  award-pending lane never selects on an unknown. */
  hasContract?: boolean | null;
  now?: number;
};

/**
 * Why a stored dossier should be re-fetched, or null. Anything unparseable answers
 * null for the lane it feeds — this selects extra work, so the safe failure is to
 * select less of it.
 *
 *   award-pending  offer phase ended < AWARD_WATCH_DAYS ago, no stored contract, and
 *                  the stored copy predates the deadline or is AWARD_REFETCH_DAYS old
 *   unsettled      fetched while under SETTLE_MONTHS old, MIN_REFETCH_DAYS ago
 *
 * Cancelled/archived procedures are terminal for both.
 */
export const refreshReason = ({
  publishedAt,
  fetchedAt,
  explicitStatus,
  cancelled,
  offerPhaseEnd,
  hasContract,
  now = Date.now(),
}: RefreshInput): RefreshReason | null => {
  if (!fetchedAt) return null;
  const fetched = Date.parse(fetchedAt);
  if (!Number.isFinite(fetched)) return null;
  if (explicitStatus != null && TERMINAL.has(explicitStatus)) return null;
  if (cancelled === true) return null;

  if (offerPhaseEnd && hasContract === false) {
    const end = Date.parse(offerPhaseEnd);
    if (
      Number.isFinite(end) &&
      end <= now &&
      now - end < AWARD_WATCH_DAYS * DAY_MS &&
      (fetched < end || now - fetched >= AWARD_REFETCH_DAYS * DAY_MS)
    )
      return "award-pending";
  }

  if (!publishedAt) return null;
  const pub = Date.parse(publishedAt);
  if (!Number.isFinite(pub)) return null;
  if (now - fetched < MIN_REFETCH_DAYS * DAY_MS) return null;
  return fetched - pub < SETTLE_MONTHS * MONTH_MS ? "unsettled" : null;
};

/** True when either lane selects the tender (see refreshReason). */
export const isUnsettled = (input: RefreshInput): boolean =>
  refreshReason(input) !== null;
