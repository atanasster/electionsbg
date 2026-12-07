// People who asked to be removed from the site (GDPR art. 17 / art. 21), and the three
// questions every writer and server asks about them.
//
// The list is ./person_suppressions.json. It lives in functions/ because the `db` function
// deploys only this directory and has to answer 410 for a removed profile; the ingest
// scripts import it from here through scripts/lib/person_suppression.ts.
//
// WHAT AN ENTRY HOLDS, AND WHY ONLY HASHES. The repository is public, so a list of names
// would publish exactly what the person asked us to stop publishing — and so would a plain
// register id, which anyone can look up in the register. An entry keeps only SHA-256s:
//   - registerGuidSha256 — of the Сметна палата register's per-person id (the upper-case
//     GUID that fronts every `<GUID><seq>.xml` filing). The source register still lists the
//     person, so this is what stops the next ingest from bringing them back.
//   - slugSha256 — of each /person slug they were served under, so the removed URL can
//     answer 410 without the slug (which spells the name) being stored.
// Never put a name, slug, GUID or filename in this file, a test, or a commit message.
// To add someone: `printf %s '<GUID>' | shasum -a 256` (GUID upper-case) and the same for
// each slug.
//
// A deletion alone does not hold: data/officials is additive across runs and the person
// layer is rebuilt from it. Add an entry here FIRST, then run
// `pnpm exec tsx scripts/person/suppress_files.ts --apply` and
// `scripts/person/suppress_db.ts --apply` (per database) to remove what is already stored.

// Not `require("crypto")`: vite.config.ts loads this file (through person_redirect.js and
// vite/db-api.ts) inside an ESM bundle, where a CommonJS require of a builtin throws
// „Dynamic require of "crypto" is not supported" and the whole build fails.
// process.getBuiltinModule (Node ≥ 22.3) is not a require, so the bundler leaves it alone.
const crypto = process.getBuiltinModule("node:crypto");
const { entries } = require("./person_suppressions.json");

const GUID_RE =
  /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\d*\.xml$/i;

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

/** Build the matchers over a list of entries. Exported so tests can use a synthetic list
 *  rather than a real person's hashes. */
const makeSuppression = (list) => {
  const guidHashes = new Set(list.flatMap((e) => e.registerGuidSha256 || []));
  const slugHashes = new Set(list.flatMap((e) => e.slugSha256 || []));
  return {
    /** True when a register filename or source URL belongs to a removed person. Matches
     *  the GUID with or without its filing-sequence suffix: wider than `personGuid()` on
     *  purpose, because withholding a filing we should have kept is the safe direction. */
    isSuppressedFiling: (xmlFileOrUrl) => {
      const m = GUID_RE.exec(String(xmlFileOrUrl || "").trim());
      return !!m && guidHashes.has(sha256(m[1].toUpperCase()));
    },
    /** True when a /person slug was removed on request. */
    isSuppressedSlug: (slug) =>
      slugHashes.size > 0 && slugHashes.has(sha256(String(slug || ""))),
    suppressedSlugHashes: () => [...slugHashes],
    suppressedGuidHashes: () => [...guidHashes],
  };
};

module.exports = { ...makeSuppression(entries), makeSuppression, sha256 };
