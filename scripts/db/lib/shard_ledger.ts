// Month-scoped corpus loads (docs/plans/nightly-speed-v1.md B5).
//
// The contracts and tenders corpora live in month shards (`<dir>/YYYY/YYYY-MM.json`),
// and a typical night rewrites a handful of them. The loaders used to stage and merge
// every row; with this ledger they stage only the months whose shard bytes changed
// since the TARGET database last loaded them, and scope their DELETE to those months.
//
// The ledger lives in the target database (`pipeline_input_mark`, one row per month
// plus one for the code), written in the same transaction as the data, so local and
// Cloud SQL each know what THEY hold and an aborted load leaves no stale mark.
//
// Every doubt resolves to a FULL load:
//   - no ledger yet, or the loader's code / schema changed (the code mark);
//   - `--full` or FORCE_REBUILD=1;
//   - Sundays (the weekly safety net the plan requires);
//   - a shard row filed under a month its own date does not give — the scoped DELETE
//     selects database rows by that date, so the two must agree;
//   - more than half the months changed (a scoped load would be no cheaper).
//
// A row that moved between months (a reconcile, a date fix) changes BOTH shard files,
// so both months are reloaded and the move is covered without a special case.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { PoolClient } from "pg";
import {
  forceRebuild,
  readMarksByPrefix,
  replaceMarksByPrefix,
} from "./input_mark";

export type MonthShard = {
  /** YYYY-MM, from the file name. */
  month: string;
  file: string;
  sha: string;
  /** The file's parsed rows. */
  rows: unknown[];
};

/** Read every `YYYY/YYYY-MM.json` shard under `dir`, in month order. */
export const readMonthShards = (dir: string): MonthShard[] => {
  const out: MonthShard[] = [];
  for (const year of readdirSync(dir).sort()) {
    if (!/^\d{4}$/.test(year)) continue;
    const yearDir = path.join(dir, year);
    if (!statSync(yearDir).isDirectory()) continue;
    for (const f of readdirSync(yearDir).sort()) {
      const m = /^(\d{4}-\d{2})\.json$/.exec(f);
      if (!m) continue;
      const file = path.join(yearDir, f);
      const bytes = readFileSync(file);
      out.push({
        month: m[1],
        file,
        sha: createHash("sha256").update(bytes).digest("hex"),
        rows: JSON.parse(bytes.toString("utf8")) as unknown[],
      });
    }
  }
  return out;
};

export type ShardLoadPlan =
  | { mode: "full"; reason: string }
  | { mode: "scoped"; changed: string[] };

const CODE_KEY = "code";

/** Sunday, local time: the weekly full load. */
export const isWeeklyFullDay = (now: Date = new Date()): boolean =>
  now.getDay() === 0;

/**
 * Decide between a full and a month-scoped load. `monthOf` must be the same rule the
 * shard writers file a row under AND the one the caller's scoped DELETE applies to the
 * database row.
 */
export const planShardLoad = async (
  c: PoolClient,
  opts: {
    prefix: string;
    shards: readonly MonthShard[];
    codeSha: string;
    monthOf: (row: unknown) => string;
    now?: Date;
  },
): Promise<ShardLoadPlan> => {
  if (forceRebuild()) return { mode: "full", reason: "forced" };
  if (process.argv.includes("--full"))
    return { mode: "full", reason: "--full" };
  if (isWeeklyFullDay(opts.now)) return { mode: "full", reason: "weekly" };
  for (const s of opts.shards)
    for (const r of s.rows)
      if (opts.monthOf(r) !== s.month)
        return {
          mode: "full",
          reason: `a row in ${s.month}.json is dated ${opts.monthOf(r)}`,
        };
  const marks = await readMarksByPrefix(c, opts.prefix);
  if (marks.get(CODE_KEY) !== opts.codeSha)
    return {
      mode: "full",
      reason: marks.size ? "loader code changed" : "no ledger",
    };
  const onDisk = new Map(opts.shards.map((s) => [s.month, s.sha]));
  const changed = new Set<string>();
  for (const [month, sha] of onDisk)
    if (marks.get(month) !== sha) changed.add(month);
  for (const month of marks.keys())
    if (month !== CODE_KEY && !onDisk.has(month)) changed.add(month);
  if (changed.size * 2 > Math.max(onDisk.size, 1))
    return { mode: "full", reason: `${changed.size} months changed` };
  return { mode: "scoped", changed: [...changed].sort() };
};

/** Record what the target now holds: every shard's sha plus the code mark. */
export const writeShardMarks = (
  c: PoolClient,
  prefix: string,
  shards: readonly MonthShard[],
  codeSha: string,
): Promise<void> =>
  replaceMarksByPrefix(
    c,
    prefix,
    new Map([
      [CODE_KEY, codeSha],
      ...shards.map((s) => [s.month, s.sha] as [string, string]),
    ]),
  );
