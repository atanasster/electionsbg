// The publish runner: consume state/upload/pending.json, push the bucket
// subtrees and run the `:cloud` loaders it names, verify, close out.
// It replaces the procedure in .claude/skills/upload-watch-changes/SKILL.md step for step.
//
// The rules it keeps from that runbook, each of which was a documented miss:
//   - the manifest IS the work list — nothing is re-derived from git;
//   - cloud commands run in CLOUD_ORDER (the registry's one dependency order),
//     not in the order handlers happened to append them, and the run stops at
//     the first failure (half a chain is worse than none);
//   - a partial publish never clears the manifest — it is the debt — and a
//     clear removes only what THIS run shipped (settlePending);
//   - one timed perf step per bucket subtree;
//   - commit by explicit pathspec, only what this runner wrote.

import fs from "node:fs";
import path from "node:path";
import { isExcluded } from "../bucket_sync_paths";
import {
  manifestDigest,
  readPending,
  settlePending,
  type SettleResult,
  type UploadManifest,
} from "../lib/upload-manifest";
import { newSessionId } from "../perf/perf_log";
import { portOpen } from "./doctor";
import {
  isInterrupted,
  recordSkip,
  runStepOrChain,
  type RunContext,
  type StepOutcome,
  type StepSpec,
} from "./exec/executor";
import {
  commitPaths,
  headSha,
  isAncestorOfHead,
  stagedUnder,
  type CommitResult,
} from "./git";
import { acquireLock } from "./lock";
import { findBgFallback } from "../lib/bg_egress";
import { needsBgEgress, orderCloud } from "./registry";
import { finalizeRun } from "./report/finalize";
import {
  logDir,
  readRecord,
  runDir,
  RUNS_DIR,
  toStepRecord,
  type RunRecord,
  type UnitRecord,
} from "./report/record";
import { REPO } from "./state";

export const PERF_RUN = "upload-watch-changes";

export { manifestDigest };

export interface PublishDeps {
  readManifest: () => UploadManifest | null;
  /** Archive what this run published. Must compare against `published` and
   *  keep anything pending.json gained meanwhile (settlePending). */
  clearManifest: (session: string, published: UploadManifest) => SettleResult;
  proxyUp: () => Promise<boolean>;
  /** The BG egress proxy for steps that crawl a Bulgaria-only upstream
   *  (BG_EGRESS_CLOUD), or null when the exit is already BG / none answers. */
  findBgProxy?: () => Promise<string | null>;
  head: () => string | null;
  containsCommit: (sha: string) => boolean;
  excluded: (p: string) => string | null;
  run: (
    spec: StepSpec & { kind?: "command" | "chain" },
    ctx: RunContext,
  ) => Promise<StepOutcome[]>;
  commit: (message: string, paths: readonly string[]) => CommitResult;
  staged: (paths: readonly string[]) => string[];
  lock: (session: string) => {
    release: () => void;
    tookOver?: { pid: number; session: string };
  };
  finalize: (rec: RunRecord) => string;
  /** The session of an earlier publish of THIS manifest that failed at
   *  `stepId` with nothing failing before it, or null. */
  findResumable: (stepId: string, digest: string) => string | null;
  /** The signal the runner received, if any — no step starts after one. */
  interrupted?: () => string | null;
  /** Session folders under the runs dir, to see which ones finalize pruned. */
  listRuns?: () => string[];
  log: (line: string) => void;
}

export interface PublishOptions {
  dryRun?: boolean;
  session?: string;
  /** Resume at this step id after a fix. Allowed only when an earlier publish
   *  of the same manifest failed exactly there. */
  startAt?: string;
  /** The digest the operator confirmed; the run refuses if the manifest moved. */
  expectDigest?: string;
  perfDir?: string;
  /** The caller already holds the pipeline lock (an ingest that publishes in
   *  the same run): publish neither acquires nor releases it. Pass the held
   *  lock's session so the report names it. */
  heldLock?: { session: string };
}

export interface PlannedPublishStep {
  unit: "bucket" | "cloud" | "verify";
  spec: StepSpec;
}

export interface PublishPlan {
  manifest: UploadManifest;
  digest: string;
  steps: PlannedPublishStep[];
  blocked: string[];
  findings: string[];
}

const BUCKET_TIMEOUT_MIN = 45;
const CLOUD_TIMEOUT_MIN = 90;
/** Cloud steps that move bulk rows through the proxy, so the link bounds them.
 *  Measured 2026-12-17 from a US exit: dossier 80-91 min, prices 83 min (after
 *  a 90 min timeout), subcontractors 66 min. */
const SLOW_CLOUD_TIMEOUT_MIN = 180;
const SLOW_CLOUD_SCRIPTS = new Set([
  "db:load:tender-dossier:pg:cloud",
  "db:load:subcontractors:pg:cloud",
  "prices:ingest:cloud",
]);
const cloudTimeoutMin = (command: string): number =>
  SLOW_CLOUD_SCRIPTS.has(/^pnpm run (\S+)/.exec(command)?.[1] ?? "")
    ? SLOW_CLOUD_TIMEOUT_MIN
    : CLOUD_TIMEOUT_MIN;
const VERIFY_TIMEOUT_MIN = 10;

/** `:cloud` package scripts carry their own URL; anything else is run as the
 *  manifest wrote it (an env-prefixed raw command). */
const dbPinOf = (command: string): StepSpec["db"] =>
  /^pnpm run [^\s]+:cloud\b/.test(command) ? "cloud" : "inherit";

/** What a publish would do — pure over the manifest, so it is testable and
 *  `--dry-run` prints exactly what a real run executes. */
export const planPublish = (
  manifest: UploadManifest,
  deps: Pick<PublishDeps, "head" | "containsCommit" | "excluded">,
  proxyUp: boolean,
  bgProxy: string | null = null,
): PublishPlan => {
  const blocked: string[] = [];
  const findings: string[] = [];

  if (!manifest.commit)
    blocked.push(
      "the manifest names no ingest commit — the ingest that wrote it did not finish committing; check its run report before publishing",
    );
  else if (!deps.containsCommit(manifest.commit))
    blocked.push(
      `HEAD (${deps.head()?.slice(0, 10) ?? "?"}) does not contain the ingest commit ${manifest.commit} — publishing would ship files the ingest did not verify`,
    );
  for (const p of manifest.paths) {
    const why = deps.excluded(p);
    if (why)
      blocked.push(`manifest path ${p} is refused by the sync guard: ${why}`);
  }
  if (manifest.cloudCommands.length && !proxyUp)
    blocked.push(
      "the Cloud SQL proxy is down — start it with `pnpm run db:proxy:cloud`",
    );

  // The manifest's order is whatever order handlers (or a prose skill)
  // appended in; CLOUD_ORDER is the one place the "loader B reads what loader
  // A wrote" rules live. Run in CLOUD_ORDER, and say so when that moved
  // anything. Unknown commands keep their relative order at the end.
  const asWritten = [...new Set(manifest.cloudCommands)];
  const ordered = orderCloud(manifest.cloudCommands);
  if (ordered.join("\n") !== asWritten.join("\n"))
    findings.push(
      `manifest cloud order differs from CLOUD_ORDER — reordered: manifest ${asWritten.join(" → ")}; run as ${ordered.join(" → ")}`,
    );

  const steps: PlannedPublishStep[] = [];
  const bucket = (id: string, run: string, phase = "publish"): void => {
    steps.push({
      unit: "bucket",
      spec: { id, run, phase, timeoutMin: BUCKET_TIMEOUT_MIN, db: "inherit" },
    });
  };
  if (manifest.paths.length) {
    bucket(
      "bucket:sync:paths:dry",
      `pnpm run bucket:sync:paths:dry ${manifest.paths.join(" ")}`,
      "verify",
    );
    for (const p of manifest.paths)
      bucket(`bucket:sync:paths ${p}`, `pnpm run bucket:sync:paths ${p}`);
    // A sync re-uploads any gzip-managed file UNCOMPRESSED (bucket_gzip.ts's
    // ordering caveat) — not only home/, but data_map.json, settlements.json
    // and the other globals too. Re-gzip after every bucket publish.
    // Only what that sync clobbered, plus anything changed since the last
    // gzip upload (bucket_gzip.ts's ledger) — not all ~765 files.
    bucket(
      "bucket:gz",
      `pnpm run bucket:gz --synced=${manifest.paths.join(",")}`,
    );
  }
  for (const c of ordered)
    steps.push({
      unit: "cloud",
      spec: {
        id: c.replace(/^pnpm run /, ""),
        run: c,
        phase: "publish",
        timeoutMin: cloudTimeoutMin(c),
        db: dbPinOf(c),
        ...(bgProxy && needsBgEgress(c) ? { bgProxy } : {}),
      },
    });
  // Both checkers exit 1 for "found something" and 2 for "could not check"
  // (a crash: proxy down, bucket unreachable). Only 1 is a finding; 2 is a
  // failed step that holds the manifest.
  const verify = (id: string): void => {
    steps.push({
      unit: "verify",
      spec: {
        id,
        run: `pnpm run ${id}`,
        phase: "verify",
        timeoutMin: VERIFY_TIMEOUT_MIN,
        okExit: [1],
        db: "inherit",
      },
    });
  };
  verify("db:check-generated");
  if (proxyUp) verify("db:check-cloud");
  return {
    manifest,
    digest: manifestDigest(manifest),
    steps,
    blocked,
    findings,
  };
};

export const renderPublishPlan = (p: PublishPlan): string => {
  const lines = [
    `Publishing the ingest committed as ${p.manifest.commit ?? "(no commit recorded)"} (${p.manifest.skills.join(", ") || "no skills listed"}) — manifest ${p.digest}:`,
  ];
  p.steps.forEach((s, i) =>
    lines.push(`  ${String(i + 1).padStart(2)}. [${s.unit}] ${s.spec.run}`),
  );
  for (const b of p.blocked) lines.push(`BLOCKED: ${b}`);
  for (const f of p.findings) lines.push(`finding: ${f}`);
  return lines.join("\n") + "\n";
};

export interface PublishOutcome {
  exitCode: number;
  plan?: PublishPlan;
  record?: RunRecord;
  report?: string;
  /** Set when the run refused before taking the lock (exit 2). */
  refused?: string;
}

export const runPublish = async (
  deps: PublishDeps,
  opt: PublishOptions = {},
): Promise<PublishOutcome> => {
  const manifest = deps.readManifest();
  if (!manifest) {
    deps.log("No pending upload — nothing to publish.");
    return { exitCode: 0 };
  }
  const proxyUp = manifest.cloudCommands.length ? await deps.proxyUp() : false;
  const bgProxy =
    deps.findBgProxy && manifest.cloudCommands.some(needsBgEgress)
      ? await deps.findBgProxy()
      : null;
  const plan = planPublish(manifest, deps, proxyUp, bgProxy);
  deps.log(renderPublishPlan(plan));
  if (opt.dryRun) return { exitCode: plan.blocked.length ? 3 : 0, plan };

  const refuse = (why: string): PublishOutcome => {
    deps.log(`REFUSED: ${why}`);
    return { exitCode: 2, plan, refused: why };
  };
  if (opt.expectDigest && opt.expectDigest !== plan.digest)
    return refuse(
      `the manifest changed since it was confirmed (${opt.expectDigest} → ${plan.digest}) — re-run to review the new plan`,
    );
  let resumeOf: string | null = null;
  if (opt.startAt) {
    const ids = plan.steps.map((s) => s.spec.id);
    if (!ids.includes(opt.startAt))
      return refuse(
        `--start-at ${JSON.stringify(opt.startAt)} names no step of this plan; step ids are: ${ids.join(", ")}`,
      );
    resumeOf = deps.findResumable(opt.startAt, plan.digest);
    if (!resumeOf)
      return refuse(
        `no earlier publish of manifest ${plan.digest} failed at ${opt.startAt} with everything before it done — resume is only for continuing that run; publish in full instead`,
      );
  }

  const session = opt.session ?? newSessionId();
  const lock = opt.heldLock
    ? { release: () => {}, tookOver: undefined }
    : deps.lock(session);
  // The plan was read BEFORE the lock; an ingest may have merged into the
  // manifest while this run waited. Re-read under the lock and publish only
  // the work list that was planned (and confirmed) — never a different one.
  const underLock = deps.readManifest();
  if (!underLock || manifestDigest(underLock) !== plan.digest) {
    lock.release();
    return refuse(
      underLock
        ? `the manifest changed before the lock was taken (${plan.digest} → ${manifestDigest(underLock)}) — re-run to review the new plan`
        : "the manifest disappeared before the lock was taken — another publish cleared it",
    );
  }
  const rec: RunRecord = {
    schema: 1,
    session,
    kind: "publish",
    startedAt: new Date().toISOString(),
    git: { shaStart: deps.head() },
    env: {
      proxy: {
        ok: proxyUp,
        detail: manifest.cloudCommands.length
          ? proxyUp
            ? "up"
            : "down"
          : "not needed",
      },
    },
    units: [],
    needsOperator: [],
    needsAgent: [],
    findings: [
      ...(lock.tookOver
        ? [
            `took over a stale lock from session ${lock.tookOver.session} (pid ${lock.tookOver.pid})`,
          ]
        : []),
      ...(opt.heldLock
        ? [
            `ran under the pipeline lock held by session ${opt.heldLock.session}`,
          ]
        : []),
      ...(resumeOf ? [`resumed publish ${resumeOf} at ${opt.startAt}`] : []),
      ...plan.findings,
    ],
    manifestDigest: plan.digest,
  };
  const unit = (id: string): UnitRecord => {
    let u = rec.units.find((x) => x.id === id);
    if (!u) {
      u = { id, status: "ok", steps: [], gates: [] };
      rec.units.push(u);
    }
    return u;
  };

  try {
    if (plan.blocked.length) {
      for (const b of plan.blocked) rec.findings.push(`blocked: ${b}`);
      rec.units.push({
        id: "preflight",
        status: "blocked",
        why: plan.blocked.join("; "),
        steps: [],
        gates: [],
      });
      rec.publish = { decision: "held", heldBecause: plan.blocked };
      rec.exitCode = 3;
      return {
        exitCode: 3,
        plan,
        record: rec,
        report: close(rec, deps, manifest, false),
      };
    }

    let seq = 0;
    const ctx: RunContext = {
      perfRun: PERF_RUN,
      session,
      logDir: logDir(session),
      nextSeq: () => ++seq,
      perfDir: opt.perfDir,
    };
    let failedAt: string | null = null;
    let started = !opt.startAt;
    const interrupted = deps.interrupted ?? ((): string | null => null);
    for (const s of plan.steps) {
      const u = unit(s.unit);
      if (!started && s.spec.id === opt.startAt) started = true;
      // A signal stops everything, verification included. The first step not
      // started is recorded with this reason, which findResumableIn accepts:
      // the resume command a held run prints must be one it will take.
      const sig = started ? interrupted() : null;
      if (sig) {
        u.steps.push(
          toStepRecord(recordSkip(s.spec, `${INTERRUPTED_SKIP} (${sig})`, ctx)),
        );
        if (u.status === "ok") u.status = "skipped";
        failedAt ??= s.spec.id;
        continue;
      }
      if (!started) {
        u.steps.push(
          toStepRecord(
            recordSkip(
              s.spec,
              `--start-at ${opt.startAt} (done in ${resumeOf})`,
              ctx,
            ),
          ),
        );
        continue;
      }
      // Verification still runs after a failure — it reports what IS live.
      if (failedAt && s.unit !== "verify") {
        u.steps.push(
          toStepRecord(
            recordSkip(
              s.spec,
              `not run: ${failedAt} failed earlier in this publish`,
              ctx,
            ),
          ),
        );
        if (u.status === "ok") u.status = "skipped";
        continue;
      }
      deps.log(`→ [${s.unit}] ${s.spec.run}`);
      for (const o of await deps.run(s.spec, ctx)) {
        u.steps.push(toStepRecord(o));
        if (o.status !== "ok") {
          u.status = "failed";
          failedAt ??= o.id;
        } else if (
          o.exitCode !== 0 &&
          s.spec.okExit?.includes(o.exitCode ?? -1)
        ) // db:check-generated reports a false STALE right after a sync (it
        // compares over HTTP without cache-busting), so a finding here is
        // reported, not a reason to keep the manifest.
        {
          rec.findings.push(
            `${o.id} exited ${o.exitCode}: it found something — read ${o.log} and act on what it names`,
          );
          // db:check-generated's finding is usually the false STALE above;
          // db:check-cloud's is real drift between local and Cloud SQL. The
          // data is published either way, but the verdict must not read
          // clean over it.
          if (o.id === "db:check-cloud" && u.status === "ok") {
            u.status = "partial";
            u.why = `db:check-cloud found drift — read ${o.log}`;
          }
        }
      }
    }

    const ok = failedAt === null;
    let settled: SettleResult | null = null;
    if (ok) {
      settled = deps.clearManifest(session, manifest);
      if (settled.status === "partial")
        rec.findings.push(
          `${settled.why}; still pending: ${settled.remaining.paths.length} path(s), ${settled.remaining.cloudCommands.length} cloud command(s)`,
        );
      else if (settled.status === "absent")
        rec.findings.push(
          "pending.json was already gone when this publish went to clear it — another run settled it; nothing archived",
        );
    }
    rec.publish = ok
      ? { decision: "go", heldBecause: [] }
      : {
          decision: "held",
          heldBecause: [`${failedAt} failed — the manifest is left pending`],
        };
    rec.exitCode = ok ? 0 : 1;
    return {
      exitCode: rec.exitCode,
      plan,
      record: rec,
      report: close(
        rec,
        deps,
        manifest,
        settled !== null && settled.status !== "absent",
      ),
    };
  } finally {
    lock.release();
  }
};

/** The skip reason a step gets when a signal stopped the run before it. */
export const INTERRUPTED_SKIP = "runner interrupted";

/** Finalize, then commit what this run wrote. The manifest files are in the
 *  pathspec only when this run cleared the manifest: on a held run this
 *  runner wrote nothing under state/upload, and a pending.json there may be a
 *  newer ingest's — not ours to commit. */
const close = (
  rec: RunRecord,
  deps: PublishDeps,
  manifest: UploadManifest,
  cleared: boolean,
): string => {
  rec.endedAt = new Date().toISOString();
  rec.git.shaEnd = deps.head();
  const paths = [
    "state/perf/upload-watch-changes.jsonl",
    path.relative(REPO, runDir(rec.session)),
    ...(cleared
      ? ["state/upload/history.jsonl", "state/upload/pending.json"]
      : []),
  ];
  const staged = deps.staged(paths);
  if (staged.length)
    rec.findings.push(
      `already staged by someone else and committed with this run's version: ${staged.join(", ")}`,
    );
  // finalize prunes old run folders; a pruned folder that was committed is a
  // deletion this run made, so it goes in the pathspec (commitPaths stages a
  // deleted path's removal). Diffing the listing keeps that true whatever
  // finalize's own return value is.
  const before = deps.listRuns?.() ?? [];
  const report = deps.finalize(rec);
  const after = new Set(deps.listRuns?.() ?? []);
  for (const s of before)
    if (!after.has(s) && s !== rec.session)
      paths.push(path.relative(REPO, path.join(RUNS_DIR, s)));
  const c = deps.commit(
    `publish: ${cleared ? "published" : "held"} ${manifest.skills.join(", ") || "manifest"} (${manifest.commit?.slice(0, 10) ?? "no ingest commit"})`,
    paths,
  );
  if (c.status === "failed") deps.log(`commit failed: ${c.error}`);
  else if (c.status === "committed")
    deps.log(`committed ${c.sha.slice(0, 10)} (${c.files.length} file(s))`);
  return report;
};

/** The latest earlier publish of `digest` that stopped at `stepId` with
 *  everything before it done — the only run a resume may continue.
 *
 *  Every unit counts, verification included: a run whose bucket and cloud
 *  steps all succeeded but whose verify step crashed (proxy down) is resumed
 *  at that verify step, which re-runs only the verification and then clears
 *  the manifest. "Stopped" is an error, a timeout, or the first step skipped
 *  because a signal stopped the runner — the three states a report's repair
 *  packet tells the operator to `--start-at`. */
export const findResumableIn = (
  stepId: string,
  digest: string,
  dir: string = RUNS_DIR,
): string | null => {
  if (!fs.existsSync(dir)) return null;
  const sessions = fs.readdirSync(dir).sort().reverse();
  for (const s of sessions) {
    let rec: RunRecord;
    try {
      rec = readRecord(s, path.join(dir, s));
    } catch {
      continue;
    }
    if (rec.kind !== "publish" || rec.manifestDigest !== digest) continue;
    const steps = rec.units
      .flatMap((u) => u.steps)
      .sort((a, b) => a.seq - b.seq);
    const at = steps.findIndex((st) => st.id === stepId);
    if (at === -1) continue;
    const st = steps[at];
    const stoppedHere =
      st.status === "error" ||
      st.status === "timeout" ||
      (st.status === "skipped" &&
        (st.firstError ?? "").startsWith(INTERRUPTED_SKIP));
    const doneBefore = steps
      .slice(0, at)
      .every(
        (x) =>
          x.status === "ok" ||
          (x.status === "skipped" &&
            (x.firstError ?? "").startsWith("--start-at")),
      );
    // The newest run of this manifest decides: an older failure at the same
    // step does not license a resume past a newer, different failure.
    return stoppedHere && doneBefore ? rec.session : null;
  }
  return null;
};

/** The production wiring. */
export const realPublishDeps = (
  scripts: Record<string, string>,
  log: (l: string) => void,
): PublishDeps => ({
  readManifest: () => readPending(),
  clearManifest: (session, published) => settlePending(session, published),
  proxyUp: () => portOpen(5434),
  findBgProxy: () => findBgFallback(),
  head: () => headSha(),
  containsCommit: (sha) => isAncestorOfHead(sha),
  excluded: isExcluded,
  run: (spec, ctx) => runStepOrChain(spec, ctx, scripts),
  commit: (message, paths) => commitPaths(message, paths),
  staged: (paths) => stagedUnder(paths),
  lock: acquireLock,
  findResumable: (stepId, digest) => findResumableIn(stepId, digest),
  interrupted: isInterrupted,
  listRuns: () =>
    fs.existsSync(RUNS_DIR)
      ? fs
          .readdirSync(RUNS_DIR, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => d.name)
      : [],
  finalize: (rec) =>
    finalizeRun(rec, {
      perfRun: PERF_RUN,
      scripts,
      extras: (unitId, step) => ({
        stateLeft: [
          "state/upload/pending.json is left on disk — the publish is NOT complete.",
          unitId === "verify"
            ? `Everything was published; ${step.id} could not finish checking it, so the manifest was kept. Resuming re-runs only the verification.`
            : `Steps after ${step.id} in this publish were not run.`,
          ...(unitId === "cloud"
            ? [
                "Every :cloud loader is idempotent: re-running this one after the fix is safe.",
              ]
            : []),
        ],
        doneMeans: [
          `\`${step.command}\` exits 0.`,
          `Then: \`pnpm run pipeline:publish --yes --start-at "${step.id}"\` finishes with exit 0 and clears the manifest.`,
        ],
        reproduce: (s) =>
          /^pnpm run [^\s]+:cloud\b/.test(s.command)
            ? `nc -z 127.0.0.1 5434 && ${s.command}`
            : s.command,
      }),
    }),
  log,
});
