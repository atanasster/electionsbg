// Tier A of the tender dossier ingest — the JSON crawl.
//
// For every ЦАИС-era tender we already hold (`tenders.tender_id`, which is also the
// ocid suffix), fetch the anonymous per-tender surface and store the raw bodies:
//
//   details          the long description, contact, ATTACHMENT MANIFEST, notice HTML
//   announcements    the award-stage trail (протоколи / доклади / решения) — titles+dates
//   announcement_docs per announcement: file names/sizes/md5, so we can LINK to each
//   contract_items   contracts + supplier EIKs + annexes + CurrentContractValue
//   lots / exports   lot shells; the export-pack inventory
//   buyer_profile    per OrganizationId: address / NUTS / EIK
//
// NOTHING IS DOWNLOADED FROM BLOB STORAGE HERE. Tier A is metadata + text fields
// only (~5 GB); the 3.65 TB document tier was dropped (plan §12, §5) in favour of
// linking out to app.eop.bg. Tier B (ingest_eop_spec_text.ts) adds ONE file per
// tender — the техническа спецификация — and discards its bytes after extraction.
//
// Resume is per (kind, subjectId) and consults ANSWERS ONLY, so an interrupted or
// failed fetch is always retried (see eop_dossier_store.ts for why that split is
// structural rather than conventional).
//
//   tsx scripts/procurement/ingest_eop_dossier.ts --probe            # 200 tenders, no write
//   tsx scripts/procurement/ingest_eop_dossier.ts --probe --apply    # 200 tenders, write
//   tsx scripts/procurement/ingest_eop_dossier.ts --apply            # full crawl, resumable
//   tsx scripts/procurement/ingest_eop_dossier.ts --apply --from-year 2024 --limit 5000
//   tsx scripts/procurement/ingest_eop_dossier.ts --apply --refresh-open      # + re-fetch unsettled

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { command, run, optional, option, string, flag, boolean } from "cmd-ts";
import { allRows } from "../db/lib/pg";
import {
  EOP_API_VERSION,
  eopCall,
  IANA_TZ,
  mapPool,
  throttleSummary,
  type EopResult,
} from "./eop_api";
import { EopDossierStore, type DossierKind } from "./eop_dossier_store";
import { refreshReason, type RefreshReason } from "./eop_refresh";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORE_FILE = path.resolve(
  __dirname,
  "../../raw_data/procurement/eop_dossier.sqlite",
);

/** Measured safe at concurrency 6 (8.97 req/s, no throttling, latency stable across
 *  a 300-call burst). Do not raise without re-measuring — this is a shared public
 *  register, and the plan's §2.1 figure is the only evidence we have. */
const CONCURRENCY = 6;

/**
 * One tier-A crawl per store. Two would fetch the same subjects twice and contend
 * for the SQLite write lock; since the crawl joined the pipeline (the eop_dossier
 * handler) a scheduled run can land while an operator's backfill is still going.
 * Returns null when a live process holds the lock; a lock left by a dead one is
 * taken over.
 */
const acquireCrawlLock = (store: string): { holder: number } | null => {
  const lock = `${store}.crawl.lock`;
  try {
    fs.writeFileSync(lock, String(process.pid), { flag: "wx" });
  } catch {
    const holder = Number(fs.readFileSync(lock, "utf8"));
    try {
      if (holder > 0) {
        process.kill(holder, 0); // throws when no such process
        return { holder };
      }
    } catch {
      /* stale: the holder died without releasing */
    }
    fs.writeFileSync(lock, String(process.pid));
  }
  process.on("exit", () => {
    try {
      if (fs.readFileSync(lock, "utf8") === String(process.pid))
        fs.unlinkSync(lock);
    } catch {
      /* already gone */
    }
  });
  return null;
};

/** The five tender-keyed methods, in the order the crawl issues them. */
const TENDER_METHODS: { kind: DossierKind; method: string }[] = [
  { kind: "details", method: "GetPublishedTenderDetails" },
  { kind: "announcements", method: "GetPublicTenderAnnouncementsByTenderId" },
  { kind: "contract_items", method: "GetPublishedContractListItems" },
  { kind: "lots", method: "GetPublishedLots" },
  { kind: "exports", method: "GetPublishedTenderExportsByTenderId" },
];

type Counters = {
  answers: number;
  empty: number;
  failures: number;
  skipped: number;
  denied: number;
  /** Stored tenders re-fetched by --refresh-open (eop_refresh.ts), per lane. */
  refreshed: Record<RefreshReason, number>;
  /** `<kind> <reason>[ <status>]` → count, so a summary names WHAT failed. A dry
   *  run writes no failure rows, so without this its failures are unreadable. */
  failuresBy: Map<string, number>;
};

const newCounters = (): Counters => ({
  answers: 0,
  empty: 0,
  failures: 0,
  skipped: 0,
  denied: 0,
  refreshed: { "award-pending": 0, unsettled: 0 },
  failuresBy: new Map(),
});

/**
 * Store one result under the answers/failures split.
 *
 * `raw` is the exact body text so the store keeps a byte-faithful copy; we re-encode
 * from the parsed value only when the caller had to parse it first.
 */
const record = (
  store: EopDossierStore | null,
  c: Counters,
  kind: DossierKind,
  subjectId: number,
  res: EopResult<unknown>,
  raw: string | null,
): void => {
  if (!res.ok) {
    if (res.reason === "denied") c.denied++;
    c.failures++;
    const key = `${kind} ${res.reason}${res.status ? ` ${res.status}` : ""}`;
    c.failuresBy.set(key, (c.failuresBy.get(key) ?? 0) + 1);
    store?.putFailure(kind, subjectId, res.reason, res.status, res.detail);
    return;
  }
  const body = raw ?? (res.body === null ? "" : JSON.stringify(res.body));
  if (body === "") c.empty++;
  c.answers++;
  store?.putAnswer(kind, subjectId, body, res.status, EOP_API_VERSION);
};

/** eopCall, but also handing back the raw body text for byte-faithful storage. */
const callRaw = async (
  method: string,
  params: Record<string, unknown>,
): Promise<{ res: EopResult<unknown>; raw: string | null }> => {
  const res = await eopCall<unknown>(method, params);
  if (!res.ok) return { res, raw: null };
  return { res, raw: res.body === null ? "" : JSON.stringify(res.body) };
};

const main = async (args: {
  probe: boolean;
  apply: boolean;
  limit?: string;
  fromYear?: string;
  toYear?: string;
  refresh: boolean;
  refreshOpen: boolean;
}): Promise<void> => {
  if (args.apply) {
    const held = acquireCrawlLock(STORE_FILE);
    if (held) {
      // Not a failure: the running crawl is doing this run's work.
      console.log(
        `→ another dossier crawl (pid ${held.holder}) holds the store — nothing to do`,
      );
      return;
    }
  }
  const store = args.apply ? new EopDossierStore(STORE_FILE) : null;
  if (!args.apply)
    console.log("(dry run — nothing is written; pass --apply to store)");

  // Work set: every ЦАИС-era tender we hold. The pre-2020 РОП half has no ЦАИС
  // tenderId and this API does not serve it at all (plan §2).
  const where: string[] = [
    "ocid LIKE 'ocds-e82gsb-%'",
    "tender_id IS NOT NULL",
  ];
  // Validated, not trusted: these land in the SQL text, and a year is a year.
  const year = (raw: string | undefined, flag: string): string | undefined => {
    if (raw === undefined) return undefined;
    if (!/^(20)\d{2}$/.test(raw.trim()))
      throw new Error(
        `${flag} must be a 4-digit year, got ${JSON.stringify(raw)}`,
      );
    return raw.trim();
  };
  const fromYear = year(args.fromYear, "--from-year");
  const toYear = year(args.toYear, "--to-year");
  if (fromYear && toYear && toYear < fromYear)
    throw new Error(
      `empty window: --from-year ${fromYear} > --to-year ${toYear}`,
    );
  if (fromYear) where.push(`publication_date >= '${fromYear}-01-01'`);
  // Inclusive of the whole year, so `--from-year 2021 --to-year 2021` is "2021".
  // Needed because the work set is ordered newest-first, so --limit alone can only
  // ever sample the most recent tenders — every one of which is the current era.
  if (toYear) where.push(`publication_date < '${Number(toYear) + 1}-01-01'`);
  // --probe sets a DEFAULT cap of 200; an explicit --limit still wins, so
  // `--probe --limit 40` means 40 rather than silently ignoring the flag.
  const explicit = args.limit ? parseInt(args.limit, 10) : null;
  const limit =
    explicit && Number.isFinite(explicit) ? explicit : args.probe ? 200 : null;
  // The award-pending lane (eop_refresh.ts) needs two facts about the STORED
  // dossier: its offer deadline and whether it holds a contract. Both are read from
  // the local projection, which the eop_dossier handler reloads right after every
  // crawl, so they lag the store by at most one run. A database without that
  // projection (a fresh clone) simply has no award-pending lane — never a failure.
  const projected =
    args.refreshOpen &&
    (
      await allRows<{ ok: boolean }>(
        `SELECT to_regclass('public.tender_dossier') IS NOT NULL
            AND to_regclass('public.tender_contract_item') IS NOT NULL AS ok`,
      )
    )[0]?.ok === true;
  const rows = await allRows<{
    tender_id: number;
    unp: string;
    publication_date: string | null;
    is_cancelled: boolean | null;
    offer_phase_end: string | null;
    has_contract: boolean | null;
  }>(
    `SELECT t.tender_id, t.unp, t.publication_date, t.is_cancelled,
            ${
              projected
                ? `to_char(d.offer_phase_end AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS offer_phase_end,
            CASE WHEN d.unp IS NULL THEN NULL
                 ELSE EXISTS (SELECT 1 FROM tender_contract_item c WHERE c.unp = t.unp)
            END AS has_contract`
                : `NULL::text AS offer_phase_end, NULL::boolean AS has_contract`
            }
       FROM tenders t
       ${projected ? "LEFT JOIN tender_dossier d ON d.unp = t.unp" : ""}
      WHERE ${where.map((w) => `t.${w}`).join(" AND ")}
      ORDER BY t.publication_date DESC, t.unp
      ${limit ? `LIMIT ${limit}` : ""}`,
  );
  const ids = rows.map((r) => Number(r.tender_id));
  const workRow = new Map(rows.map((r) => [Number(r.tender_id), r]));
  console.log(
    `→ work set: ${ids.length.toLocaleString()} tender(s)` +
      (fromYear || toYear ? ` in ${fromYear ?? "…"}–${toYear ?? "…"}` : "") +
      (limit ? ` (limited)` : ""),
  );

  // Everything the walk below needs to know about a STORED tender, read once from
  // indexes and the small meta table instead of per tender from its bodies. Reading
  // the bodies was 54 min of a 2026-12-08 night that fetched 386 new answers
  // (docs/plans/nightly-speed-v1.md B4). A store written by an older crawler gets
  // its meta rows here, once; that one-off walk costs what every night used to.
  if (store) {
    const t0 = Date.now();
    const n = store.backfillMeta((d, total) => {
      if (d % 20_000 < 2_000 || d === total)
        console.log(
          `  … meta backfill ${d.toLocaleString()}/${total.toLocaleString()}`,
        );
    });
    if (n)
      console.log(
        `→ backfilled ${n.toLocaleString()} meta row(s) in ${Math.round((Date.now() - t0) / 1000)}s (one-time)`,
      );
  }
  const answered = new Map<DossierKind, Set<number>>(
    // Tender kinds only. The two fan-out passes below keep their live has(): one
    // announcement can be listed under two tenders, and only a live check skips
    // the second fetch.
    store ? TENDER_METHODS.map((m) => [m.kind, store.answeredIds(m.kind)]) : [],
  );
  const isStored = (kind: DossierKind, id: number): boolean =>
    answered.get(kind)?.has(id) ?? false;
  const details = store?.detailsMeta() ?? null;
  const children = store?.announcementChildren() ?? null;
  if (store && (!details || !children))
    throw new Error(
      "eop_dossier_meta is incomplete after backfillMeta — refusing to guess fan-out ids",
    );

  const c = newCounters();
  const orgIds = new Set<number>();
  const annIds: number[] = [];
  let done = 0;

  await mapPool(ids, CONCURRENCY, async (tenderId) => {
    // --refresh-open: a stored tender whose dossier was fetched before it could
    // have settled is re-fetched WHOLE (all five kinds), so its award trail and its
    // details stay one vintage. A dry run has no store and so selects nothing.
    const dm = details?.get(tenderId);
    const wr = workRow.get(tenderId);
    const reason =
      args.refreshOpen && store
        ? refreshReason({
            publishedAt: wr?.publication_date,
            fetchedAt: dm?.fetchedAt ?? null,
            explicitStatus: dm?.explicitStatus,
            cancelled: wr?.is_cancelled,
            offerPhaseEnd: wr?.offer_phase_end,
            hasContract: wr?.has_contract,
          })
        : null;
    const stale = reason !== null;
    if (reason) c.refreshed[reason]++;
    for (const { kind, method } of TENDER_METHODS) {
      if (!args.refresh && !stale && isStored(kind, tenderId)) {
        c.skipped++;
        // Still need the ids the later passes fan out over: from meta, not bodies.
        if (kind === "details") {
          if (dm?.orgId) orgIds.add(dm.orgId);
        } else if (kind === "announcements") {
          for (const id of children?.get(tenderId) ?? []) annIds.push(id);
        }
        continue;
      }
      const { res, raw } = await callRaw(method, {
        tenderId,
        ianaTimeZone: IANA_TZ,
      });
      record(store, c, kind, tenderId, res, raw);
      if (!res.ok) continue;
      if (kind === "details") {
        const d = res.body as { OrganizationId?: number } | null;
        if (d?.OrganizationId) orgIds.add(Number(d.OrganizationId));
      } else if (kind === "announcements") {
        for (const x of (res.body as { Id?: number }[] | null) ?? [])
          if (x?.Id) annIds.push(Number(x.Id));
      }
    }
    done++;
    if (done % 500 === 0)
      console.log(
        `  … ${done.toLocaleString()}/${ids.length.toLocaleString()} tenders ` +
          `(${c.answers.toLocaleString()} answers, ${c.failures} failures, ${c.skipped.toLocaleString()} cached)`,
      );
  });

  // Fan-out 1: one call per announcement for its document manifest. This is where
  // the протокол file names/sizes/md5 come from — we link to them, never fetch them.
  console.log(
    `→ announcement documents: ${annIds.length.toLocaleString()} announcement(s)`,
  );
  await mapPool(annIds, CONCURRENCY, async (annId) => {
    if (!args.refresh && store?.has("announcement_docs", annId)) {
      c.skipped++;
      return;
    }
    const { res, raw } = await callRaw("RetrieveTenderAnnouncementDocuments", {
      tenderAnnouncementId: annId,
    });
    record(store, c, "announcement_docs", annId, res, raw);
  });

  // Fan-out 2: buyer profiles. ~2k distinct organisations across 127k tenders, so
  // this is nearly free — and it carries the address that the flat ЦАИС feed omits,
  // which is why those awarders never resolve to an EKATTE today.
  const orgList = [...orgIds];
  console.log(
    `→ buyer profiles: ${orgList.length.toLocaleString()} organisation(s)`,
  );
  await mapPool(orgList, CONCURRENCY, async (orgId) => {
    if (!args.refresh && store?.has("buyer_profile", orgId)) {
      c.skipped++;
      return;
    }
    const { res, raw } = await callRaw(
      "GetPublicBuyerProfileBasicInformation",
      {
        organizationId: orgId,
      },
    );
    record(store, c, "buyer_profile", orgId, res, raw);
  });

  console.log(
    `\n✓ ${c.answers.toLocaleString()} answer(s) (${c.empty.toLocaleString()} empty), ` +
      `${c.failures.toLocaleString()} failure(s)` +
      (c.denied
        ? ` (${c.denied} DENIED — a method left the anonymous surface!)`
        : "") +
      `, ${c.skipped.toLocaleString()} already cached` +
      (args.refreshOpen
        ? `, ${(c.refreshed["award-pending"] + c.refreshed.unsettled).toLocaleString()} stored tender(s) re-fetched ` +
          `(${c.refreshed["award-pending"].toLocaleString()} award-pending, ${c.refreshed.unsettled.toLocaleString()} unsettled)`
        : ""),
  );
  for (const [key, n] of [...c.failuresBy].sort((a, b) => b[1] - a[1]))
    console.log(`  ✗ ${n} × ${key}`);
  const throttled = throttleSummary();
  if (throttled) console.log(throttled);
  if (c.denied)
    console.log(
      "  ⚠ a `denied` result means the register stopped serving a method anonymously.\n" +
        "    Re-probe the surface before trusting the rest of this run (plan §1.1).",
    );
  if (store) {
    // counts(), not stats(): stats() also counts empty bodies and tier-B text, which
    // is a scan of the bodies — the summary line was 16 min of a 2026-12-08 night.
    const s = store.counts();
    console.log(
      `  store: ${s.answers.toLocaleString()} answers, ${s.failures.toLocaleString()} failures, ` +
        `kinds ${JSON.stringify(s.byKind)}`,
    );
    store.close();
  }
  // Fail loudly for an unattended run: a denial means a method left the anonymous
  // surface, and a run in which EVERY call failed is the wrong exit (ЦАИС answers
  // only a Bulgarian one) rather than a quiet day.
  if (c.denied) process.exitCode = 1;
  else if (c.failures > 0 && c.answers === 0) {
    console.log(
      "  ✗ every call failed — check the exit country (ЦАИС serves only a Bulgarian one)",
    );
    process.exitCode = 1;
  }
};

const cli = command({
  name: "ingest_eop_dossier",
  args: {
    probe: flag({
      type: optional(boolean),
      long: "probe",
      description:
        "200 most recent tenders only — surface check before a full crawl.",
      defaultValue: () => false,
    }),
    apply: flag({
      type: optional(boolean),
      long: "apply",
      description: "Write to the raw store (omit for a dry run).",
      defaultValue: () => false,
    }),
    refresh: flag({
      type: optional(boolean),
      long: "refresh",
      description: "Re-fetch subjects already answered (default: resume).",
      defaultValue: () => false,
    }),
    refreshOpen: flag({
      type: optional(boolean),
      long: "refresh-open",
      description:
        "Also re-fetch stored tenders fetched before they could settle (<24 months old at fetch, >90 days ago, not cancelled/archived). See eop_refresh.ts.",
      defaultValue: () => false,
    }),
    limit: option({
      type: optional(string),
      long: "limit",
      description: "Cap the tender work set (most recent first).",
    }),
    fromYear: option({
      type: optional(string),
      long: "from-year",
      description: "Only tenders published in/after this year, e.g. 2024.",
    }),
    toYear: option({
      type: optional(string),
      long: "to-year",
      description: "Only tenders published in/before this year (inclusive).",
    }),
  },
  handler: (args) =>
    main({
      probe: !!args.probe,
      apply: !!args.apply,
      refresh: !!args.refresh,
      refreshOpen: !!args.refreshOpen,
      limit: args.limit,
      fromYear: args.fromYear,
      toYear: args.toYear,
    }),
});

run(cli, process.argv.slice(2));
