// pnpm run pipeline:triage — the evidence pack for the nightly's research pass
// over "Needs operator" items (docs/pipeline-operator-triage.md).
//
// Read-only. For the latest ingest run (or --session), lists every operator
// item not acknowledged since that run started, with:
//   - the instruction and the item's own `resolve` playbook;
//   - each triggering watch source: what it says now, what it said before the
//     flip, and whether the flip was a failed probe (`transient`), HTTP
//     validator jitter (`validator-noise`) or a real change (`content`).
//
//   pnpm run pipeline:triage
//   pnpm run pipeline:triage --json
//   pnpm run pipeline:triage --session 20261203T054116Z-5bd4

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { HANDLERS } from "../registry";
import { RUNS_DIR, type RunRecord } from "../report/record";
import { loadState } from "../state";
import { sourceFlip, type SourceFlip } from "../triage";

const { values } = parseArgs({
  args: process.argv.slice(2),
  strict: true,
  options: { json: { type: "boolean" }, session: { type: "string" } },
});

const sessions = fs.existsSync(RUNS_DIR)
  ? fs.readdirSync(RUNS_DIR).sort().reverse()
  : [];
const readRun = (s: string): RunRecord | null => {
  const f = path.join(RUNS_DIR, s, "run.json");
  return fs.existsSync(f)
    ? (JSON.parse(fs.readFileSync(f, "utf8")) as RunRecord)
    : null;
};
const run = values.session
  ? readRun(values.session)
  : sessions.map(readRun).find((r) => r?.kind === "ingest");
if (!run) {
  console.error(
    `pipeline:triage: no ingest run found${values.session ? ` for ${values.session}` : ""}`,
  );
  process.exit(2);
}

const { acks } = loadState();
const runStart = Date.parse(run.startedAt);
const WEEK_MS = 7 * 24 * 3600 * 1000;

interface Item {
  unit: string;
  id: string;
  instruction: string;
  url?: string;
  resolve?: string;
  acked?: string;
  sources: SourceFlip[];
}

const items: Item[] = [];
for (const n of run.needsOperator) {
  if (n.id === "bootstrap") continue;
  const ackAt = acks.get(`${n.unit}:${n.id}`);
  if (ackAt && Date.parse(ackAt) >= runStart) continue;
  const h = HANDLERS.find((x) => x.id === n.unit);
  const step = h?.operator?.find((o) => o.id === n.id);
  const ids = step?.on ?? h?.sources ?? [];
  // Only flips the item is actually waiting on: newer than its last ack and
  // than a week before the run (an item never acked would otherwise list
  // every source the handler has ever watched).
  const since = Math.max(ackAt ? Date.parse(ackAt) : 0, runStart - WEEK_MS);
  const sources = ids
    .map(sourceFlip)
    .filter((f): f is SourceFlip => f !== null)
    .filter((f) => !f.lastChanged || Date.parse(f.lastChanged) > since);
  items.push({
    unit: n.unit,
    id: n.id,
    instruction: n.instruction,
    url: n.url ?? step?.url,
    resolve: n.resolve ?? step?.resolve,
    acked: ackAt,
    sources,
  });
}

if (values.json) {
  console.log(JSON.stringify({ session: run.session, items }, null, 2));
  process.exit(0);
}

const out: string[] = [
  `# Operator triage — run ${run.session}`,
  "",
  "Protocol: docs/pipeline-operator-triage.md. Settle with",
  '`pnpm run pipeline:ack <handler> <id> --by agent --note "<evidence>"`; leave anything ambiguous for the operator.',
  "",
];
if (!items.length) out.push("_No open operator items._");
for (const it of items) {
  out.push(`## ${it.unit} › ${it.id}`, "", `Instruction: ${it.instruction}`);
  if (it.url) out.push(`Source: ${it.url}`);
  out.push(
    `Playbook: ${it.resolve ?? "(none declared — generic protocol only)"}`,
  );
  if (it.acked) out.push(`Last ack: ${it.acked}`);
  if (!it.sources.length)
    out.push("Triggering sources: none newer than the last ack.");
  for (const s of it.sources) {
    out.push(
      "",
      `- **${s.source}** — ${s.kind} (changed ${s.lastChanged ?? "?"})`,
      `  now: ${s.detail ?? "?"}`,
      `  before: ${s.previousDetail ?? "(no earlier committed state)"}`,
    );
    for (const m of s.moved.slice(0, 12))
      out.push(`  · ${m.key}: ${m.from ?? "∅"} → ${m.to ?? "∅"}`);
    if (s.moved.length > 12) out.push(`  · … ${s.moved.length - 12} more`);
  }
  out.push("");
}
process.stdout.write(out.join("\n") + "\n");
