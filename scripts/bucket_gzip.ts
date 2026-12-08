// Gzip-upload the hot, large JSON files to the data bucket with
// `Content-Encoding: gzip` so GCS serves them compressed (decompressive
// transcoding). Run: `pnpm run bucket:gz` (or `pnpm run bucket:gz:dry`).
//
// WHY: the bucket (storage.googleapis.com/data-electionsbg-com) stores objects
// UNCOMPRESSED. `bucket:sync`'s `gsutil rsync -j json` flag is *transport*
// encoding — it compresses the upload only; the stored object is identity and is
// served uncompressed. Verified live:
//   x-goog-stored-content-encoding: identity ; content-length: 985281
// so every visitor downloads the full file. `gsutil cp -Z` stores the object
// gzipped + sets Content-Encoding, cutting candidates.json 985 KB -> ~150 KB
// (6.6x) and settlements.json 963 KB -> ~164 KB. Proven live on a throwaway key.
//
// SCOPE: this compresses the HOT large files the AI chat + main site wait on
// (resolution indexes, per-election summaries, search indexes, the roll-call day files and
// their aggregates) — a bounded set, re-uploaded every run. It does NOT compress the whole
// 9.9 GB tree (847k files); that needs replacing rsync with an incremental, gzip-aware
// uploader — a separate, operator-validated change. See README.
//
// COST, measured 2026-08-21 — read both numbers, they differ by ~18x. The run reads and
// gzips 402.9 MB across 765 files locally and UPLOADS 22.7 MB of that. The upload is the
// cheap half; the local pass and the rsync churn below are not. "~tens of MB" described
// only the upload and was read as the whole cost, so both are stated now. (Both figures
// grow as sittings land — re-read them from `pnpm run bucket:gz:dry`, don't trust this line.)
//
// CAVEAT (ordering): `bucket:sync` (rsync) re-uploads these files UNCOMPRESSED
// because the gzipped object differs from the local file, so it would clobber
// the gzip. RUN THIS AFTER `bucket:sync` (use `pnpm run bucket:sync:all`).

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isExcluded } from "./bucket_sync_paths";
import { BUCKET_GS } from "./db/lib/bucket";
import { electionFolderKind, isElectionFolder } from "./lib/electionFolders";

const BUCKET = BUCKET_GS;
const CACHE_CONTROL = "public,max-age=300,must-revalidate";
const CONCURRENCY = 12;
const DATA = "data";
const DRY = process.argv.includes("--dry-run") || process.argv.includes("-n");

// ── Incremental upload (docs/plans/nightly-speed-v1.md B10) ──────────────────
// Every publish used to re-upload all ~765 files (2.5–9 min). Only two kinds
// need it: a file under a path the publish just rsync'd (the sync re-uploaded
// it UNCOMPRESSED — the ordering caveat above), and a file whose bytes changed
// since our last gzip upload of it. The ledger records the sha256 of each file
// as last uploaded, written only after that upload succeeded; it is local,
// gitignored host state, so a fresh machine has none and uploads everything.
//
//   --synced=home,procurement/derived   the paths this publish rsync'd
//
// The ledger is OPT-IN: only a run given --synced= consults it. A bare
// `pnpm run bucket:gz` uploads everything, as it always has — it is the documented
// repair after any `bucket:sync:paths` (home:publish, home:health, the ORDERING
// note in bucket_sync_paths.ts), and a sync re-uploads UNCHANGED files too, which
// a hash ledger cannot see. Every run still writes the ledger.
export const LEDGER_FILE = ".cache/bucket_gz_ledger.json";
const INCREMENTAL = process.argv.some((a) => a.startsWith("--synced="));
const SYNCED = (
  process.argv.find((a) => a.startsWith("--synced="))?.slice(9) ?? ""
)
  .split(",")
  .map((p) => p.trim().replace(/^\/+|\/+$/g, ""))
  .filter(Boolean);

export type Ledger = Record<string, string>;

/** Which of `files` must be (re-)uploaded. `ledger === null` (no ledger yet) or
 *  `all` uploads everything. A synced path covers itself and everything under
 *  it; `""` or `.` means the whole tree was synced. */
export const selectUploads = (
  files: readonly string[],
  opts: {
    ledger: Ledger | null;
    synced: readonly string[];
    all: boolean;
    hashOf: (rel: string) => string;
  },
): string[] => {
  if (opts.all || !opts.ledger) return [...files];
  const ledger = opts.ledger;
  const wholeTree = opts.synced.some((p) => p === "" || p === ".");
  const underSynced = (rel: string): boolean =>
    wholeTree || opts.synced.some((p) => rel === p || rel.startsWith(`${p}/`));
  return files.filter(
    (rel) => underSynced(rel) || ledger[rel] !== opts.hashOf(rel),
  );
};

const readLedger = (): Ledger | null => {
  try {
    return JSON.parse(readFileSync(LEDGER_FILE, "utf8")) as Ledger;
  } catch {
    return null;
  }
};

const sha = (rel: string): string =>
  createHash("sha256")
    .update(readFileSync(join(DATA, rel)))
    .digest("hex");

// Files present once at the data root (globals + cross-cutting indexes).
const GLOBAL_FILES = [
  "data_map.json",
  "settlements.json",
  "municipalities.json",
  "canonical_parties.json",
  // The cabinets register behind /governments*, the cabinet anchor and the indicators pages.
  // Was served `identity` (9,960 B, audit 2026-10-21) while its sibling canonical_parties.json
  // was gzipped.
  "governments.json",
  "ekatte_index.json",
  "postcode_ekatte.json",
  "grao_population.json",
  "census_2021.json",
  "census_2021_settlements.json",
  "indicators.json",
  "macro.json",
  "regional.json",
  // ⚠️ THE HOME PAGE'S THREE BLOBS. `/` is the entry page and reads them; without them
  // here `home:publish`'s `bucket:gz` half was a no-op and both were served `identity`, 30 KB
  // of feed.json uncompressed on the critical path. `home/price_events.json` stays OUT: it is
  // an intermediate the feed generator reads, published for inspectability, and no browser
  // fetches it. `runbook.test.ts` asserts this list covers `PUBLIC_ARTIFACTS`.
  "home/hub_stats.json",
  "home/feed.json",
  // The money-map article's one object (no longer fetched by `/`). It is the largest of the
  // three and compresses hard — 34 KB of geometry and integers — so serving it `identity`
  // would waste most of it.
  "home/flyover.json",
  // parliament/index.json retired from the bucket (persons-pg-retirement-v1 T2.4): useMps + the
  // partyMps AI tool read mp_profile + mp_roster_meta via /api/db/mp-roster, so the roster is no
  // longer served or gzip-uploaded. It stays on disk as the loader source + for the build scripts.
  "parliament/connections.json",
  // parliament/connections-search.json retired from the bucket (site-hygiene-v1
  // T6b): no reader in src/, ai/, scripts/ or functions/. Removed from HERE as
  // well as from the rsync -x list, because `gsutil cp -Z` takes no -x — leaving
  // it would have defeated the exclusion entirely, and `bucket:sync:all` runs
  // bucket:gz AFTER the sync, so this path wins. Same removal the two
  // retirements commented above made.
  //
  // ⚠️ parliament/connections.json STAYS: it is a published dataset, offered for
  // download on /data in both languages (scripts/prerender/routes.ts).
  "parliament/votes/index.json",
  "parliament/votes/derived/search_index.json",
  // dissents.json was HERE until json-retirement-v2 Tier 2 retired it (served from 135 via
  // /api/db/mp-dissents). Removed in the same commit as its `isExcluded` entry: `gsutil cp -Z`
  // takes no -x and bucket:gz runs AFTER the sync, so a path left here re-publishes a retired
  // artifact — the trap the two retirements commented above record.
  //
  // ⚠️ similarity.json and loyalty.json STAY. Tier 2 moved the SITE off them, but both are
  // still fetched by ai/tools/parliament.ts and loyalty.json additionally by
  // src/data/myarea/useMpSignals.ts — the `ai/`-is-not-`src/` blind spot. They are still
  // served, so they are still worth compressing.
  //
  // ⚠️ topic_index.json STAYS. Tier 3b removed its two src/ fallback readers, which is what
  // an earlier version of this note said would release it — but ai/tools/parliament.ts still
  // fetches it and names it in `provenance` twice. Same ai/-is-not-src/ blind spot as
  // similarity.json above. Releasing it means moving those tools, not discharging this line.
  // Measured 2026-08-21 (zlib level 6, what `cp -Z` stores):
  //     similarity.json   12,275,762 -> 1,545,406  ( 7.9x)
  //     topic_index.json   8,368,917 ->   634,191  (13.2x)
  "parliament/votes/derived/similarity.json",
  "parliament/votes/derived/topic_index.json",
  // ⚠️ THESE THREE WERE NAMED IN THE NOTE ABOVE AND NOT IN THIS LIST, so the comment
  // asserted a coverage the code did not provide and all three went on being served
  // `identity`. Measured over HTTP 2026-08-22, after the rest of the set was gzipped:
  //     attendance.json  512,061 B   cohesion.json  653,903 B   loyalty.json  423,347 B
  // — 1.55 MB, against similarity.json and topic_index.json sitting right beside them at
  // 8.6x and 14.1x.
  //
  // All three still have readers, checked the way the ai/ blind spot demands:
  //     attendance · cohesion   ai/tools/parliament.ts only — src/ moved to /api/db in
  //                             Tier 3a and its mentions of them are migration COMMENTS
  //     loyalty                 ai/tools/parliament.ts, ai/render/links.harness.ts, and
  //                             src/data/myarea/useMpSignals.ts:63 — a real browser fetch
  "parliament/votes/derived/attendance.json",
  "parliament/votes/derived/cohesion.json",
  "parliament/votes/derived/loyalty.json",
  // officials/municipal/search_index.json retired from the bucket (persons-pg-retirement-v1
  // T1.5): the header search reads municipal_officials_table via /api/db, so the file is no
  // longer served or gzip-uploaded. It stays on disk only for the offline search harness.
  // NOTE: procurement, funds AND prices are served from Cloud SQL (/api/db/*),
  // not GCS. The whole data/procurement/ tree (except roads.json +
  // derived/mp_party.json) and the whole data/funds/ tree are excluded from
  // bucket:sync and no longer gzip-uploaded here (funds/confirmed.json is now a
  // fund_payloads row). Same for data/prices/ since migration 048: every
  // dashboard payload lives in price_payloads and is served by
  // /api/db/price-payload, so prices/{index,dict,ranking,chains}.json were
  // dropped from this list. The two files still under data/prices/ —
  // product_slugs.json (prerender + sitemap) and product_overrides.json (an
  // input to rebuild_catalog) — are read from the local repo path at build
  // time, never fetched over HTTP, so they are not uploaded at all.
];

// Per-election files (one per ballot folder, YYYY_MM_DD[...]).
const PER_ELECTION_FILES = [
  "candidates.json",
  "national_summary.json",
  "region_votes.json",
  "sections_index.json",
];

// Big local-election section shards: the multi-район city indexes (SOF ~2MB,
// Plovdiv ~0.8MB, Varna ~0.7MB) are fetched whole by their dashboards; gzip cuts
// them ~6× on the wire. Threshold skips the ~1,000 tiny per-município shards.
const SECTION_SHARD_GZIP_MIN = 120_000;

// Presidential CYCLE-ROOT files (`<cycle>/…`). ⚠ NOT `PER_ELECTION_FILES`, which is matched
// at the root of EVERY election folder — these exist only under a `_pvr` cycle, and the
// list they would join is already the reason `region_votes.json` was looked for in the wrong
// place once.
//
// ⚠⚠ `runoff_transfer.json` WAS 404 IN PRODUCTION UNTIL 2026-09-07 — measured against the live
// bucket, while `tickets.json` and `national_summary.json` answered 200. Nothing failed: the
// hook reads a missing file as `absent` by design, so „Откъде дойдоха гласовете на балотажа"
// simply never rendered on the live site while working perfectly on a developer's machine.
// That is precisely the failure the per-round header below warns about, and it had already
// happened.

//
// The per-oblast `runoff_transfer/` shards ride the same branch, walked rather than listed —
// measured 6.3-15.2 KB raw each, ~2.3 KB gzipped, 155 files.
const PER_CYCLE_FILES = [
  "runoff_transfer.json",
  "tickets.json",
  // ⚠ `split_ticket.json` is NOT listed: its producer still writes it, but the page no longer
  // reads it (the split-ticket tile was removed). This comment also keeps the array one entry
  // per line, which `bucket_gzip.test.ts`'s `arrayLiteral` reader requires.
];

// Presidential per-round roll-ups (`<cycle>/tur<1|2>/…`). The tree has NO per-place shards
// below the country — each of these covers the whole country for one round — so a place page's
// map downloads all of it. Measured on 2021, raw → gzipped:
//
//     region_votes.json          0.11 MB →   8 KB   (the country map)
//     municipality_votes.json    0.96 MB →  47 KB   (a region page's map)
//     settlement_votes.json     14.63 MB → 346 KB   (a município page's map)
//
// ⚠⚠ THE MAPS ARE REGISTERED AGAINST THESE NUMBERS. `electionMapSlots.ts` wires
// `presidential/region/winner` and `presidential/municipality/winner` only because the gzipped
// column is servable; dropping a path from here does not fail anything, it silently turns a
// município page into a 14.6 MB download. Unregister the adapter in the same change, or leave
// these alone.
//
// `abroad.json` (241.3 KB) is included for the same reason the others are — it is the same
// shape and the same cost class — even though no map reads it yet.
//
// ⚠ THE SECTION SHARDS ARE ON THIS LIST TOO, and they are the reason the settlement map exists:
// that level is the ONLY part of the presidential tree cut per parent, so a settlement page
// reads just its own oblast — 2.4 MB raw for Бургас, 62 KB gzipped. ~31 oblasts x 2 rounds x 5
// cycles, so they dominate the file COUNT of this pass while adding little to its bytes.
const PER_ROUND_FILES = [
  "region_votes.json",
  "municipality_votes.json",
  "settlement_votes.json",
  "abroad.json",
  // ⚠ TINY (2.2 KB) AND HERE ANYWAY, because this list is not only about compression — for the
  // presidential tree it is the only thing that PUBLISHES a file at all. `data/2*` is
  // gitignored and the presidential tree is not rsynced, so a path absent from here never
  // reaches the bucket and the tile that reads it 404s in production while working locally.
  "flash.json",
  // ⚠ THE SAME ARGUMENT — 4.8 KB, and this pass is the only thing that publishes it. Its tile
  // reads a missing file as „no such analysis", so an omission here is a section that never
  // appears in production while working perfectly on a developer's machine.
  "demographic_cleavages.json",
  // ⚠ SAME ARGUMENT AGAIN — a few KB, and this pass is the only thing that publishes it. Its
  // tile reads a missing file as „no such analysis", so an omission here is a section that
  // never appears in production while working perfectly on a developer's machine.
  "suspicious_settlements.json",
  // ⚠ AND AGAIN. The list this file keeps is not an optimisation for the presidential tree; it
  // is the publish. Four entries above now carry the same sentence, which is the point: every
  // new per-round artifact needs a line here or it is 404 in production, silently, because
  // every presidential hook reads a missing file as `absent`.
  "neighborhoods.json",
  // The section risk score behind the Election Risk Index („Аномалии") — `useRiskScore`
  // reads it and, like every hook here, reads a missing file as `absent`.
  "risk_score.json",
  // ⚠ `section_screening.json` is NOT listed: its producer still writes it, but the page no
  // longer reads it (the section-screen tile was removed in favour of the risk index).
];

// NOTE: the heavy per-EIK procurement rollups (awarder_contracts / contractors
// / awarders), the by_ns slices and the derived/contract_index year shards used
// to be gzip-uploaded here. Procurement now serves from Cloud SQL (/api/db/*),
// so those trees are excluded from the bucket entirely — nothing to gzip.

export const collect = (): string[] => {
  const out: string[] = [];
  for (const rel of GLOBAL_FILES) {
    if (existsSync(join(DATA, rel))) out.push(rel);
  }
  for (const entry of readdirSync(DATA, { withFileTypes: true })) {
    if (!entry.isDirectory() || !isElectionFolder(entry.name)) continue;
    for (const f of PER_ELECTION_FILES) {
      const rel = `${entry.name}/${f}`;
      if (existsSync(join(DATA, rel))) out.push(rel);
    }
    // Presidential cycles (YYYY_MM_DD_pvr) keep their roll-ups one level down, per round.
    // ⚠ NOT `PER_ELECTION_FILES`: those are matched at the folder ROOT, and `region_votes.json`
    // lives at `<cycle>/tur1/` here — so the presidential country map was being served
    // uncompressed while the parliamentary one of the same name was not.
    if (electionFolderKind(entry.name) === "presidential") {
      for (const f of PER_CYCLE_FILES) {
        const rel = `${entry.name}/${f}`;
        if (existsSync(join(DATA, rel))) out.push(rel);
      }
      // The per-oblast runoff transfer shards — one region page's Sankey each, 4.6-11.1 KB
      // raw. ⚠ SAME „no size threshold" ARGUMENT as the section shards below: each is one
      // chart's whole input, and being small is not a reason to serve it uncompressed when
      // this pass is also the only thing that publishes it at all.
      const transferDir = join(DATA, entry.name, "runoff_transfer");
      if (existsSync(transferDir))
        for (const f of readdirSync(transferDir))
          if (f.endsWith(".json"))
            out.push(`${entry.name}/runoff_transfer/${f}`);
      for (const round of ["tur1", "tur2"]) {
        for (const f of PER_ROUND_FILES) {
          const rel = `${entry.name}/${round}/${f}`;
          if (existsSync(join(DATA, rel))) out.push(rel);
        }
        // The per-oblast section shards behind the settlement map. ⚠ NO SIZE THRESHOLD, unlike
        // the local `sections/` walk below: every one of these is a map's whole input, and a
        // small oblast served raw is still a page that fetches uncompressed JSON for a map.
        const secDir = join(DATA, entry.name, round, "sections");
        if (existsSync(secDir))
          for (const f of readdirSync(secDir))
            if (f.endsWith(".json"))
              out.push(`${entry.name}/${round}/sections/${f}`);
      }
    }
    // Local cycles (YYYY_MM_DD_mi) carry per-município section shards under
    // sections/; gzip only the large ones.
    if (/_mi$/.test(entry.name)) {
      const secDir = join(DATA, entry.name, "sections");
      if (existsSync(secDir)) {
        for (const f of readdirSync(secDir)) {
          if (!f.endsWith(".json")) continue;
          const rel = `${entry.name}/sections/${f}`;
          if (statSync(join(DATA, rel)).size > SECTION_SHARD_GZIP_MIN)
            out.push(rel);
        }
      }
    }
  }
  // ⚠️ THE LAST GUARD, and the one this file shipped WITHOUT. `gsutil cp -Z` takes no -x, so
  // an exclusion in bucket_sync_paths.ts stops the rsync and nothing else — a retired path
  // left in GLOBAL_FILES (or reachable by one of the directory walks above) goes on being
  // republished, gzipped, looking healthy, with no symptom. That is the same "half a guard"
  // P1 fixed for uploadText(); this closes it for the gzip uploader, so a retirement lands in
  // ONE file and every uploader honours it. Reported rather than silently dropped: a path
  // that is BOTH listed here and excluded there is a contradiction someone should resolve.
  const kept: string[] = [];
  for (const rel of out) {
    const why = isExcluded(rel);
    if (why) console.warn(`  skip (excluded): ${rel} — ${why}`);
    else kept.push(rel);
  }
  return kept;
};

const uploadOne = (rel: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(
      "gsutil",
      [
        "-h",
        `Cache-Control:${CACHE_CONTROL}`,
        "cp",
        "-Z", // gzip content-encoding (stored compressed + header set)
        join(DATA, rel),
        `${BUCKET}/${rel}`,
      ],
      { stdio: ["ignore", "ignore", "inherit"] },
    );
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`gsutil exit ${code} (${rel})`)),
    );
  });

const mb = (n: number): string => (n / 1048576).toFixed(1);

const run = async (): Promise<void> => {
  const all = collect();
  const ledger = readLedger();
  const hashes = new Map<string, string>();
  const hashOf = (rel: string): string => {
    let h = hashes.get(rel);
    if (!h) hashes.set(rel, (h = sha(rel)));
    return h;
  };
  const files = selectUploads(all, {
    ledger,
    synced: SYNCED,
    all: !INCREMENTAL,
    hashOf,
  });
  console.log(
    `${files.length}/${all.length} gzip-managed file(s) to upload` +
      (!INCREMENTAL
        ? " (full run — pass --synced=<paths> for an incremental one)"
        : !ledger
          ? ` (no ledger at ${LEDGER_FILE} — uploading everything)`
          : ` (changed since last upload${SYNCED.length ? `, or under --synced ${SYNCED.join(",")}` : ""})`),
  );
  let raw = 0;
  let gz = 0;
  for (const rel of files) {
    const buf = readFileSync(join(DATA, rel));
    raw += buf.length;
    // Default level (6), NOT level 9 — this line reports what `gsutil cp -Z` will actually
    // store and serve, and cp -Z uses zlib's default. At level 9 the printed figure
    // under-reported the stored size by ~7% on the session tree (8.4 MB vs 9.0 MB), i.e. it
    // flattered a number this file exists to state honestly.
    gz += gzipSync(buf).length;
  }
  console.log(
    `${DRY ? "[dry-run] " : ""}${files.length} hot files — ${mb(raw)} MB raw -> ${mb(gz)} MB gzipped (${((1 - gz / raw) * 100).toFixed(0)}% smaller on the wire)`,
  );
  if (DRY) {
    // 1 MB floor, not 100 KB: the set is ~765 files now that the session tree is in, and a
    // ~320-line listing buries the summary line above — which is the line an operator reads.
    const NAMED_MIN = 1_000_000;
    let unnamed = 0;
    for (const rel of files) {
      const sz = statSync(join(DATA, rel)).size;
      if (sz > NAMED_MIN) console.log(`  ${mb(sz).padStart(6)} MB  ${rel}`);
      else unnamed++;
    }
    if (unnamed) console.log(`  (+${unnamed} files under ${mb(NAMED_MIN)} MB)`);
    console.log(
      `[dry-run] would upload to ${BUCKET} with Content-Encoding: gzip. Re-run without --dry-run to upload.`,
    );
    return;
  }

  let done = 0;
  let failed = 0;
  // Every collected file goes in; only successful uploads change their entry,
  // so a failed one is retried next run. Entries for files no longer collected
  // are dropped.
  const next: Ledger = {};
  for (const rel of all) if (ledger?.[rel]) next[rel] = ledger[rel];
  const queue = [...files];
  const worker = async (): Promise<void> => {
    for (;;) {
      const rel = queue.shift();
      if (!rel) return;
      try {
        await uploadOne(rel);
        next[rel] = hashOf(rel);
      } catch (e) {
        failed += 1;
        delete next[rel];
        console.error(`  ✗ ${rel}: ${(e as Error).message}`);
        continue;
      }
      done += 1;
      if (done % 25 === 0) console.log(`  ...${done}/${files.length}`);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, files.length) }, worker),
  );
  mkdirSync(dirname(LEDGER_FILE), { recursive: true });
  writeFileSync(LEDGER_FILE, JSON.stringify(next, null, 0) + "\n");
  console.log(
    `uploaded ${done}/${files.length} gzipped${failed ? `, ${failed} failed` : ""}.`,
  );
  process.exit(failed ? 1 : 0);
};

// ⚠️ GUARDED. This module ran `run()` UNCONDITIONALLY at import, so merely importing anything
// from it — `collect`, for a test that wants to assert which objects are gzipped — performed a
// full 156-object upload to the PRODUCTION bucket as a side effect. That is exactly what
// happened: `runbook.test.ts`'s coverage clause imported `collect`, and every run of it
// published. A script that does something when you load it cannot export anything.
// ⚠️ EXACT PATH IDENTITY, NEVER A SUBSTRING. `.includes("bucket_gzip")` is also satisfied by
// `bucket_gzip.test.ts`, by a `bucket_gzip_report.ts`, and by any wrapper whose path happens to
// contain the name — and what sits on the other side of this `if` is a 682-object upload to the
// production bucket. The strict form is the one every other CLI in this tree uses.
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  run().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
