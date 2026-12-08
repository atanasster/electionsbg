import path from "node:path";
import { describe, expect, it } from "vitest";
import { sourceClosure, sourceClosureSha } from "./input_mark";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const rel = (files: string[]) => files.map((f) => path.relative(ROOT, f));

describe("sourceClosure", () => {
  it("follows relative imports and the @/ alias into src/", () => {
    const files = rel(
      sourceClosure(path.join(ROOT, "scripts/person/resolve_persons.ts")),
    );
    expect(files).toContain("scripts/person/resolve_persons.ts");
    expect(files).toContain("scripts/person/partyGroups.ts");
    // partyGroups.ts reaches this through `@/…` — the import the gate used to miss.
    expect(files).toContain("src/data/parties/parliamentGroupAliases.ts");
    expect(files.every((f) => !f.startsWith(".."))).toBe(true);
  });

  it("is stable for the same tree", () => {
    const entry = path.join(ROOT, "scripts/db/lib/shard_ledger.ts");
    expect(sourceClosureSha(entry)).toBe(sourceClosureSha(entry));
    expect(rel(sourceClosure(entry))).toContain("scripts/db/lib/input_mark.ts");
  });
});
