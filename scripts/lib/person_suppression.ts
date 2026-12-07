// TypeScript entry to functions/person_suppression.js — the one list of people removed from
// the site on request (GDPR art. 17 / 21). See that file's header for what an entry holds
// and why it stores only hashes.
//
// Every writer that can put a declarant back on the site asks this module:
//   - the three register ingests (officials, municipal officials, MPs) and the register
//     listing snapshot (obligations.ts) skip their filings,
//   - load_declarations_pg.ts skips them when reading the shards,
//   - emit_prerender_slugs.ts keeps their slug out of the prerender set and the sitemap.
// The `db` function answers 410 for a removed URL from the same JSON.

// Default import, not named: the CJS module builds its exports with a spread, which Node's
// ESM interop cannot see as named exports.
import suppression from "../../functions/person_suppression.js";

export const {
  isSuppressedFiling,
  isSuppressedSlug,
  suppressedGuidHashes,
  suppressedSlugHashes,
} = suppression;
