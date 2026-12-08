// Raw store for the pitay.government.bg crawl: one gzip'd HTTP body per
// application id. node:sqlite, single file, gitignored, never uploaded — the
// loader re-parses it, so a parser fix needs no re-crawl.
//
// ANSWERS ONLY in `pitay_page`: a 200 with an application, or the platform's real
// not-found page (a removed or never-published id, stored with byte_len = 0 so a
// resume does not re-ask). Anything else — network errors, 5xx, a 200 that is not
// an application — goes to `pitay_failed` and is retried on the next run.

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { parseApplication, redactRequester } from "./pitay_parse";

export const DEFAULT_STORE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../raw_data/zdoi/pitay.sqlite",
);

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous  = NORMAL;
PRAGMA secure_delete = ON;
CREATE TABLE IF NOT EXISTS pitay_page (
  id          INTEGER PRIMARY KEY,
  http_status INTEGER NOT NULL,
  body_gz     BLOB    NOT NULL,
  byte_len    INTEGER NOT NULL,
  status      TEXT,              -- the application status as parsed at fetch time
  fetched_at  TEXT    NOT NULL
);
CREATE TABLE IF NOT EXISTS pitay_failed (
  id         INTEGER PRIMARY KEY,
  reason     TEXT    NOT NULL,
  failed_at  TEXT    NOT NULL
);
`;

export class PitayStore {
  readonly db: DatabaseSync;
  constructor(file = DEFAULT_STORE) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(SCHEMA);
    this.migrate();
  }

  /** Columns the refresh schedule reads, added to stores written before it.
   *  `submitted_on` is the application's own „Дата на подаване" (its age);
   *  `status_since` is when the crawl first saw the CURRENT status. Both are
   *  backfilled once: submitted_on by re-parsing the stored body, status_since
   *  from fetched_at — the earliest moment we can vouch for. */
  private migrate() {
    const cols = new Set(
      (
        this.db.prepare("PRAGMA table_info(pitay_page)").all() as {
          name: string;
        }[]
      ).map((c) => c.name),
    );
    if (!cols.has("status_since")) {
      this.db.exec("ALTER TABLE pitay_page ADD COLUMN status_since TEXT");
      this.db.exec("UPDATE pitay_page SET status_since = fetched_at");
    }
    if (!cols.has("submitted_on")) {
      this.db.exec("ALTER TABLE pitay_page ADD COLUMN submitted_on TEXT");
      const rows = this.db
        .prepare("SELECT id, body_gz FROM pitay_page WHERE http_status = 200")
        .iterate() as Iterable<{ id: number; body_gz: Uint8Array }>;
      const upd = this.db.prepare(
        "UPDATE pitay_page SET submitted_on = ? WHERE id = ?",
      );
      const todo: [string, number][] = [];
      for (const r of rows) {
        const app = parseApplication(
          gunzipSync(r.body_gz).toString("utf8"),
          r.id,
        );
        if (app?.submittedOn) todo.push([app.submittedOn, r.id]);
      }
      this.db.exec("BEGIN");
      for (const [d, id] of todo) upd.run(d, id);
      this.db.exec("COMMIT");
    }
  }

  /** Store one answer. The body is redacted HERE, the store's only write path, so
   *  a requester's name or contacts never reach disk (see pitay_parse PRIVACY). */
  put(id: number, httpStatus: number, body: string, status: string | null) {
    const safe = redactRequester(body);
    const now = new Date().toISOString();
    const submittedOn =
      httpStatus === 200
        ? (parseApplication(body, id)?.submittedOn ?? null)
        : null;
    this.db
      .prepare(
        `INSERT INTO pitay_page (id, http_status, body_gz, byte_len, status, fetched_at, status_since, submitted_on)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET http_status = excluded.http_status,
           body_gz = excluded.body_gz, byte_len = excluded.byte_len,
           status_since = CASE WHEN pitay_page.status IS excluded.status
                               THEN coalesce(pitay_page.status_since, excluded.status_since)
                               ELSE excluded.status_since END,
           status = excluded.status, fetched_at = excluded.fetched_at,
           submitted_on = coalesce(excluded.submitted_on, pitay_page.submitted_on)`,
      )
      .run(
        id,
        httpStatus,
        gzipSync(Buffer.from(safe, "utf8")),
        httpStatus === 200 ? Buffer.byteLength(safe) : 0,
        status,
        now,
        now,
        submittedOn,
      );
    this.db.prepare("DELETE FROM pitay_failed WHERE id = ?").run(id);
  }

  fail(id: number, reason: string) {
    this.db
      .prepare(
        `INSERT INTO pitay_failed (id, reason, failed_at) VALUES (?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET reason = excluded.reason, failed_at = excluded.failed_at`,
      )
      .run(id, reason.slice(0, 500), new Date().toISOString());
  }

  /** Re-apply the redaction to every stored page — for pages written before a
   *  redaction rule existed. Returns how many pages changed. */
  redactExisting(): number {
    let changed = 0;
    const ids = (
      this.db
        .prepare(
          "SELECT id FROM pitay_page WHERE http_status = 200 ORDER BY id",
        )
        .all() as { id: number }[]
    ).map((r) => r.id);
    const read = this.db.prepare("SELECT body_gz FROM pitay_page WHERE id = ?");
    const update = this.db.prepare(
      "UPDATE pitay_page SET body_gz = ?, byte_len = ? WHERE id = ?",
    );
    // One page at a time, so memory does not grow with the store.
    for (const id of ids) {
      const row = read.get(id) as { body_gz: Uint8Array };
      const html = gunzipSync(row.body_gz).toString("utf8");
      const safe = redactRequester(html);
      if (safe === html) continue;
      update.run(
        gzipSync(Buffer.from(safe, "utf8")),
        Buffer.byteLength(safe),
        id,
      );
      changed++;
    }
    // An UPDATE leaves the old bytes in the WAL and in free pages; purge them so
    // the redacted contacts are not recoverable from the file.
    if (changed) {
      this.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      this.db.exec("VACUUM");
    }
    return changed;
  }

  /** Ids already answered (200 or 404). */
  answeredIds(): Set<number> {
    const rows = this.db.prepare("SELECT id FROM pitay_page").all() as {
      id: number;
    }[];
    return new Set(rows.map((r) => r.id));
  }

  /** Ids to re-read on a refresh, per `isRefreshDue` (the schedule lives
   *  there, as a pure function, so it is testable on any date). */
  refreshIds(
    finals: ReadonlySet<string>,
    now: Date = new Date(),
    schedule: RefreshSchedule = DEFAULT_SCHEDULE,
  ): number[] {
    const rows = this.db
      .prepare(
        "SELECT id, status, fetched_at, submitted_on FROM pitay_page WHERE http_status = 200 ORDER BY id",
      )
      .all() as {
      id: number;
      status: string | null;
      fetched_at: string;
      submitted_on: string | null;
    }[];
    return rows
      .filter((r) =>
        isRefreshDue(
          {
            id: r.id,
            status: r.status,
            fetchedAt: r.fetched_at,
            submittedOn: r.submitted_on,
          },
          finals,
          now,
          schedule,
        ),
      )
      .map((r) => r.id);
  }

  /** Ids stored as missing. */
  missingIds(): number[] {
    const rows = this.db
      .prepare("SELECT id FROM pitay_page WHERE http_status = 404 ORDER BY id")
      .all() as { id: number }[];
    return rows.map((r) => r.id);
  }

  /** Every stored 200 page, in id order. */
  *pages(): Generator<{ id: number; html: string; fetchedAt: string }> {
    const it = this.db
      .prepare(
        "SELECT id, body_gz, fetched_at FROM pitay_page WHERE http_status = 200 ORDER BY id",
      )
      .iterate() as Iterable<{
      id: number;
      body_gz: Uint8Array;
      fetched_at: string;
    }>;
    for (const r of it)
      yield {
        id: r.id,
        html: gunzipSync(r.body_gz).toString("utf8"),
        fetchedAt: r.fetched_at,
      };
  }

  counts(): { pages: number; missing: number; failed: number } {
    const one = (sql: string) =>
      Number((this.db.prepare(sql).get() as { n: number }).n);
    return {
      pages: one("SELECT count(*) n FROM pitay_page WHERE http_status = 200"),
      missing: one("SELECT count(*) n FROM pitay_page WHERE http_status = 404"),
      failed: one("SELECT count(*) n FROM pitay_failed"),
    };
  }

  close() {
    this.db.close();
  }
}

export const storeExists = (file = DEFAULT_STORE): boolean =>
  fs.existsSync(file);

/** How often a stored application is re-read on `--refresh`.
 *
 *  Until 2026-12-08 the rule was „every non-final page every run, every final
 *  page once 30 days old": ~6,100 pages and ~95 min a night, 4,451 of them
 *  „Непроизнесени в срок" that rarely move — and because the first crawl
 *  stamped 16,984 pages on ONE day, all of them would have come due together on
 *  2026-12-24 (a ~6 h night). Now:
 *
 *  - an OPEN request (not final, not „Непроизнесени в срок") younger than
 *    `openDailyDays` since submission is re-read every run — that is when
 *    statuses actually move (the ЗДОИ deadline is 14 days, +10 on extension);
 *  - an older open request every `slowDays` days;
 *  - a „Непроизнесени в срок" every `overdueDays` days — a late answer is
 *    possible but rare, and these are ~20% of the store;
 *  - a FINAL request every `finalDays` days (a body can still re-open it).
 *
 *  The periodic re-reads are SPREAD: an id is due on the day where
 *  `id mod period == day mod period`, once at least `period` days old, so each
 *  night carries ~1/period of the bucket instead of a cliff. A page older than
 *  twice its period is due regardless, so a skipped night cannot strand it. */
export interface RefreshSchedule {
  openDailyDays: number;
  slowDays: number;
  overdueDays: number;
  finalDays: number;
}

export const DEFAULT_SCHEDULE: RefreshSchedule = {
  openDailyDays: 45,
  slowDays: 7,
  overdueDays: 30,
  finalDays: 90,
};

/** A late answer is still possible, but rare enough for its own monthly lane. */
export const OVERDUE_STATUS = "Непроизнесени в срок";

const DAY_MS = 86_400_000;

export const isRefreshDue = (
  row: {
    id: number;
    status: string | null;
    fetchedAt: string;
    submittedOn: string | null;
  },
  finals: ReadonlySet<string>,
  now: Date,
  schedule: RefreshSchedule = DEFAULT_SCHEDULE,
): boolean => {
  const nowMs = now.getTime();
  const final = !!row.status && finals.has(row.status);
  const overdue = row.status === OVERDUE_STATUS;
  if (!final && !overdue) {
    // Unknown age (no parsed date, or no status) counts as young: re-read.
    const submitted = row.submittedOn ? Date.parse(row.submittedOn) : NaN;
    if (
      !row.status ||
      Number.isNaN(submitted) ||
      nowMs - submitted < schedule.openDailyDays * DAY_MS
    )
      return true;
  }
  const period = final
    ? schedule.finalDays
    : overdue
      ? schedule.overdueDays
      : schedule.slowDays;
  const age = (nowMs - Date.parse(row.fetchedAt)) / DAY_MS;
  if (!(age >= period)) return Number.isNaN(age); // unparseable stamp: re-read
  if (age >= 2 * period) return true;
  const day = Math.floor(nowMs / DAY_MS);
  return row.id % period === day % period;
};
