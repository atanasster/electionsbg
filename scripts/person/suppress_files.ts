// Remove every person in functions/person_suppressions.json from the files this repo
// commits or caches. The list's header explains why an entry holds no name.
//
// The ingests already skip a suppressed filing (scripts/lib/person_suppression.ts), but the
// officials corpus is ADDITIVE across runs — a shard, index row or ranking written before
// the entry existed survives every later run. This script is what removes those.
//
//   pnpm exec tsx scripts/person/suppress_files.ts           # dry run: report only
//   pnpm exec tsx scripts/person/suppress_files.ts --apply
//
// Postgres is a separate step: scripts/person/suppress_db.ts.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  isSuppressedFiling,
  isSuppressedSlug,
} from "../lib/person_suppression";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const APPLY = process.argv.includes("--apply");

const rel = (p: string) => path.relative(ROOT, p);
const report: string[] = [];
const removedSlugs = new Set<string>();

/** Keep each file's existing formatting: compact files stay compact, pretty ones pretty. */
const writeJsonLike = (p: string, original: string, value: unknown) => {
  const pretty = /^\s*[[{]\s*\n/.test(original);
  const body = pretty ? JSON.stringify(value, null, 2) : JSON.stringify(value);
  if (APPLY) fs.writeFileSync(p, body + "\n");
};

type Filing = { slug?: string; sourceUrl?: string };

/** Per-person declaration shards: drop suppressed filings, delete a shard left empty. */
const sweepShardDir = (dir: string) => {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".json")) continue;
    const p = path.join(dir, f);
    const raw = fs.readFileSync(p, "utf-8");
    // Cheap pre-filter: only shards that mention a register filing at all.
    if (!raw.includes(".xml")) continue;
    const decls = JSON.parse(raw) as Filing[];
    if (!Array.isArray(decls)) continue;
    const kept = decls.filter((d) => !isSuppressedFiling(d.sourceUrl));
    if (kept.length === decls.length) continue;
    const slug = f.replace(/\.json$/, "");
    if (kept.length === 0) {
      removedSlugs.add(slug);
      report.push(`delete ${rel(p)} (${decls.length} filing(s))`);
      if (APPLY) fs.unlinkSync(p);
    } else {
      report.push(
        `strip ${decls.length - kept.length} filing(s) from ${rel(p)}`,
      );
      writeJsonLike(p, raw, kept);
    }
  }
};

const dropSlug = (slug: string) =>
  isSuppressedSlug(slug) || removedSlugs.has(slug);

/** A file of `{…, <key>: [{slug,…}]}` — filter that array by slug. */
const sweepSlugList = (p: string, key: string) => {
  if (!fs.existsSync(p)) return;
  const raw = fs.readFileSync(p, "utf-8");
  const doc = JSON.parse(raw) as Record<string, unknown>;
  const list = doc[key] as { slug: string }[] | undefined;
  if (!Array.isArray(list)) return;
  const kept = list.filter((e) => !dropSlug(e.slug));
  if (kept.length === list.length) return;
  report.push(`drop ${list.length - kept.length} row(s) from ${rel(p)}`);
  doc[key] = kept;
  if (typeof doc.total === "number") doc.total = kept.length;
  writeJsonLike(p, raw, doc);
};

const DECL_DIRS = [
  "data/officials/declarations",
  "data/officials/municipal/declarations",
  "data/parliament/declarations",
].map((d) => path.join(ROOT, d));

for (const d of DECL_DIRS) sweepShardDir(d);

sweepSlugList(path.join(ROOT, "data/officials/index.json"), "entries");
sweepSlugList(
  path.join(ROOT, "data/officials/assets-rankings.json"),
  "topOfficials",
);
sweepSlugList(
  path.join(ROOT, "data/officials/assets-rankings-top.json"),
  "topOfficials",
);

// The register listing snapshot carries names and xmlFiles.
{
  const p = path.join(ROOT, "data/officials/obligations.json");
  const raw = fs.existsSync(p) ? fs.readFileSync(p, "utf-8") : null;
  const rows = raw ? (JSON.parse(raw) as { xmlFile: string | null }[]) : null;
  if (raw && rows) {
    const kept = rows.filter(
      (r) => !(r.xmlFile && isSuppressedFiling(r.xmlFile)),
    );
    if (kept.length !== rows.length) {
      report.push(`drop ${rows.length - kept.length} row(s) from ${rel(p)}`);
      writeJsonLike(p, raw, kept);
    }
  }
}

// The prerender + sitemap manifest.
{
  const p = path.join(ROOT, "data/person/prerender_slugs.json");
  const raw = fs.existsSync(p) ? fs.readFileSync(p, "utf-8") : null;
  const rows = raw ? (JSON.parse(raw) as { slug: string }[]) : null;
  if (raw && rows) {
    const kept = rows.filter((r) => !dropSlug(r.slug));
    if (kept.length !== rows.length) {
      report.push(`drop ${rows.length - kept.length} row(s) from ${rel(p)}`);
      writeJsonLike(p, raw, kept);
    }
  }
}

// Committed sitemaps: one <url> per line.
for (const f of fs.readdirSync(path.join(ROOT, "public"))) {
  if (!/^sitemap.*\.xml$/.test(f)) continue;
  const p = path.join(ROOT, "public", f);
  const lines = fs.readFileSync(p, "utf-8").split("\n");
  const kept = lines.filter((l) => {
    const m = /\/person\/([^<]+)<\/loc>/.exec(l);
    return !(m && dropSlug(m[1]));
  });
  if (kept.length !== lines.length) {
    report.push(`drop ${lines.length - kept.length} <url>(s) from ${rel(p)}`);
    if (APPLY) fs.writeFileSync(p, kept.join("\n"));
  }
}

// Cached register XML (gitignored, under raw_data/ on the external drive).
for (const sub of ["raw_data/officials", "raw_data/declarations"]) {
  const base = path.join(ROOT, sub);
  if (!fs.existsSync(base)) continue;
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".xml") && isSuppressedFiling(e.name)) {
        report.push(`delete ${rel(p)}`);
        if (APPLY) fs.unlinkSync(p);
      }
    }
  };
  walk(base);
}

console.log(report.length ? report.join("\n") : "nothing to remove");
console.log(APPLY ? "applied" : "dry run — pass --apply to write");
