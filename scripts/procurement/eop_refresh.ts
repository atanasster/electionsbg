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

export type RefreshInput = {
  /** tenders.publication_date (ISO date or datetime). Null → never refreshed. */
  publishedAt: string | null | undefined;
  /** eop_dossier.fetched_at of the stored `details` row. Null → not stored. */
  fetchedAt: string | null | undefined;
  /** ExplicitTenderStatus from the stored details body, if any. */
  explicitStatus?: number | null;
  now?: number;
};

/**
 * True when a stored dossier should be re-fetched: it was fetched while the tender
 * was under SETTLE_MONTHS old, at least MIN_REFETCH_DAYS ago, and the procedure is
 * not cancelled/archived. Anything unparseable answers false — this selects extra
 * work, so the safe failure is to select less of it.
 */
export const isUnsettled = ({
  publishedAt,
  fetchedAt,
  explicitStatus,
  now = Date.now(),
}: RefreshInput): boolean => {
  if (!publishedAt || !fetchedAt) return false;
  const pub = Date.parse(publishedAt);
  const fetched = Date.parse(fetchedAt);
  if (!Number.isFinite(pub) || !Number.isFinite(fetched)) return false;
  if (explicitStatus != null && TERMINAL.has(explicitStatus)) return false;
  if (now - fetched < MIN_REFETCH_DAYS * DAY_MS) return false;
  return fetched - pub < SETTLE_MONTHS * MONTH_MS;
};
