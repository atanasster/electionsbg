import { describe, expect, test } from "vitest";
import { planSlices } from "./eop_dossier_slices";

const range = (a: number, b: number) =>
  Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe("planSlices", () => {
  test("a full load chunks every id, windows tiling with no gap or overlap", () => {
    const all = range(1, 12);
    const s = planSlices(all, null, { maxTenders: 5 });
    expect(s.map((x) => x.ids)).toEqual([range(1, 5), range(6, 10), [11, 12]]);
    expect(s.map((x) => [x.after, x.upTo])).toEqual([
      [-1, 5],
      [5, 10],
      [10, 12],
    ]);
  });

  test("an incremental load covers only windows around changed ids", () => {
    const all = range(100, 199);
    const s = planSlices(all, new Set([110, 112, 190]), { maxGap: 5 });
    expect(s.map((x) => x.ids)).toEqual([[110, 111, 112], [190]]);
    // The window starts just past the previous in-scope id, so a ranged store read
    // returns exactly these ids.
    expect(s.map((x) => [x.after, x.upTo])).toEqual([
      [109, 112],
      [189, 190],
    ]);
  });

  test("a gap longer than maxGap splits; one at maxGap is absorbed", () => {
    const all = range(1, 20);
    expect(
      planSlices(all, new Set([1, 5]), { maxGap: 3 }).map((x) => x.ids),
    ).toEqual([range(1, 5)]);
    expect(
      planSlices(all, new Set([1, 6]), { maxGap: 3 }).map((x) => x.ids),
    ).toEqual([[1], [6]]);
  });

  test("maxTenders caps an incremental window too", () => {
    const all = range(1, 10);
    const s = planSlices(all, new Set(all), { maxTenders: 4 });
    expect(s.map((x) => x.ids)).toEqual([range(1, 4), range(5, 8), [9, 10]]);
  });

  test("changed ids outside the scope are ignored; nothing changed plans nothing", () => {
    expect(planSlices([1, 2, 3], new Set([99]))).toEqual([]);
    expect(planSlices([1, 2, 3], new Set())).toEqual([]);
    expect(planSlices([], null)).toEqual([]);
  });

  test("every included in-scope id lands in exactly one slice", () => {
    const all = range(1, 5000).filter((x) => x % 3 !== 0);
    const include = new Set(all.filter((x) => x % 97 === 0 || x > 4900));
    const s = planSlices(all, include, { maxTenders: 300, maxGap: 40 });
    const seen = s.flatMap((x) => x.ids);
    expect(new Set(seen).size).toBe(seen.length);
    for (const id of include) expect(seen).toContain(id);
  });

  test("refuses unsorted input and nonsense options", () => {
    expect(() => planSlices([2, 1], null)).toThrow(/ascending/);
    expect(() => planSlices([1], null, { maxTenders: 0 })).toThrow();
    expect(() => planSlices([1], null, { maxGap: -1 })).toThrow();
  });
});
