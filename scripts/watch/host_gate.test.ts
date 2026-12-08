import { describe, expect, it } from "vitest";
import { normalHost, withHostSlot } from "./host_gate";

const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("withHostSlot", () => {
  it("never runs two requests to one host at once, and lets other hosts through", async () => {
    const live = new Map<string, number>();
    const peak = new Map<string, number>();
    const call = (url: string, host: string) =>
      withHostSlot(url, async () => {
        live.set(host, (live.get(host) ?? 0) + 1);
        peak.set(host, Math.max(peak.get(host) ?? 0, live.get(host)!));
        await tick(5);
        live.set(host, live.get(host)! - 1);
        return host;
      });
    const t0 = Date.now();
    const out = await Promise.all([
      call("https://a.bg/1", "a"),
      call("https://www.a.bg/2", "a"), // same site
      call("https://a.bg/3", "a"),
      call("https://b.bg/1", "b"),
      call("https://c.bg/1", "c"),
    ]);
    expect(out).toEqual(["a", "a", "a", "b", "c"]);
    expect(peak.get("a")).toBe(1);
    expect(peak.get("b")).toBe(1);
    // b and c ran alongside a's queue rather than after it
    expect(Date.now() - t0).toBeLessThan(100);
  });

  it("releases the slot when the request fails", async () => {
    await expect(
      withHostSlot("https://x.bg/", async () => {
        throw new Error("down");
      }),
    ).rejects.toThrow("down");
    expect(await withHostSlot("https://x.bg/", async () => "next")).toBe(
      "next",
    );
  });

  it("does not gate an input it cannot parse", async () => {
    expect(await withHostSlot(42, async () => "ok")).toBe("ok");
  });
});

describe("normalHost", () => {
  it("folds www. and case", () => {
    expect(normalHost("WWW.NSSI.bg")).toBe("nssi.bg");
  });
});
