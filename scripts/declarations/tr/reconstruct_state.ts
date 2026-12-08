/**
 * Phase 4 — full TR state reconstruction.
 *
 * Streams every daily filing (chronologically) through the parser + replay,
 * then writes the resulting Map<uic, TrCompanyState> to SQLite.
 *
 * Two source modes:
 *
 *   1. **Zip mode.** When `raw_data/tr/all-resources.json.zip` exists, list
 *      its entries, sort by date parsed from the filename, and stream each
 *      JSON entry. No on-disk extraction required.
 *
 *   2. **Folder mode.** When the zip isn't there, fall back to per-day files
 *      under `raw_data/tr/daily/*.json` (i.e. an --incremental-only setup, or
 *      the smoke-test path).
 *
 * Memory: state is held in-memory during the whole replay. Each company holds
 * a Map of person records (active + erased). For the full ~1.5 M-company
 * Bulgarian commerce registry, expect ~1–2 GB peak — bump `--max-old-space`
 * (the CLI does this automatically when invoked via `pnpm run tr:reconstruct`).
 */

import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import fs from "fs";
import path from "path";
import { Open as Unzip } from "unzipper";
import { parseTrDailyFiling } from "./parse_daily_filing";
import { replayEvents } from "./state_replay";
import type {
  TrChangeEvent,
  TrCompanyState,
  TrPersonState,
  TrRole,
} from "./types";
import {
  ensureStateSchema,
  replaceCompanies,
  writeStateToSqlite,
} from "./sqlite_writer";

/**
 * Bump on ANY change to how a daily filing becomes state (parser, replay, writer):
 * a state file stamped with another version is rebuilt in full rather than extended,
 * because the incremental path only replays the NEW days and would leave every older
 * company on the old projection. Same role as PROJECTION_VERSION in the dossier loader.
 */
export const TR_PROJECTION_VERSION = "1";

export type ReconstructOpts = {
  rawFolder: string;
  /** Output SQLite path. Defaults to `<rawFolder>/tr/state.sqlite`. */
  outPath?: string;
  /** Optional cap on number of source files (for smoke tests). */
  limit?: number;
  /** Print a progress line every N files. Default 50. */
  progressEvery?: number;
};

export type ReconstructResult = {
  outPath: string;
  filesProcessed: number;
  totalEvents: number;
  companies: number;
  persons: number;
  source: "zip" | "folder" | "merged";
};

type Source = {
  kind: "zip" | "folder" | "merged";
  /** isoDate, sorted ascending (oldest → newest). */
  ordered: Array<{ isoDate: string; read: () => Promise<unknown> }>;
};

// Accept both `YYYY-MM-DD` (used by --incremental writes) and the bare
// `YYYYMMDD` form that the bulk zip archive uses (e.g. `20210308.json`).
const ISO_DATE_FROM_FILENAME = /(\d{4})-?(\d{2})-?(\d{2})/;

const isoDateFromMatch = (m: RegExpExecArray): string =>
  `${m[1]}-${m[2]}-${m[3]}`;

const fmtBytes = (n: number): string => {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
};

const collectFromZip = async (zipPath: string): Promise<Source> => {
  console.log(
    `[tr/reconstruct] zip mode: ${zipPath} (${fmtBytes(fs.statSync(zipPath).size)})`,
  );
  const directory = await Unzip.file(zipPath);
  const entries = directory.files
    .map((f) => ({
      file: f,
      isoMatch: ISO_DATE_FROM_FILENAME.exec(f.path),
    }))
    .filter(
      (e): e is { file: typeof e.file; isoMatch: RegExpExecArray } =>
        !!e.isoMatch,
    );

  entries.sort((a, b) =>
    isoDateFromMatch(a.isoMatch) < isoDateFromMatch(b.isoMatch) ? -1 : 1,
  );
  console.log(`[tr/reconstruct]   ${entries.length} dated entries in archive`);

  return {
    kind: "zip",
    ordered: entries.map((e) => ({
      isoDate: isoDateFromMatch(e.isoMatch),
      read: async () => {
        const buf = await e.file.buffer();
        return JSON.parse(buf.toString("utf-8"));
      },
    })),
  };
};

const collectFromFolder = (folder: string): Source => {
  console.log(`[tr/reconstruct] folder mode: ${folder}`);
  const all = fs
    .readdirSync(folder)
    .filter((f) => f.endsWith(".json"))
    .map((name) => ({ name, isoMatch: ISO_DATE_FROM_FILENAME.exec(name) }))
    .filter(
      (e): e is { name: string; isoMatch: RegExpExecArray } => !!e.isoMatch,
    );
  all.sort((a, b) =>
    isoDateFromMatch(a.isoMatch) < isoDateFromMatch(b.isoMatch) ? -1 : 1,
  );
  console.log(`[tr/reconstruct]   ${all.length} dated files`);
  return {
    kind: "folder",
    ordered: all.map((e) => ({
      isoDate: isoDateFromMatch(e.isoMatch),
      read: async () =>
        JSON.parse(fs.readFileSync(path.join(folder, e.name), "utf-8")),
    })),
  };
};

// Merge every available source — the bulk zip AND the daily/ folder — into one
// chronological stream. data.egov.bg prunes old daily resources from its
// listing, so the cached daily/ folder is the only surviving copy of
// pre-2022-09 filings, while a fresh bulk zip covers 2022-09 onward; replaying
// both yields the widest possible window. A day present in both sources is the
// same immutable filing — dedupe by isoDate, first-seen (zip) wins.
const resolveSource = async (rawFolder: string): Promise<Source> => {
  const zipJson = path.join(rawFolder, "tr", "all-resources.json.zip");
  const dailyFolder = path.join(rawFolder, "tr", "daily");

  const parts: Source[] = [];
  if (fs.existsSync(zipJson)) parts.push(await collectFromZip(zipJson));
  if (fs.existsSync(dailyFolder)) parts.push(collectFromFolder(dailyFolder));

  if (parts.length === 0) {
    throw new Error(
      `[tr/reconstruct] no source found. Run \`pnpm exec tsx scripts/declarations/tr/cli.ts --bulk\` ` +
        `(preferred) or \`--incremental\` to populate ${rawFolder}/tr/.`,
    );
  }
  if (parts.length === 1) return parts[0];

  const byDate = new Map<string, Source["ordered"][number]>();
  for (const part of parts) {
    for (const entry of part.ordered) {
      if (!byDate.has(entry.isoDate)) byDate.set(entry.isoDate, entry);
    }
  }
  const ordered = Array.from(byDate.values()).sort((a, b) =>
    a.isoDate < b.isoDate ? -1 : 1,
  );
  console.log(
    `[tr/reconstruct] merged ${parts.length} sources → ${ordered.length} distinct day(s)`,
  );
  return { kind: "merged", ordered };
};

export const reconstructState = async (
  opts: ReconstructOpts,
): Promise<ReconstructResult> => {
  const outPath =
    opts.outPath ?? path.join(opts.rawFolder, "tr", "state.sqlite");
  const progressEvery = opts.progressEvery ?? 50;
  const source = await resolveSource(opts.rawFolder);
  const ordered = opts.limit
    ? source.ordered.slice(0, opts.limit)
    : source.ordered;

  console.log(
    `[tr/reconstruct] replaying ${ordered.length} day(s) → ${outPath}`,
  );

  const state = new Map<string, TrCompanyState>();
  let totalEvents = 0;
  const t0 = Date.now();

  for (let i = 0; i < ordered.length; i++) {
    const day = ordered[i];
    let events: TrChangeEvent[];
    try {
      const json = await day.read();
      events = parseTrDailyFiling(json);
    } catch (err) {
      console.warn(
        `[tr/reconstruct] ${day.isoDate}: failed to read/parse — ${(err as Error).message}; skipping`,
      );
      continue;
    }
    // Sort within-file by filingDate so the inter-file ordering is preserved
    // and out-of-order Adds within a single day apply correctly.
    events.sort((a, b) =>
      (a.filingDate || "").localeCompare(b.filingDate || ""),
    );
    replayEvents(events, state);
    totalEvents += events.length;

    if ((i + 1) % progressEvery === 0 || i === ordered.length - 1) {
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(
        `[tr/reconstruct]   ${i + 1}/${ordered.length} day(s), ` +
          `${state.size.toLocaleString()} companies, ` +
          `${totalEvents.toLocaleString()} events, ${elapsed}s`,
      );
    }
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const writeRes = writeStateToSqlite({
    outPath,
    state,
    sourceLabel: `${source.kind}:${ordered.length} day(s)`,
    // The incremental bookkeeping: a fresh state id (a Postgres load keyed to the
    // previous file must reload in full), generation 0, and every day replayed.
    meta: {
      state_id: randomUUID(),
      gen: "0",
      applied_days: JSON.stringify(ordered.map((d) => d.isoDate)),
      projection_version: TR_PROJECTION_VERSION,
    },
  });

  console.log(
    `[tr/reconstruct] done in ${((Date.now() - t0) / 1000).toFixed(1)}s — ` +
      `${writeRes.companies.toLocaleString()} companies, ${writeRes.persons.toLocaleString()} person rows`,
  );

  return {
    outPath: writeRes.outPath,
    filesProcessed: ordered.length,
    totalEvents,
    companies: writeRes.companies,
    persons: writeRes.persons,
    source: source.kind,
  };
};

// ── Incremental replay (docs/plans/nightly-speed-v1.md B3) ────────────────────
//
// The full reconstruct replays every daily filing since 2021 to rebuild a state that
// a night's filing changes for a few thousand companies. The replay is event-sourced
// in date order, so appending the new days to the stored state of the companies they
// touch is the same computation, restricted. It is only taken when that holds:
// the stored file carries this TR_PROJECTION_VERSION, every day it replayed is still
// a source, and every new day is LATER than all of them (a gap day fetched late must
// be replayed in order, which only a full rebuild does).

export type IncrementalResult =
  | {
      mode: "incremental";
      outPath: string;
      newDays: string[];
      /** Companies whose rows were rewritten. */
      touched: Set<string>;
      gen: number;
      totalEvents: number;
    }
  | { mode: "full-required"; reason: string };

const readMeta = (db: DatabaseSync): Map<string, string> =>
  new Map(
    (
      db.prepare("SELECT key, value FROM meta").all() as Array<{
        key: string;
        value: string;
      }>
    ).map((r) => [r.key, r.value]),
  );

/** Rebuild the replay state of `uics` from the stored DAILY-FEED rows (the CR
 *  projection's rows are left out — the caller re-projects those companies). */
export const loadCompanyStates = (
  db: DatabaseSync,
  uics: ReadonlySet<string>,
): Map<string, TrCompanyState> => {
  const state = new Map<string, TrCompanyState>();
  const ids = JSON.stringify([...uics]);
  const companies = db
    .prepare(
      `SELECT uic, name, legal_form, seat, subject_of_activity, funds_amount,
              funds_currency, status, last_updated, objectives, means,
              public_benefit, private_benefit, seat_source, subject_source
         FROM companies WHERE uic IN (SELECT value FROM json_each(?))`,
    )
    .all(ids) as Array<Record<string, string | number | null>>;
  for (const r of companies) {
    const str = (v: string | number | null) => (v == null ? null : String(v));
    const bool = (v: string | number | null) => (v == null ? null : v === 1);
    state.set(String(r.uic), {
      uic: String(r.uic),
      name: str(r.name),
      legalForm: str(r.legal_form),
      // A CR gap-fill is not feed state: the replay starts from the feed's own
      // (absent) value and the projection re-fills it afterwards.
      seat: r.seat_source === "cr" ? null : str(r.seat),
      subjectOfActivity:
        r.subject_source === "cr" ? null : str(r.subject_of_activity),
      funds:
        r.funds_amount == null && r.funds_currency == null
          ? null
          : {
              // The writer stores a non-numeric amount as NULL beside its currency;
              // "NaN" round-trips to NULL again, where "" would become 0.
              amount: r.funds_amount == null ? "NaN" : String(r.funds_amount),
              currency: str(r.funds_currency) ?? "",
            },
      status: (str(r.status) ?? "unknown") as TrCompanyState["status"],
      lastUpdated: str(r.last_updated),
      objectives: str(r.objectives),
      means: str(r.means),
      publicBenefit: bool(r.public_benefit),
      privateBenefit: bool(r.private_benefit),
      persons: new Map(),
    });
  }
  const persons = db
    .prepare(
      `SELECT uic, role, name, name_norm, position_label, country, share_amount,
              share_currency, record_id, group_id, field_ident, added_at, erased_at
         FROM company_persons
        WHERE uic IN (SELECT value FROM json_each(?)) AND persons_source IS NULL
        -- the writer's insertion order, which is the full replay's Map order
        ORDER BY uic, rowid`,
    )
    .all(ids) as Array<Record<string, string | number | null>>;
  for (const r of persons) {
    const c = state.get(String(r.uic));
    if (!c) continue;
    const p: TrPersonState = {
      role: String(r.role) as TrRole,
      name: String(r.name),
      nameNormalized: String(r.name_norm),
      positionLabel: r.position_label == null ? null : String(r.position_label),
      country: r.country == null ? null : String(r.country),
      shareAmount: r.share_amount == null ? null : Number(r.share_amount),
      shareCurrency: r.share_currency == null ? null : String(r.share_currency),
      recordId: String(r.record_id),
      groupId: r.group_id == null ? null : String(r.group_id),
      fieldIdent: String(r.field_ident),
      addedAt: r.added_at == null ? null : String(r.added_at),
      erasedAt: r.erased_at == null ? null : String(r.erased_at),
    };
    c.persons.set(`${p.recordId}|${p.fieldIdent}`, p);
  }
  return state;
};

/** Mark `uics` as changed at generation `gen` (the Postgres load's delta). */
export const stampGeneration = (
  db: DatabaseSync,
  uics: Iterable<string>,
  gen: number,
): void => {
  const up = db.prepare(
    `INSERT INTO uic_gen (uic, gen) VALUES (?, ?)
       ON CONFLICT (uic) DO UPDATE SET gen = excluded.gen`,
  );
  for (const uic of uics) up.run(uic, gen);
};

export const reconstructIncremental = async (
  opts: ReconstructOpts,
): Promise<IncrementalResult> => {
  const outPath =
    opts.outPath ?? path.join(opts.rawFolder, "tr", "state.sqlite");
  if (!fs.existsSync(outPath))
    return { mode: "full-required", reason: "no state file" };
  const db = new DatabaseSync(outPath);
  try {
    ensureStateSchema(db);
    const meta = readMeta(db);
    if (meta.get("projection_version") !== TR_PROJECTION_VERSION)
      return {
        mode: "full-required",
        reason: `projection version ${meta.get("projection_version") ?? "none"} ≠ ${TR_PROJECTION_VERSION}`,
      };
    const appliedRaw = meta.get("applied_days");
    if (!appliedRaw || !meta.get("state_id"))
      return { mode: "full-required", reason: "no replay ledger" };
    const applied = new Set(JSON.parse(appliedRaw) as string[]);
    const source = await resolveSource(opts.rawFolder);
    const available = new Set(source.ordered.map((d) => d.isoDate));
    for (const d of applied)
      if (!available.has(d))
        return { mode: "full-required", reason: `replayed day ${d} is gone` };
    const last = [...applied].sort().at(-1) ?? "";
    const newDays = source.ordered.filter((d) => !applied.has(d.isoDate));
    const early = newDays.find((d) => d.isoDate <= last);
    if (early)
      return {
        mode: "full-required",
        reason: `day ${early.isoDate} arrived after ${last} was replayed`,
      };

    const gen = Number(meta.get("gen") ?? "0") + 1;
    const perDay: TrChangeEvent[][] = [];
    const touched = new Set<string>();
    let totalEvents = 0;
    for (const day of newDays) {
      let events: TrChangeEvent[];
      try {
        events = parseTrDailyFiling(await day.read());
      } catch (err) {
        // Same treatment as the full replay: an unreadable day is skipped there too,
        // and is recorded as applied so both paths agree on what was replayed.
        console.warn(
          `[tr/reconstruct] ${day.isoDate}: failed to read/parse — ${(err as Error).message}; skipping`,
        );
        events = [];
      }
      events.sort((a, b) =>
        (a.filingDate || "").localeCompare(b.filingDate || ""),
      );
      for (const ev of events) touched.add(ev.uic);
      perDay.push(events);
      totalEvents += events.length;
    }

    const state = loadCompanyStates(db, touched);
    for (const events of perDay) replayEvents(events, state);

    db.exec("BEGIN");
    try {
      replaceCompanies(db, touched, state);
      if (touched.size) stampGeneration(db, touched, gen);
      const setMeta = db.prepare(
        "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
      );
      setMeta.run("gen", String(gen));
      setMeta.run(
        "applied_days",
        JSON.stringify([...applied, ...newDays.map((d) => d.isoDate)].sort()),
      );
      setMeta.run("generated_at", new Date().toISOString());
      const counts = db
        .prepare(
          "SELECT (SELECT count(*) FROM companies) AS c, (SELECT count(*) FROM company_persons) AS p",
        )
        .get() as { c: number; p: number };
      setMeta.run("companies", String(counts.c));
      setMeta.run("persons", String(counts.p));
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    console.log(
      `[tr/reconstruct] incremental: ${newDays.length} new day(s), ` +
        `${totalEvents.toLocaleString()} events, ${touched.size.toLocaleString()} companies rewritten (gen ${gen})`,
    );
    return {
      mode: "incremental",
      outPath,
      newDays: newDays.map((d) => d.isoDate),
      touched,
      gen,
      totalEvents,
    };
  } finally {
    db.close();
  }
};

/** Order-independent content hash of a state file's companies + person rows — the
 *  weekly parity check compares the incrementally maintained file with a full
 *  rebuild. Every column is hashed; the generation table and meta are not. */
export const stateContentHash = (
  dbPath: string,
): { companies: number; persons: number; hash: string } => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const h = createHash("sha256");
    let companies = 0;
    let persons = 0;
    for (const r of db
      .prepare("SELECT * FROM companies ORDER BY uic")
      .iterate() as Iterable<Record<string, unknown>>) {
      h.update(JSON.stringify(r));
      companies++;
    }
    for (const r of db
      .prepare(
        "SELECT * FROM company_persons ORDER BY uic, record_id, field_ident",
      )
      .iterate() as Iterable<Record<string, unknown>>) {
      h.update(JSON.stringify(r));
      persons++;
    }
    return { companies, persons, hash: h.digest("hex") };
  } finally {
    db.close();
  }
};
