import { afterEach, describe, expect, test, vi } from "vitest";
import { tenderDocumentRoute } from "./tender_document_route";

const redirect = (to: string) =>
  new Response(null, { status: 302, headers: { location: to } });
const cf502 = () => new Response("error code: 502", { status: 502 });
const SIGNED = "https://blob.eop.bg/live/user-1/abc?sig=x";

/** Run fingerprint() under fake timers so the retry back-off costs nothing. */
const run = async () => {
  vi.useFakeTimers();
  const p = tenderDocumentRoute.fingerprint();
  p.catch(() => {}); // asserted below; keep the rejection from going unhandled
  await vi.runAllTimersAsync();
  return p;
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("tender_document_route canary", () => {
  test("a signed redirect for every document is healthy", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => redirect(SIGNED)),
    );
    await expect(run()).resolves.toMatchObject({ value: "blob.eop.bg" });
  });

  // Cloudflare answers a plain-text 502 on a cold function now and then; one
  // failed call must not page anyone.
  test("a transient edge 502 followed by a redirect is healthy", async () => {
    const calls = new Map<string, number>();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const n = (calls.get(url) ?? 0) + 1;
        calls.set(url, n);
        return n === 1 ? cf502() : redirect(SIGNED);
      }),
    );
    await expect(run()).resolves.toMatchObject({ value: "blob.eop.bg" });
  });

  test("a document that never signs is an ERROR, naming its statuses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("696186") ? redirect(SIGNED) : cf502(),
      ),
    );
    await expect(run()).rejects.toThrow(/1277436 \(502, 502, 502\)/);
  });

  // The route's own allowlist is what stops an open redirect; the canary must not
  // count a redirect anywhere else as "working".
  test("a redirect off ЦАИС's blob hosts is not a success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => redirect("https://example.com/x")),
    );
    await expect(run()).rejects.toThrow(/signed nothing/);
  });

  test("a network failure is an error, not a crash", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    await expect(run()).rejects.toThrow(/TypeError/);
  });
});
