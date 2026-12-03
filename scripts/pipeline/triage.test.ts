import { describe, expect, it } from "vitest";
import { classifyFlip } from "./triage";
import type { WatchState } from "../watch/types";

const st = (signatures?: Record<string, string>): WatchState => ({
  fingerprint: "x",
  detail: "d",
  lastChecked: "2026-12-03T00:00:00Z",
  ...(signatures ? { meta: { signatures } } : {}),
});

describe("classifyFlip", () => {
  it("calls a failed probe on either side transient", () => {
    // The 2026-11-26 capital_programs flip: three Varna URLs refused one run.
    const r = classifyFlip(
      st({ a: "1|Mon|e1", "2023/varna": "2499854|Fri|e2" }),
      st({ a: "1|Mon|e1", "2023/varna": "err:fetch failed" }),
    );
    expect(r.kind).toBe("transient");
    expect(r.moved).toEqual([
      { key: "2023/varna", from: "2499854|Fri|e2", to: "err:fetch failed" },
    ]);
  });

  it("calls an ETag-only move validator noise", () => {
    // The 2026-12-03 dv_investment_annex flip: same size and date, ms suffix moved.
    const r = classifyFlip(
      st({ "2025": '2479581|Thu, 27 Mar 2025|W/"2479581-1743064718000"' }),
      st({ "2025": '2479581|Thu, 27 Mar 2025|W/"2479581-1743064718803"' }),
    );
    expect(r.kind).toBe("validator-noise");
  });

  it("calls a size change between two good probes content", () => {
    const r = classifyFlip(
      st({ a: "100|Mon|e1", b: "err:403" }),
      st({ a: "200|Tue|e2", b: "5|Wed|e3" }),
    );
    expect(r.kind).toBe("content");
  });

  it("refuses to classify without signatures on both sides", () => {
    expect(classifyFlip(null, st({ a: "1" })).kind).toBe("unknown");
    expect(classifyFlip(st(), st()).kind).toBe("unknown");
  });

  it("treats a key that appeared or vanished as content", () => {
    // A brand-new programme year: absent before, good now. Not noise.
    expect(
      classifyFlip(st({ a: "1|x|e" }), st({ a: "1|x|e", b: "2|y|f" })).kind,
    ).toBe("content");
    // …but a new key whose first probe failed is.
    expect(
      classifyFlip(st({ a: "1|x|e" }), st({ a: "1|x|e", b: "err:403" })).kind,
    ).toBe("transient");
  });
});
