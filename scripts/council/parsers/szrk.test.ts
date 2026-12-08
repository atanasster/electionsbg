import { describe, expect, it } from "vitest";
import { probeWindow } from "./szrk";

describe("Казанлък probe window", () => {
  it("starts at the watermark's month and stops at the current month", () => {
    expect(probeWindow("2026-06-01", new Date("2026-12-08T00:00:00Z"))).toEqual(
      { fromMonth: "2026-06", toMonth: "2026-12" },
    );
  });

  it("with no watermark, probes up to now only", () => {
    expect(probeWindow(undefined, new Date("2026-03-15T00:00:00Z"))).toEqual({
      fromMonth: undefined,
      toMonth: "2026-03",
    });
  });
});
