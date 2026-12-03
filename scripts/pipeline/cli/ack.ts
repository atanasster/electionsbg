// pnpm run pipeline:ack <handler> <operator-step> — record that a human did
// what an operator item asked (the manual download, the hand edit).
//
// The ack is timestamped and covers only source changes that happened BEFORE
// it: the next release of the same source asks again (planner.ts).
//
//   pnpm run pipeline:ack update-defense defense-readiness-read
//   pnpm run pipeline:ack update-polls polls-accept-inbox --by agent --note "AR 1062 accepted; 1061 excluded (savings survey)"
//   pnpm run pipeline:ack --list
//
// Every ack also appends one line to state/pipeline/ack_log.jsonl — who, when
// and on what evidence. `--by agent` (the nightly's research pass, see
// docs/pipeline-operator-triage.md) REQUIRES a `--note`: an unattended ack
// with no recorded evidence is indistinguishable from one that skipped the
// work. acks.json keeps its plain `key → timestamp` shape, which is all the
// planner reads.

import fs from "node:fs";
import path from "node:path";
import { HANDLERS } from "../registry";
import { ACK_LOG_FILE, ACKS_FILE, REPO } from "../state";

const argv = process.argv.slice(2);
const flagValue = (name: string): string | undefined => {
  const i = argv.indexOf(name);
  if (i === -1) return undefined;
  const v = argv[i + 1];
  if (v === undefined || v.startsWith("--")) {
    console.error(`pipeline:ack: ${name} needs a value`);
    process.exit(2);
  }
  argv.splice(i, 2);
  return v;
};
const note = flagValue("--note");
const by = flagValue("--by") ?? "operator";
if (by !== "operator" && by !== "agent") {
  console.error(`pipeline:ack: --by must be operator or agent (got ${by})`);
  process.exit(2);
}
if (by === "agent" && !note?.trim()) {
  console.error(
    'pipeline:ack: --by agent requires --note "<the evidence that settled it>"',
  );
  process.exit(2);
}
const args = argv;
const read = (): Record<string, string> =>
  fs.existsSync(ACKS_FILE)
    ? (JSON.parse(fs.readFileSync(ACKS_FILE, "utf8")) as Record<string, string>)
    : {};

if (args[0] === "--list") {
  for (const [k, v] of Object.entries(read()).sort()) console.log(`${v}  ${k}`);
  process.exit(0);
}
const [handler, step] = args;
if (!handler || !step || args.length !== 2) {
  console.error(
    "usage: pipeline:ack <handler> <operator-step> [--by operator|agent] [--note <evidence>] | --list",
  );
  process.exit(2);
}
const h = HANDLERS.find((x) => x.id === handler);
if (!h) {
  console.error(`pipeline:ack: unknown handler ${handler}`);
  process.exit(2);
}
// A missing marker is not acknowledged — it is decided:
// `pipeline:ingest --only <handler> --bootstrap run|seed`.
if (step === "bootstrap") {
  console.error(
    `pipeline:ack: a bootstrap is decided, not acknowledged — run \`pnpm run pipeline:ingest --only ${handler} --bootstrap run\` (or \`seed\`)`,
  );
  process.exit(2);
}
const known = (h.operator ?? []).map((o) => o.id);
if (!known.includes(step)) {
  console.error(
    `pipeline:ack: ${handler} has no operator step ${step}; it has: ${known.join(", ") || "none"}`,
  );
  process.exit(2);
}
const acks = read();
const at = new Date().toISOString();
acks[`${handler}:${step}`] = at;
fs.mkdirSync(path.dirname(ACK_LOG_FILE), { recursive: true });
fs.appendFileSync(
  ACK_LOG_FILE,
  JSON.stringify({ at, key: `${handler}:${step}`, by, note: note ?? null }) +
    "\n",
);
fs.mkdirSync(path.dirname(ACKS_FILE), { recursive: true });
fs.writeFileSync(
  ACKS_FILE,
  JSON.stringify(Object.fromEntries(Object.entries(acks).sort()), null, 2) +
    "\n",
);
console.log(
  `acknowledged ${handler}:${step} → ${path.relative(REPO, ACKS_FILE)} (commit it with the run, or let the next pipeline run commit it)`,
);
