// How load_tender_dossier_pg.ts cuts its publish into transactions.
//
// A FULL load walks every tenderId in fixed chunks. An INCREMENTAL load walks only
// the tenders the crawl touched since the target database's last load — but those
// are not contiguous: the newest tenders cluster at the top of the id space while
// `--refresh-open` re-fetches are scattered across the last 24 months of ids. One
// slice per changed tender would cost one transaction (five stage merges) each,
// which through the Cloud SQL proxy is seconds apiece; one slice over the whole span
// would re-read every unchanged tender in between.
//
// So a slice ABSORBS a gap of unchanged tenders up to `maxGap`. Re-reading an
// unchanged tender is a few milliseconds of SQLite and writes nothing (the merge
// only touches rows whose payload differs), while a new slice is a round of DDL and
// COPYs. Every tender inside a slice's range is part of its scope — an absorbed
// unchanged tender is re-published identically, never left half-scoped.

export interface PlannedSlice {
  /** Half-open tenderId window `(after, upTo]` read from the store. */
  after: number;
  upTo: number;
  /** Every in-scope tenderId inside the window, ascending. */
  ids: number[];
}

export interface SlicePlanOptions {
  /** Cap on tenders per slice — the Cloud SQL temp_file_limit bound. */
  maxTenders?: number;
  /** Largest run of unchanged tenders one slice will read through. */
  maxGap?: number;
}

export const SLICE_TENDERS = 5_000;
export const SLICE_MAX_GAP = 2_000;

/**
 * Plan the slices over `all` (every in-scope tenderId, ascending). `include` null
 * means a full load; otherwise only windows covering an included id are planned,
 * and ids in `include` that are not in `all` are ignored (a lot stub has no УНП and
 * no row to publish).
 */
export const planSlices = (
  all: readonly number[],
  include: ReadonlySet<number> | null,
  { maxTenders = SLICE_TENDERS, maxGap = SLICE_MAX_GAP }: SlicePlanOptions = {},
): PlannedSlice[] => {
  if (!Number.isInteger(maxTenders) || maxTenders < 1)
    throw new Error(`planSlices: maxTenders must be ≥ 1, got ${maxTenders}`);
  if (!Number.isInteger(maxGap) || maxGap < 0)
    throw new Error(`planSlices: maxGap must be ≥ 0, got ${maxGap}`);
  for (let i = 1; i < all.length; i++)
    if (all[i] <= all[i - 1])
      // An unsorted list would make (after, upTo] windows overlap or skip ids.
      throw new Error(`planSlices: ids must be strictly ascending at ${i}`);

  const windows: [number, number][] = [];
  if (!include) {
    for (let i = 0; i < all.length; i += maxTenders)
      windows.push([i, Math.min(i + maxTenders, all.length) - 1]);
  } else {
    let cur: [number, number] | null = null;
    for (let i = 0; i < all.length; i++) {
      if (!include.has(all[i])) continue;
      if (cur && i - cur[1] - 1 <= maxGap && i - cur[0] + 1 <= maxTenders)
        cur[1] = i;
      else {
        if (cur) windows.push(cur);
        cur = [i, i];
      }
    }
    if (cur) windows.push(cur);
  }
  return windows.map(([s, e]) => ({
    after: s === 0 ? -1 : all[s - 1],
    upTo: all[e],
    ids: all.slice(s, e + 1),
  }));
};
