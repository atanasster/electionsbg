// Municipal officials declaration pipeline. Scrapes register.cacbg.bg for the
// local-government tier — mayors, deputy-mayors, municipal-council chairs,
// municipal councillors and chief architects — parses each declaration XML
// with the shared parser, and writes per-official files plus a roster index
// under data/officials/municipal/.
//
// Kept separate from ./index.ts (the executive officials ingest): the volume
// is ~6,400/year vs ~440, and these declarations carry no party affiliation,
// so they land in their own scope and do NOT feed the /officials/assets
// ranking page. The output is staged for the cross-MP connections graph.
//
// CLI:
//   tsx scripts/officials/municipal.ts                # newest published year
//   tsx scripts/officials/municipal.ts --year 2024    # pin an earlier year
//   tsx scripts/officials/municipal.ts --limit 20     # cap declarations (debug)
//   tsx scripts/officials/municipal.ts --dry-run      # no writes
//   tsx scripts/officials/municipal.ts --name "Манолов" # debug: name filter

import { isSuppressedFiling } from "../lib/person_suppression";
import path from "path";
import { load } from "cheerio";
import {
  command,
  run,
  optional,
  option,
  string,
  number,
  flag,
  boolean,
} from "cmd-ts";
import type {
  MunicipalIndexEntry,
  MunicipalIndexFile,
  MunicipalOfficialRole,
  OfficialDeclaration,
} from "../../src/data/dataTypes";
import {
  parseDeclarationXml,
  reportAutoCorrections,
  unknownRootTally,
} from "../declarations/parse_declaration";
import { latestRegisterYear } from "../lib/cacbg_register";
import {
  ROOT,
  REGISTER_BASE,
  sleep,
  canonicalDeclarantName,
  normalize,
  officialSlug,
  fetchText,
  fetchDeclaration,
  writeJson,
  readJsonOr,
} from "./shared";
import { mergeIndexEntries, mergeYears } from "./merge";
import { aliasedDeclarantName } from "./declarant_aliases";
import { personGuid } from "./slug_identity";
import {
  emitShards,
  currentBench,
  logCarriedMayors,
} from "./build_municipal_shards";
import { decorateCandidateLinks, assertCanDecorate } from "./candidate_links";
import {
  reconcileRole,
  mapRole,
  municipalSlugDisambiguator,
  countRoles,
} from "./role_reconcile";
import { MUNICIPAL_CATEGORY_SUBSTRING } from "../watch/sources/cacbg_local";

const OUT_DIR = path.join(ROOT, "data", "officials", "municipal");
const DECL_DIR = path.join(OUT_DIR, "declarations");

// Every municipal-tier category label in list.xml begins with "Кметове"; no
// executive or MP category contains that token. Shared with the watcher and
// the coverage report so the three cannot drift apart.
const CATEGORY_TOKEN = MUNICIPAL_CATEGORY_SUBSTRING;

type MunicipalEntry = {
  declarantName: string;
  municipality: string;
  roleRaw: string;
  role: MunicipalOfficialRole;
  xmlFile: string;
  year: number;
  sourceUrl: string;
};

const fetchMunicipalListing = async (
  year: number,
): Promise<MunicipalEntry[]> => {
  const url = `${REGISTER_BASE}/${year}/list.xml`;
  const xml = await fetchText(url);
  const $ = load(xml, { xmlMode: true });
  const out: MunicipalEntry[] = [];
  $("Category").each((_, cat) => {
    const categoryRaw = $(cat).attr("Name") || "";
    if (!categoryRaw.includes(CATEGORY_TOKEN)) return;
    $(cat)
      .find("Institution")
      .each((__, inst) => {
        const municipality = ($(inst).attr("Name") || "").trim();
        $(inst)
          .find("Person")
          .each((___, person) => {
            const name = $(person).find("> Name").first().text().trim();
            const roleRaw = $(person)
              .find("Position > Name")
              .first()
              .text()
              .trim();
            // A Person can carry several Declaration nodes — annual + exit +
            // correction. Keep them all; per-slug dedupe picks the latest.
            $(person)
              .find("Position > Declaration")
              .each((____, decl) => {
                const xmlFile = $(decl).find("xmlFile").first().text().trim();
                // NOT gated on <Sent>. The flag is a register processing state,
                // not "no declaration to fetch": non-True rows return complete,
                // non-duplicate filings, and requiring True discarded 3,614 of
                // them. Full evidence in scripts/lib/cacbg_register.ts above
                // extractDeclarationXmlFiles, which the watcher walks in
                // lockstep with this listing.
                if (!name || !xmlFile) return;
                out.push({
                  declarantName: name,
                  municipality,
                  roleRaw,
                  role: mapRole(roleRaw),
                  xmlFile,
                  year,
                  sourceUrl: `${REGISTER_BASE}/${year}/${xmlFile}`,
                });
              });
          });
      });
  });
  return out;
};

const cmd = command({
  name: "municipal",
  description:
    "Scrape register.cacbg.bg for municipal officials (mayors, deputy-mayors, council chairs, councillors, chief architects) and write per-official declaration JSON + a roster index.",
  args: {
    year: option({
      type: optional(number),
      long: "year",
      description:
        "Single declaration year to ingest (default: newest published on the register)",
    }),
    limit: option({
      type: optional(number),
      long: "limit",
      description: "Cap total declarations processed (debug)",
    }),
    name: option({
      type: optional(string),
      long: "name",
      description: "Substring filter on declarant name (debug)",
    }),
    dryRun: flag({
      type: boolean,
      long: "dry-run",
      description: "Parse only; do not write any output files",
    }),
  },
  handler: async ({ year, limit, name, dryRun }) => {
    // Default to whatever the register root currently advertises rather than a
    // pinned constant, so a new cycle is picked up without a code change. The
    // cacbg_local watcher resolves the year the same way.
    const targetYear = year ?? (await latestRegisterYear(fetchText));
    const cap = limit ?? Infinity;
    const filter = name ? normalize(name) : null;

    console.log(`→ municipal: fetching ${targetYear} list…`);
    const entries = await fetchMunicipalListing(targetYear);
    if (entries.length === 0) {
      throw new Error(
        `municipal list.xml yielded zero entries for the "${CATEGORY_TOKEN}" category — upstream schema may have changed`,
      );
    }
    console.log(`  ${entries.length} declaration(s) in the municipal tier`);

    const declsBySlug = new Map<string, OfficialDeclaration[]>();
    const indexBySlug = new Map<string, MunicipalIndexEntry>();
    // The `filedAt` of the filing each index row was taken from — the same-year tie-break
    // below needs it, and `MunicipalIndexEntry` does not carry it.
    const priorFiledAtBySlug = new Map<string, string>();
    const parseFailures: string[] = [];
    let processed = 0;
    let missing = 0;

    for (const entry of entries) {
      if (processed >= cap) break;
      // Removed on request (GDPR art. 17/21) — see functions/person_suppression.js.
      if (isSuppressedFiling(entry.xmlFile)) continue;
      const norm = normalize(entry.declarantName);
      if (filter && !norm.includes(filter)) continue;

      const { xml, fromCache } = await fetchDeclaration(
        entry.year,
        entry.xmlFile,
        entry.sourceUrl,
      );
      // list.xml sometimes references a declaration whose file is gone. Skip
      // it rather than abandoning the run; the tolerance check after the loop
      // still fails loud if the rot is widespread.
      if (xml == null) {
        missing++;
        console.warn(`  [missing] ${entry.declarantName} — ${entry.sourceUrl}`);
        continue;
      }
      // One spelling per register person — see ./declarant_aliases.ts. The
      // municipal tree has no forked declarant today (it is effectively
      // single-year, so it has not crossed the register's 2023→2024 re-spelling
      // yet), but the GUID space is shared with the executive tier: 537 people
      // file in both, and an alias added for one must hold for the other.
      const declarantName = aliasedDeclarantName(
        personGuid(entry.xmlFile),
        entry.declarantName,
      );
      // Slug disambiguator = municipality + role, so two people with the same
      // legal name in one municipality (or one person across two roles) do
      // not collide. Same person's multiple declarations share a slug.
      //
      // ⚠️ THE LISTING ROLE, NEVER THE RECONCILED ONE. This disambiguator is an IDENTITY key
      // — it separates two same-named people in one município — not a claim about the job.
      // Feeding a corrected role in would move the person's /person URL and orphan their
      // declaration file the first time the register relabelled someone. See
      // ./role_reconcile.ts.
      const slug = officialSlug(
        declarantName,
        municipalSlugDisambiguator({
          municipality: entry.municipality,
          roleRaw: entry.roleRaw,
        }),
      );
      try {
        const parsed = parseDeclarationXml({
          xml,
          mpId: 0,
          institution: entry.municipality,
          sourceUrl: entry.sourceUrl,
        });
        const decl: OfficialDeclaration = {
          slug,
          declarantName: parsed.declarantName,
          institution: entry.municipality,
          positionTitle: entry.roleRaw || null,
          declarationYear: parsed.declarationYear,
          fiscalYear: parsed.fiscalYear,
          declarationType: parsed.declarationType,
          filedAt: parsed.filedAt,
          entryNumber: parsed.entryNumber,
          controlHash: parsed.controlHash,
          sourceUrl: parsed.sourceUrl,
          ownershipStakes: parsed.ownershipStakes,
          income: parsed.income,
          assets: parsed.assets,
          // Prior-year disposals and third-party-paid expenses. Easy to forget
          // here precisely because this object is assembled field by field
          // rather than spread — which is how it was missed the first time,
          // leaving the whole officials corpus without events while the MP leg
          // (which passes the parse result straight through) had them.
          events: parsed.events,
        };
        const arr = declsBySlug.get(slug) ?? [];
        arr.push(decl);
        declsBySlug.set(slug, arr);

        // ⚠️ WHICH FILING STATES THE TRUTH, when a person has several. A `Person` node
        // routinely carries an annual, an exit and a correction, and this row's `role` is now
        // derived from the filing, so "the newest" has to be a stated rule rather than
        // whichever the listing happened to emit first. Newest YEAR wins; within a year the
        // later `filedAt` wins, and an undated filing never displaces a dated one.
        //
        // `restamp_roles.ts` orders on the same tuple. They are two writers of one published
        // field, and a strict `>` here (first-of-year wins) against `DESC` there (last-of-year
        // wins) would have them disagree about a named person's office — measured, 259 muni
        // subjects have several filings in their newest year and 27 of those state more than
        // one distinct position within it.
        const priorIdx = indexBySlug.get(slug);
        const priorFiledAt = priorIdx
          ? priorFiledAtBySlug.get(slug)
          : undefined;
        const newer =
          !priorIdx ||
          decl.declarationYear > priorIdx.latestDeclarationYear ||
          (decl.declarationYear === priorIdx.latestDeclarationYear &&
            (decl.filedAt ?? "") > (priorFiledAt ?? ""));
        if (newer) {
          priorFiledAtBySlug.set(slug, decl.filedAt ?? "");
          indexBySlug.set(slug, {
            slug,
            name: declarantName,
            normalizedName: canonicalDeclarantName(declarantName),
            // The PUBLISHED role. Usually the listing's, but corrected to `mayor` when the
            // declarant states a mayoralty of this very município and the listing filed them
            // under another bucket — four sitting mayors were published as deputies or
            // councillors, leaving their municipalities with no mayor at all. `roleRaw`
            // keeps the listing string verbatim, so the disagreement stays inspectable
            // rather than being overwritten.
            role: reconcileRole({
              listingRole: entry.role,
              filedPosition: parsed.filedPosition ?? null,
              filedInstitution: parsed.filedInstitution ?? null,
              listingMunicipality: entry.municipality,
            }),
            roleRaw: entry.roleRaw,
            municipality: entry.municipality,
            latestDeclarationYear: decl.declarationYear,
            // The folder this run targeted, NOT the parsed declaration year —
            // it is what says "the newest listing still names this person", and
            // the two disagree (a 2026 listing carries annuals for FY2025).
            descriptorYear: targetYear,
          });
        }
      } catch (err) {
        // Tolerate an isolated malformed declaration — collect it and decide
        // below whether the failure rate signals systemic schema drift.
        const msg = err instanceof Error ? err.message : String(err);
        parseFailures.push(`${entry.sourceUrl}: ${msg}`);
      }

      processed++;
      if (processed % 250 === 0) {
        console.log(`  … processed ${processed}/${entries.length}`);
      }
      // Only rate-limit real requests; a cache hit made none. Takes a warm-cache
      // re-derive of the ~6,500-row municipal tier from ~16 min to seconds.
      if (!fromCache) await sleep(150);
    }

    console.log(
      `  processed ${processed} declaration(s) for ${declsBySlug.size} unique official(s)`,
    );

    // Same tolerance as the executive ingest: isolated missing files are an
    // upstream fact, a high rate means the year is broken.
    if (missing > 0) {
      const rate = missing / entries.length;
      console.warn(
        `  [warn] ${missing} declaration(s) listed but missing upstream (${(rate * 100).toFixed(1)}%)`,
      );
      if (rate > 0.05) {
        throw new Error(
          `${missing}/${entries.length} declarations missing upstream for ${targetYear} — above the 5% tolerance; refusing to write a partial cohort`,
        );
      }
    }

    // Fail loud if parse failures look systemic rather than isolated.
    if (parseFailures.length > Math.max(20, processed * 0.02)) {
      console.error(
        parseFailures.slice(0, 10).join("\n") +
          (parseFailures.length > 10
            ? `\n… and ${parseFailures.length - 10} more`
            : ""),
      );
      throw new Error(
        `${parseFailures.length}/${processed} declarations failed to parse — likely an upstream schema change, not isolated bad records`,
      );
    }
    // Forms the register has added since ROOT_TO_KIND was written. Fail-closed
    // (they parse no tables) — so the ONLY way anyone learns is this line.
    for (const [root, n] of unknownRootTally()) {
      console.warn(
        `  ${n} filing(s) with an unrecognised root <${root}> — parsed no tables. ` +
          `Add it to ROOT_TO_KIND in scripts/declarations/parse_declaration.ts.`,
      );
    }
    if (parseFailures.length > 0) {
      console.warn(
        `  skipped ${parseFailures.length} unparseable declaration(s):`,
      );
      for (const f of parseFailures) console.warn(`    ${f}`);
    }

    if (dryRun) {
      console.log("  --dry-run: not writing");
      return;
    }

    // 1. Per-official files, declarations newest-first.
    let filesWritten = 0;
    for (const [slug, decls] of declsBySlug.entries()) {
      decls.sort((a, b) => b.declarationYear - a.declarationYear);
      writeJson(path.join(DECL_DIR, `${slug}.json`), decls);
      filesWritten++;
    }
    console.log(`  wrote ${filesWritten} per-official file(s) to ${DECL_DIR}`);

    // 2. Roster index — one row per official with role + municipality.
    //
    // ⚠️ IT ACCUMULATES. This used to write `years: [targetYear]` over whatever
    // was there, which made the roster a snapshot of one register folder — and
    // `official_roster` (the table db:resolve:persons reads) is loaded from this
    // file, so the register's first councillor turnover deleted every official
    // who stopped filing. Measured on the 2025 → 2026 rollover, the run that
    // caught it: 334 officials dropped, 408 of their filings left person_id
    // NULL, and 321 /person URLs that had been served resolved to nobody. The
    // magistrate roster had the identical defect and took the identical fix.
    // Per-official declaration shards were never the problem — they are one
    // file each and additive; only the index forgot people.
    const priorIndex = readJsonOr<MunicipalIndexFile | null>(
      path.join(OUT_DIR, "index.json"),
      null,
    );
    const indexEntries = mergeIndexEntries(priorIndex?.entries ?? [], [
      ...indexBySlug.values(),
    ]);
    const years = mergeYears(priorIndex?.years ?? [], targetYear);
    // The sitting bench: officials the NEWEST listing still names. Keyed on the
    // register folder rather than the parsed declaration year — see the note on
    // descriptorYear. A backfill run (`--year 2019`) therefore cannot redefine
    // the bench, because max(years) stays at the newest folder ingested.
    const currentYear = years[years.length - 1];
    // ⚠️ THE YEAR'S LISTING, NOT THE SHARD BENCH — the two stopped being the same set when
    // `currentBench` gained its carried-mayor arm. This one is a SUMMARY of what the newest
    // register folder named, so it must stay a plain year filter: folding a mayor carried in
    // from 2025 into `current.byRole` would make index.json assert that the 2026 listing named
    // 289 mayors when it named 288. The shard emit below calls `currentBench` instead, so the
    // two consumers get the set each actually means and there is still one bench definition.
    const currentEntries = indexEntries.filter(
      (e) => (e.descriptorYear ?? 0) === currentYear,
    );
    const byRole = countRoles(indexEntries);
    const currentByRole = countRoles(currentEntries);
    const indexFile: MunicipalIndexFile = {
      generatedAt: new Date().toISOString(),
      years,
      total: indexEntries.length,
      byRole,
      current: {
        year: currentYear,
        total: currentEntries.length,
        byRole: currentByRole,
      },
      entries: indexEntries,
    };
    writeJson(path.join(OUT_DIR, "index.json"), indexFile);
    console.log(
      `  wrote index.json (${currentEntries.length} sitting official(s) for ${currentYear}: ` +
        `${currentByRole.mayor} mayors, ${currentByRole.deputy_mayor} dep. mayors, ` +
        `${currentByRole.council_chair} chairs, ${currentByRole.councillor} councillors, ` +
        `${currentByRole.chief_architect} architects, ${currentByRole.other} other; ` +
        `${indexEntries.length - currentEntries.length} retained from earlier year(s), ` +
        `${indexEntries.length} total across ${years.join(", ")})`,
    );

    // 3. Per-obshtina shards. The SPA's municipality page fetches only its
    //    own slice — never the 2.2 MB global index.json above — so each
    //    shard ships ~1-3 KB gzipped. See ./build_municipal_shards.ts for
    //    the same routine, invokable standalone after an alias-map edit.
    //
    //    CURRENT BENCH ONLY. This is the one consumer that must not see the
    //    retained rows: it answers "who represents me now" on the my-area and
    //    governance tiles, where a councillor who left in 2025 sitting beside
    //    the current ones is simply wrong. Every other reader of the index
    //    (official_roster, the council-vote roster join, the header search
    //    index, company_links) wants the full history and gets it.
    // ⚠️ BEFORE the emit. `emitShards` strips candidateLink from every shard and the
    // decorate pass below is the only thing that restores it, so a decorator that cannot run
    // must stop the write rather than follow it — otherwise a missing input leaves the tree
    // stripped, which is the loss the chained call exists to prevent.
    assertCanDecorate();

    // `currentBench`, not `currentEntries`: the shards must carry a mayor the newest listing
    // failed to re-list, which is the one place the two sets differ. Using the plain year
    // filter here published a município with deputies and no mayor.
    const shardBench = currentBench(indexFile);
    logCarriedMayors(shardBench.carriedMayors);
    const shardResult = emitShards(shardBench.entries, {
      generatedAt: indexFile.generatedAt,
      years: [currentYear],
    });

    // Fail loud at the same threshold as the parse-failure guard above —
    // an unmatched count above 10 signals an upstream rename or a new
    // municipality, both of which need an operator edit to
    // scripts/officials/_aliases.json before the SPA gets a wrong-page
    // roster. Dry-run the join helper to see the unmatched list:
    //   tsx scripts/officials/municipality_join.ts --dry-run
    if (shardResult.unmatched.length > 10) {
      console.error(
        "unmatched (first 20):",
        shardResult.unmatched.slice(0, 20).map((u) => u.municipality),
      );
      throw new Error(
        `${shardResult.unmatched.length} roster entries did not map to an obshtina — add aliases in scripts/officials/_aliases.json`,
      );
    }
    for (const u of shardResult.unmatched) {
      console.warn(`  ⚠ unmatched: ${u.municipality} (${u.name})`);
    }
    console.log(
      `  wrote ${shardResult.shardsWritten} per-obshtina shard(s) to ${path.join(OUT_DIR, "by_obshtina")} (max ${shardResult.maxShardBytes} bytes)`,
    );

    // The shards were just rewritten wholesale, which drops the candidateLink
    // enrichment written back INTO them (party, ballot position, preference
    // votes, MP photo). Re-apply it here rather than leaving it to a separate
    // command nothing invokes: skipping it once silently deleted 5317 links
    // across 276 of the 288 shards, and the only visible symptom was the
    // council tiles quietly falling back to grey initials.
    try {
      decorateCandidateLinks();
    } catch (err) {
      // The shards are already stripped, so this is not a no-op failure — it leaves the tree
      // in the very state the call above exists to prevent. Name the recovery.
      console.error(
        "⚠ shards were rewritten but NOT re-decorated — every candidateLink is currently " +
          "missing. Re-run `pnpm exec tsx scripts/officials/decorate_candidate_links.ts` once the " +
          "cause below is fixed.",
      );
      throw err;
    }

    // A /100 rewrite is a change to a published number; surface the batch so an
    // operator sees it, since check_suspicious_values.ts reads the parsed shards
    // and can no longer see that a value was rewritten. See reportAutoCorrections.
    reportAutoCorrections();
  },
});

run(cmd, process.argv.slice(2));
