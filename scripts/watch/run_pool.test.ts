import { describe, expect, it } from "vitest";
import { hostKey, runPool } from "./run_pool";

const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("runPool", () => {
  it("returns results in input order whatever order tasks finish in", async () => {
    const items = [30, 5, 20, 1];
    const out = await runPool(
      items,
      { concurrency: 4, key: () => String(Math.random()) },
      async (ms, i) => {
        await tick(ms);
        return i;
      },
    );
    expect(out).toEqual([0, 1, 2, 3]);
  });

  it("caps total concurrency and per-key concurrency", async () => {
    const items = ["a", "a", "a", "b", "c", "d", "e", "f"];
    let running = 0;
    let peak = 0;
    const perKey = new Map<string, number>();
    let peakPerKey = 0;
    await runPool(items, { concurrency: 3, key: (k) => k }, async (k) => {
      running++;
      perKey.set(k, (perKey.get(k) ?? 0) + 1);
      peak = Math.max(peak, running);
      peakPerKey = Math.max(peakPerKey, perKey.get(k)!);
      await tick(5);
      perKey.set(k, perKey.get(k)! - 1);
      running--;
    });
    expect(peak).toBe(3);
    expect(peakPerKey).toBe(1);
  });

  it("still runs everything when one key dominates", async () => {
    const items = Array.from({ length: 6 }, () => "same");
    const out = await runPool(
      items,
      { concurrency: 4, key: (k) => k },
      async (_, i) => i,
    );
    expect(out).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("rejects with the first error after in-flight tasks settle", async () => {
    let settled = 0;
    await expect(
      runPool(
        [1, 2, 3],
        { concurrency: 3, key: (n) => String(n) },
        async (n) => {
          await tick(n * 5);
          settled++;
          if (n === 1) throw new Error("boom");
        },
      ),
    ).rejects.toThrow("boom");
    expect(settled).toBeGreaterThanOrEqual(1);
  });

  it("turns a synchronous throw in fn or key into a rejection", async () => {
    await expect(
      runPool([1], { concurrency: 1, key: () => "k" }, () => {
        throw new Error("sync fn");
      }),
    ).rejects.toThrow("sync fn");
    let started = 0;
    await expect(
      runPool(
        [1, 2, 3],
        {
          concurrency: 1,
          key: (n) => {
            if (n === 1) throw new Error("bad key");
            return String(n);
          },
        },
        async () => {
          started++;
        },
      ),
    ).rejects.toThrow("bad key");
    expect(started).toBe(0);
  });

  it("handles an empty list", async () => {
    expect(
      await runPool([], { concurrency: 2, key: () => "" }, async () => 1),
    ).toEqual([]);
  });
});

describe("hostKey", () => {
  it("keys on the hostname, and isolates an unparseable url", () => {
    expect(hostKey("https://data.egov.bg/a?b=1", "x")).toBe("data.egov.bg");
    expect(hostKey("not a url", "x")).toBe("id:x");
    expect(hostKey("https://www.nhif.bg/x", "x")).toBe("nhif.bg");
  });
});
