// Evidence for the nightly's operator-item research pass
// (docs/pipeline-operator-triage.md).
//
// The commonest "needs operator" item is not a human task at all: it is a
// watcher flip caused by the probe rather than the upstream — a host that
// answered 403 / timed out for one run, an ETag whose millisecond suffix
// moved while size and Last-Modified did not. Both are invisible in the
// report's one-line instruction and obvious in the watch state's own history,
// so this module diffs that history and says which kind of flip it was.
//
// It only CLASSIFIES. Whether to ack is the agent's call, made with the
// item's `resolve` playbook and recorded with `pipeline:ack --by agent --note`.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { WatchState } from "../watch/types";
import { REPO } from "./state";

export type FlipKind =
  /** Every signature that moved was a failed probe on one side. */
  | "transient"
  /** Only HTTP validator noise moved (an ETag), size/date did not. */
  | "validator-noise"
  /** At least one signature moved between two GOOD probes. */
  | "content"
  /** No per-item signatures to compare: read the detail lines. */
  | "unknown";

export interface SourceFlip {
  source: string;
  lastChanged?: string;
  detail?: string;
  previousDetail?: string;
  kind: FlipKind;
  /** Signature keys that moved, with old → new. */
  moved: { key: string; from: string | null; to: string | null }[];
}

const FAILED = /^(err:|error|status:|timeout|blocked)/i;
// A key absent on one side is NOT a failed probe: a programme year that
// appears (or disappears) is exactly the change the item exists for.
const isFailed = (v: string | null): boolean => v !== null && FAILED.test(v);

/** `len|mod|etag`-shaped signatures: true when only the trailing validator
 *  differs. Conservative — any other shape is not validator noise. */
const onlyValidatorMoved = (a: string, b: string): boolean => {
  const pa = a.split("|");
  const pb = b.split("|");
  if (pa.length < 3 || pa.length !== pb.length) return false;
  return (
    pa.slice(0, -1).join("|") === pb.slice(0, -1).join("|") &&
    pa[pa.length - 1] !== pb[pb.length - 1]
  );
};

const signaturesOf = (s: WatchState | null): Record<string, string> | null => {
  const sig = (s?.meta as { signatures?: unknown } | undefined)?.signatures;
  if (!sig || typeof sig !== "object") return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(sig as Record<string, unknown>))
    out[k] = typeof v === "string" ? v : JSON.stringify(v);
  return out;
};

/** Classify the flip from `prev` to `curr` (pure — unit-tested). */
export const classifyFlip = (
  prev: WatchState | null,
  curr: WatchState,
): Pick<SourceFlip, "kind" | "moved"> => {
  const a = signaturesOf(prev);
  const b = signaturesOf(curr);
  if (!a || !b) return { kind: "unknown", moved: [] };
  const moved = [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .sort()
    .filter((k) => a[k] !== b[k])
    .map((k) => ({ key: k, from: a[k] ?? null, to: b[k] ?? null }));
  if (moved.length === 0) return { kind: "unknown", moved };
  if (moved.every((m) => isFailed(m.from) || isFailed(m.to)))
    return { kind: "transient", moved };
  if (
    moved.every(
      (m) =>
        isFailed(m.from) ||
        isFailed(m.to) ||
        (m.from !== null && m.to !== null && onlyValidatorMoved(m.from, m.to)),
    )
  )
    return { kind: "validator-noise", moved };
  return { kind: "content", moved };
};

const git = (args: string[]): string =>
  execFileSync("git", args, { cwd: REPO, encoding: "utf8" });

/** The most recent COMMITTED version of a watch state whose fingerprint
 *  differs from the current one — i.e. what the source looked like before
 *  the flip being triaged. Null when the history has none. */
export const previousWatchState = (
  source: string,
  current: WatchState,
): WatchState | null => {
  const rel = `state/watch/${source}.json`;
  let shas: string[];
  try {
    shas = git(["log", "--format=%H", "-n", "40", "--", rel])
      .split("\n")
      .filter(Boolean);
  } catch {
    return null;
  }
  for (const sha of shas) {
    try {
      const s = JSON.parse(git(["show", `${sha}:${rel}`])) as WatchState;
      if (s.fingerprint !== current.fingerprint) return s;
    } catch {
      /* file absent at that commit, or unparsable — keep walking */
    }
  }
  return null;
};

export const readWatch = (source: string): WatchState | null => {
  const f = path.join(REPO, "state/watch", `${source}.json`);
  return fs.existsSync(f)
    ? (JSON.parse(fs.readFileSync(f, "utf8")) as WatchState)
    : null;
};

export const sourceFlip = (source: string): SourceFlip | null => {
  const curr = readWatch(source);
  if (!curr) return null;
  const prev = previousWatchState(source, curr);
  return {
    source,
    lastChanged: curr.lastChanged,
    detail: curr.detail,
    previousDetail: prev?.detail,
    ...classifyFlip(prev, curr),
  };
};
