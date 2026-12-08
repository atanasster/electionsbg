import { copyFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { projectCr } from "./project_cr_incremental";
import {
  reconstructIncremental,
  reconstructState,
  stateContentHash,
} from "./reconstruct_state";

const FIX = path.join(import.meta.dirname, "__fixtures__");
// The dated fixture filings, in replay order.
const DAYS: [string, string][] = [
  ["2021-06-16", "sole_trader_erase_2021-06-16.json"],
  ["2022-09-27", "share_transfer_2022-09-27.json"],
  ["2026-04-29", "2026-04-29.json"],
  ["2026-06-26", "sole_trader_2026-06-26.json"],
];

const rawWith = (days: [string, string][]): string => {
  const raw = mkdtempSync(path.join(tmpdir(), "tr-inc-"));
  mkdirSync(path.join(raw, "tr", "daily"), { recursive: true });
  for (const [date, f] of days)
    copyFileSync(
      path.join(FIX, f),
      path.join(raw, "tr", "daily", `${date}.json`),
    );
  return raw;
};
const addDays = (raw: string, days: [string, string][]) => {
  for (const [date, f] of days)
    copyFileSync(
      path.join(FIX, f),
      path.join(raw, "tr", "daily", `${date}.json`),
    );
};
const quiet = { progressEvery: 1_000_000 };

describe("reconstructIncremental", () => {
  it("extends a full rebuild to the same state a full rebuild of all days gives", async () => {
    const full = rawWith(DAYS);
    await reconstructState({ rawFolder: full, ...quiet });

    const inc = rawWith(DAYS.slice(0, 2));
    await reconstructState({ rawFolder: inc, ...quiet });
    addDays(inc, DAYS.slice(2));
    const res = await reconstructIncremental({ rawFolder: inc, ...quiet });
    expect(res.mode).toBe("incremental");
    if (res.mode !== "incremental") return;
    expect(res.newDays).toEqual(["2026-04-29", "2026-06-26"]);
    expect(res.touched.size).toBeGreaterThan(0);

    const a = stateContentHash(path.join(inc, "tr", "state.sqlite"));
    const b = stateContentHash(path.join(full, "tr", "state.sqlite"));
    expect(a.companies).toBe(b.companies);
    expect(a.persons).toBe(b.persons);
    expect(a.hash).toBe(b.hash);

    // The rewritten companies carry the run's generation; nothing else does.
    const db = new DatabaseSync(path.join(inc, "tr", "state.sqlite"), {
      readOnly: true,
    });
    const gens = db
      .prepare("SELECT gen, count(*) AS n FROM uic_gen GROUP BY gen")
      .all();
    db.close();
    expect(gens).toEqual([{ gen: 1, n: res.touched.size }]);
  });

  it("is a no-op with no new days", async () => {
    const raw = rawWith(DAYS);
    await reconstructState({ rawFolder: raw, ...quiet });
    const before = stateContentHash(path.join(raw, "tr", "state.sqlite"));
    const res = await reconstructIncremental({ rawFolder: raw, ...quiet });
    expect(res.mode).toBe("incremental");
    if (res.mode === "incremental") expect(res.touched.size).toBe(0);
    expect(stateContentHash(path.join(raw, "tr", "state.sqlite")).hash).toBe(
      before.hash,
    );
  });

  it("requires a full rebuild when a day earlier than the last replayed one arrives", async () => {
    const raw = rawWith([DAYS[0], DAYS[2]]);
    await reconstructState({ rawFolder: raw, ...quiet });
    addDays(raw, [DAYS[1]]);
    const res = await reconstructIncremental({ rawFolder: raw, ...quiet });
    expect(res).toEqual({
      mode: "full-required",
      reason: "day 2022-09-27 arrived after 2026-04-29 was replayed",
    });
  });

  it("requires a full rebuild for a state file from another projection version", async () => {
    const raw = rawWith(DAYS.slice(0, 1));
    await reconstructState({ rawFolder: raw, ...quiet });
    const db = new DatabaseSync(path.join(raw, "tr", "state.sqlite"));
    db.prepare(
      "UPDATE meta SET value = '0' WHERE key = 'projection_version'",
    ).run();
    db.close();
    const res = await reconstructIncremental({ rawFolder: raw, ...quiet });
    expect(res.mode).toBe("full-required");
  });

  it("requires a full rebuild with no state file", async () => {
    const raw = rawWith(DAYS.slice(0, 1));
    expect(await reconstructIncremental({ rawFolder: raw, ...quiet })).toEqual({
      mode: "full-required",
      reason: "no state file",
    });
  });

  it("re-projects a generation whose CR projection never finished", async () => {
    const raw = rawWith(DAYS.slice(0, 1));
    const state = path.join(raw, "tr", "state.sqlite");
    const noCr = path.join(raw, "tr", "no_cr.sqlite"); // absent: no crawl has run
    await reconstructState({ rawFolder: raw, ...quiet });
    projectCr(state, noCr, null);

    addDays(raw, [DAYS[1]]);
    const first = await reconstructIncremental({ rawFolder: raw, ...quiet });
    // …and the process dies before its CR projection.
    addDays(raw, [DAYS[2]]);
    const second = await reconstructIncremental({ rawFolder: raw, ...quiet });
    if (first.mode !== "incremental" || second.mode !== "incremental")
      throw new Error("expected incremental runs");

    // With a CR store present, tonight's projection covers both nights' companies.
    const cr = path.join(raw, "tr", "cr_deeds.sqlite");
    new (await import("./cr_deeds_store")).CrDeedsStore(cr).close();
    const { only } = projectCr(state, cr, second);
    for (const uic of [...first.touched, ...second.touched])
      expect(only?.has(uic)).toBe(true);
    // Once it has finished, the next night starts from there.
    addDays(raw, [DAYS[3]]);
    const third = await reconstructIncremental({ rawFolder: raw, ...quiet });
    if (third.mode !== "incremental") throw new Error("expected incremental");
    expect(projectCr(state, cr, third).only).toEqual(third.touched);
  });
});
