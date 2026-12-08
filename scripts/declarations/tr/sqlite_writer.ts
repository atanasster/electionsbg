/**
 * Persist a reconstructed TR `Map<uic, TrCompanyState>` into a SQLite file
 * using Node's built-in `node:sqlite`. Schema matches Phase 4 in
 * docs/plans/mp-financial-connections-slice3-tr-design.md.
 *
 * Querying example (from any consumer):
 *
 *   SELECT uic, role, added_at FROM company_persons
 *   WHERE name_norm = 'ИВАН АНГЕЛОВ АНГЕЛОВ' AND erased_at IS NULL;
 *
 * `node:sqlite` is experimental in Node 22 but stable enough for a single-
 * writer batch import — we open the file, run one big WAL transaction, close.
 */

import fs from "fs";
import { DatabaseSync } from "node:sqlite";
import type { TrCompanyState } from "./types";
import { ownerSharePercents } from "./owner_share";

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous  = NORMAL;
PRAGMA temp_store   = MEMORY;

CREATE TABLE IF NOT EXISTS companies (
  uic            TEXT PRIMARY KEY,
  name           TEXT,
  legal_form     TEXT,
  seat           TEXT,
  subject_of_activity TEXT,   -- предмет на дейност (free text, un-normalised by the register)
  funds_amount   REAL,
  funds_currency TEXT,
  status         TEXT,
  last_updated   TEXT,
  -- ЮЛНЦ (non-profit) metadata; NULL for commercial entities.
  objectives     TEXT,
  means          TEXT,
  public_benefit INTEGER,   -- 1 = общественополезна дейност
  private_benefit INTEGER,  -- 1 = частна дейност
  -- 'cr' when project_cr_deeds.ts gap-filled the seat / предмет from a CR capture,
  -- NULL when the value (or its absence) is the daily feed's. The incremental replay
  -- reads a CR-filled value back as absent, and a later capture may replace it.
  seat_source    TEXT,
  subject_source TEXT
);

-- NB: no person_hash column. The TR open-data dump Indent element
-- contains a hash+salt of the person EGN; we treat it the same as the
-- EGN itself and never persist or expose it. Cross-filing person joins
-- are by name_norm (uppercased plain-text name) only.
CREATE TABLE IF NOT EXISTS company_persons (
  uic            TEXT NOT NULL,
  role           TEXT NOT NULL,
  name           TEXT NOT NULL,
  name_norm      TEXT NOT NULL,
  position_label TEXT,
  country        TEXT,   -- jurisdiction of the person (e.g. "БЪЛГАРИЯ"); not an identifier
  share_percent  REAL,   -- derived by owner_share.ts (twin of tr_owner_share, 003)
  share_amount   REAL,   -- raw declared capital share (дял), currency below
  share_currency TEXT,
  record_id      TEXT NOT NULL,
  group_id       TEXT,
  field_ident    TEXT NOT NULL,
  added_at       TEXT,
  erased_at      TEXT,
  -- Provenance: NULL for rows derived from the daily-filings feed, 'cr' for rows
  -- projected from a full CR Deeds capture (project_cr_deeds.ts). The two coexist
  -- additively — CR fills the pre-2021 owner gap without wiping the feed's history.
  persons_source TEXT,
  PRIMARY KEY (uic, record_id, field_ident)
);

CREATE INDEX IF NOT EXISTS idx_persons_name_norm ON company_persons(name_norm);
CREATE INDEX IF NOT EXISTS idx_persons_uic       ON company_persons(uic);

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- Incremental TR (docs/plans/nightly-speed-v1.md B3): the generation at which each
-- company's rows last changed. A full reconstruct leaves it empty (every company is
-- generation 0); each incremental run bumps meta.gen and stamps the companies it
-- rewrote, so a Postgres load can replace exactly the companies changed since the
-- generation it last loaded.
CREATE TABLE IF NOT EXISTS uic_gen (
  uic TEXT PRIMARY KEY,
  gen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_uic_gen_gen ON uic_gen(gen);
`;

/** Create any table this schema has that an older state file lacks. */
export const ensureStateSchema = (db: DatabaseSync): void => {
  db.exec(SCHEMA);
};

export type WriteSqliteOpts = {
  /** Output DB file. Overwrites any existing file. */
  outPath: string;
  state: Map<string, TrCompanyState>;
  /** Stamped into the `meta` table for traceability. */
  generatedAt?: string;
  sourceLabel?: string;
  /** Extra meta rows (the incremental-replay bookkeeping). */
  meta?: Record<string, string>;
};

export type WriteSqliteResult = {
  outPath: string;
  companies: number;
  persons: number;
};

type Writers = {
  insertCompany: ReturnType<DatabaseSync["prepare"]>;
  insertPerson: ReturnType<DatabaseSync["prepare"]>;
};

const prepareWriters = (db: DatabaseSync): Writers => ({
  insertCompany: db.prepare(
    `INSERT INTO companies
       (uic, name, legal_form, seat, subject_of_activity, funds_amount, funds_currency,
        status, last_updated, objectives, means, public_benefit, private_benefit)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ),
  insertPerson: db.prepare(
    `INSERT INTO company_persons
       (uic, role, name, name_norm, position_label, country, share_percent,
        share_amount, share_currency,
        record_id, group_id, field_ident, added_at, erased_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ),
});

/** Write one company and its person rows. Returns the person-row count. */
const writeCompany = (w: Writers, c: TrCompanyState): number => {
  const fundsAmount = c.funds ? Number(c.funds.amount) : null;
  const fundsCurrency = c.funds ? c.funds.currency : null;
  w.insertCompany.run(
    c.uic,
    c.name,
    c.legalForm,
    c.seat,
    c.subjectOfActivity,
    fundsAmount != null && Number.isFinite(fundsAmount) ? fundsAmount : null,
    fundsCurrency,
    c.status,
    c.lastUpdated,
    c.objectives,
    c.means,
    c.publicBenefit == null ? null : c.publicBenefit ? 1 : 0,
    c.privateBenefit == null ? null : c.privateBenefit ? 1 : 0,
  );
  let persons = 0;
  // ⚠️ The percentage rule lives in owner_share.ts, NOT here, and it is the twin
  // of tr_owner_share (003). Until 2026-08-20 this loop summed every non-erased
  // owner record — but the feed re-lists the whole partner set on each capital
  // change and never erases the prior vintage, so the denominator held a
  // company's cap table once per filing it ever made, and after the euro
  // changeover it added лв to EUR as bare numbers. БИЛЯНА ООД (104119056) came
  // out at 26% + 8% against a real 75.5% + 24.5%.
  //
  // ⚠️ THIS VALUE HAS NO RENDERING CONSUMER LEFT (2026-08-21) AND THE RULE IS STILL
  // LIVE — do not read the first half without the second. It had two: integrate.ts →
  // companies-index.json (retired Tier 5.2) and build_officials_company_links.ts →
  // company_links.json (retired Tier 6.1), whose figures became
  // company_politicians.relations. Both are deleted, and company_politicians is now
  // derived in SQL from the gated person layer instead of loaded from them.
  //
  // What keeps this alive is that `load_tr_pg.ts` COPYs company_persons.share_percent
  // into `tr_person_roles.share` — 441,503 rows — which `tr_owner_share` (003) is then
  // gated against by `tr_owner_share.data.test.ts`. Killing the last renderer did not
  // make the rule dead code; CLAUDE.md's tr_owner_share section says the same.
  const pcts = ownerSharePercents(
    [...c.persons.values()].map((p) => ({
      key: `${p.recordId}|${p.fieldIdent}`,
      name: p.name,
      nameNormalized: p.nameNormalized,
      role: p.role,
      addedAt: p.addedAt,
      erasedAt: p.erasedAt,
      shareAmount: p.shareAmount,
      shareCurrency: p.shareCurrency,
    })),
  );

  for (const p of c.persons.values()) {
    const pct = pcts.get(`${p.recordId}|${p.fieldIdent}`) ?? null;
    w.insertPerson.run(
      c.uic,
      p.role,
      p.name,
      p.nameNormalized,
      p.positionLabel,
      p.country,
      pct,
      p.shareAmount,
      p.shareCurrency,
      p.recordId,
      p.groupId,
      p.fieldIdent,
      p.addedAt,
      p.erasedAt,
    );
    persons++;
  }
  return persons;
};

export const writeStateToSqlite = (
  opts: WriteSqliteOpts,
): WriteSqliteResult => {
  // Always start from a clean DB to avoid stale rows from a previous run.
  if (fs.existsSync(opts.outPath)) fs.unlinkSync(opts.outPath);
  // node:sqlite also writes a -wal/-shm sidecar; remove any stragglers.
  for (const ext of ["-wal", "-shm", "-journal"]) {
    const p = opts.outPath + ext;
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  const db = new DatabaseSync(opts.outPath);
  db.exec(SCHEMA);

  const w = prepareWriters(db);
  const insertMeta = db.prepare(
    `INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`,
  );

  let companies = 0;
  let persons = 0;

  db.exec("BEGIN");
  try {
    for (const c of opts.state.values()) {
      persons += writeCompany(w, c);
      companies++;
    }

    insertMeta.run(
      "generated_at",
      opts.generatedAt ?? new Date().toISOString(),
    );
    if (opts.sourceLabel) insertMeta.run("source_label", opts.sourceLabel);
    insertMeta.run("companies", String(companies));
    insertMeta.run("persons", String(persons));
    for (const [k, v] of Object.entries(opts.meta ?? {})) insertMeta.run(k, v);

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    db.close();
    throw err;
  }

  // Tighten on-disk file (drops free pages from the WAL).
  db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  db.close();

  return { outPath: opts.outPath, companies, persons };
};

/**
 * Replace the rows of `uics` in an existing state file with `states` (a company in
 * `uics` but not in `states` is removed). Every row of those companies goes, the CR
 * projection's included — the caller re-projects them. Runs on an open handle so the
 * caller can fold it into one transaction with its bookkeeping.
 */
export const replaceCompanies = (
  db: DatabaseSync,
  uics: ReadonlySet<string>,
  states: ReadonlyMap<string, TrCompanyState>,
): { companies: number; persons: number } => {
  const w = prepareWriters(db);
  const delCompany = db.prepare("DELETE FROM companies WHERE uic = ?");
  const delPersons = db.prepare("DELETE FROM company_persons WHERE uic = ?");
  let companies = 0;
  let persons = 0;
  for (const uic of uics) {
    delCompany.run(uic);
    delPersons.run(uic);
    const c = states.get(uic);
    if (!c) continue;
    persons += writeCompany(w, c);
    companies++;
  }
  return { companies, persons };
};
