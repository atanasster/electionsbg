// Which municipalities may scrape at the same time.
//
// scrape.ts runs municipalities concurrently (docs/plans/nightly-speed-v1.md
// B8) and keys its pool on the upstream each one hammers, so no host sees more
// than one município's crawl at once. Most councils have a host of their own,
// but four parsers discover protocols through the Wayback CDX API — and
// web.archive.org already 429s this IP at the serial request rate
// (lib/fetch.ts, the process-wide cooldown). Those four share ONE key, so they
// still run one after another. `pool_keys.test.ts` derives the set from the
// parsers' own imports, so a fifth Wayback parser cannot slip in unkeyed.

export const WAYBACK_KEY = "web.archive.org";

export const WAYBACK_MUNIS: ReadonlySet<string> = new Set([
  "DOB28",
  "GAB05",
  "HKV34",
  "SZR12",
]);

export const poolKey = (key: string, indexUrl: string | undefined): string => {
  if (WAYBACK_MUNIS.has(key)) return WAYBACK_KEY;
  try {
    return new URL(indexUrl ?? "").hostname || `muni:${key}`;
  } catch {
    return `muni:${key}`;
  }
};
