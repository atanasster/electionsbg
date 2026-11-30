import { describe, test, expect, vi, afterEach } from "vitest";
import {
  parseRetryAfter,
  wcfDate,
  mapPool,
  eopCall,
  eopUrl,
  METHOD_CONTROLLER,
  throttleCount,
  throttleSummary,
  transportOutage,
  OUTAGE_CALL_THRESHOLD,
  __resetThrottleForTests,
} from "./eop_api";

// Restore unconditionally. `vi.useRealTimers()` as the last statement of a test body
// never runs if an assertion above it throws, and fake timers would then leak into
// the setTimeout-based mapPool tests — turning one failure into four, with the
// reported failure pointing at the wrong test.
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  __resetThrottleForTests();
});

describe("parseRetryAfter", () => {
  // RFC 9110 allows delay-seconds OR an HTTP-date. Getting this wrong either
  // ignores the register's instruction (and we keep hammering) or parks the crawl.
  test("delay-seconds", () => {
    expect(parseRetryAfter("5")).toBe(5000);
    expect(parseRetryAfter("  30 ")).toBe(30_000);
    expect(parseRetryAfter("0")).toBe(0);
  });

  test("HTTP-date is resolved relative to now", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-03T12:00:00Z"));
    expect(parseRetryAfter("Mon, 03 Aug 2026 12:00:10 GMT")).toBe(10_000);
    // A date already in the past means "retry now", not a negative sleep.
    expect(parseRetryAfter("Mon, 03 Aug 2026 11:59:00 GMT")).toBe(0);
  });

  test("caps at 2 minutes so a hostile value cannot park the crawl", () => {
    expect(parseRetryAfter("99999")).toBe(120_000);
  });

  // Regression: Date.parse("-1") returns 2001-01-01, so routing a malformed NUMBER
  // through the date branch clamps to 0 — "no backoff" exactly when the register is
  // asking us to stop. A bad number must yield null so the caller's default applies.
  test("absent or unparseable yields null, so the caller uses its own default", () => {
    for (const v of [null, "", "   ", "soon", "-1", "-30", "1e", "NaN"])
      expect(parseRetryAfter(v)).toBeNull();
  });
});

describe("wcfDate", () => {
  // The service serialises dates as /Date(epochMs)/, sometimes with a trailing
  // offset. null means "the service had no date", which is an answer.
  test("parses the WCF form", () => {
    expect(wcfDate("/Date(1788555599000)/")).toBe("2026-09-04T20:59:59.000Z");
    // The trailing offset is presentation only — the epoch is already absolute, so
    // it must NOT shift the instant.
    expect(wcfDate("/Date(1788555599000+0300)/")).toBe(
      "2026-09-04T20:59:59.000Z",
    );
  });

  // The REST surface (2026-11) returns the same instant as zoned ISO. A re-fetched
  // row must load to the IDENTICAL value its WCF-era copy did, or every refresh
  // reads as a date change.
  test("parses the zoned ISO form to the same instant as the WCF form", () => {
    expect(wcfDate("2025-11-14T12:00:00Z")).toBe(
      wcfDate("/Date(1763121600000)/"),
    );
    expect(wcfDate("2025-11-14T14:00:00+02:00")).toBe(
      "2025-11-14T12:00:00.000Z",
    );
    expect(wcfDate("2025-11-14T12:00:00.123Z")).toBe(
      "2025-11-14T12:00:00.123Z",
    );
  });

  test("null for anything that is not a dated instant", () => {
    // Zone-less ISO names no instant; guessing UTC shifts Sofia dates by 2–3 h.
    for (const v of [
      null,
      undefined,
      "",
      "2026-08-04",
      "2026-08-04T12:00:00",
      "not a date",
      "2026-13-45T99:99:99Z",
      123,
      {},
    ])
      expect(wcfDate(v)).toBeNull();
  });
});

describe("mapPool", () => {
  test("preserves order regardless of completion order", async () => {
    const out = await mapPool([30, 10, 20], 3, async (ms, i) => {
      await new Promise((r) => setTimeout(r, ms));
      return i;
    });
    expect(out).toEqual([0, 1, 2]);
  });

  test("saturates the cap without exceeding it", async () => {
    let live = 0;
    let peak = 0;
    await mapPool(
      Array.from({ length: 20 }, (_, i) => i),
      4,
      async () => {
        live++;
        peak = Math.max(peak, live);
        await new Promise((r) => setTimeout(r, 1));
        live--;
        return null;
      },
    );
    expect(peak).toBeLessThanOrEqual(4);
    // …and actually reaches it. Without this a strictly serial implementation
    // (peak === 1) passes, so a regression that broke pooling would stay green
    // while the crawl silently ran ~4x slower.
    expect(peak).toBe(4);
  });

  test("an empty list does not spawn workers or hang", async () => {
    expect(await mapPool([], 6, async () => 1)).toEqual([]);
  });
});

describe("eopUrl", () => {
  // The retired WCF surface answered 401 to everything, which eopCall records as
  // `denied` and never retries — so a wrong URL here fails as data, not as an error.
  test("tender methods are GETs on the PublishedTenders controller", () => {
    expect(
      eopUrl("GetPublishedLots", {
        tenderId: 169423,
        ianaTimeZone: "Europe/Sofia",
      }),
    ).toBe(
      "https://service.eop.bg/api/v1/PublishedTenders/GetPublishedLots?tenderId=169423&ianaTimeZone=Europe%2FSofia",
    );
  });

  test("buyer profile and document signing use their own controllers", () => {
    expect(
      eopUrl("GetPublicBuyerProfileBasicInformation", { organizationId: 7 }),
    ).toBe(
      "https://service.eop.bg/api/v1/PublicBuyerProfile/GetPublicBuyerProfileBasicInformation?organizationId=7",
    );
    expect(eopUrl("GetSignedUrlByDocumentId", { documentId: 57383160 })).toBe(
      "https://service.eop.bg/api/v1/DefaultDocument/GetSignedUrlByDocumentId?documentId=57383160",
    );
  });

  test("null/undefined params are omitted, not sent as the string 'null'", () => {
    expect(
      eopUrl("GetPublishedLots", { tenderId: 1, x: null, y: undefined }),
    ).toBe(
      "https://service.eop.bg/api/v1/PublishedTenders/GetPublishedLots?tenderId=1",
    );
  });

  test("an unmapped method throws instead of guessing a controller", () => {
    expect(() => eopUrl("GetEvaluatedOffersByTenderId", {})).toThrow(
      /METHOD_CONTROLLER/,
    );
  });

  test("every method the crawlers call is mapped", () => {
    for (const m of [
      "GetPublishedTenderDetails",
      "GetPublicTenderAnnouncementsByTenderId",
      "GetPublishedContractListItems",
      "GetPublishedLots",
      "GetPublishedTenderExportsByTenderId",
      "RetrieveTenderAnnouncementDocuments",
      "GetPublicBuyerProfileBasicInformation",
      "GetSignedUrlByDocumentId",
    ])
      expect(METHOD_CONTROLLER[m]).toBeTruthy();
  });
});

// The brake is the headline of the §13.3 fix and is by nature never exercised in
// normal operation — the register has never throttled us in ~1,700 observed
// requests. Without these, a regression in it stays invisible until the exact
// emergency it was written for.
describe("eopCall throttling", () => {
  // `retry-after: 0` keeps these fast. Without a hint the backoff escalates
  // (5s, 10s, 20s …), which is correct behaviour but makes a unit test sleep for
  // minutes — so only the test that is specifically about waiting supplies a delay.
  const reply = (status: number, headers: Record<string, string> = {}) =>
    new Response("", { status, headers: { "retry-after": "0", ...headers } });

  test("a 429 yields `throttled`, not a generic `http` failure", async () => {
    vi.stubGlobal("fetch", async () => reply(429));
    const r = await eopCall("GetPublishedLots", {}, { tries: 1 });
    expect(r).toMatchObject({ ok: false, reason: "throttled", status: 429 });
    expect(throttleCount()).toBeGreaterThan(0);
  });

  test("503 counts as throttling too", async () => {
    vi.stubGlobal("fetch", async () => reply(503));
    expect(await eopCall("GetPublishedLots", {}, { tries: 1 })).toMatchObject({
      reason: "throttled",
    });
  });

  // The throttle budget is separate from `tries`, so a permanently-throttling
  // register must still terminate rather than spin forever.
  test("a sustained throttle terminates via its own budget", async () => {
    vi.stubGlobal("fetch", async () => reply(429));
    const r = await eopCall("GetPublishedLots", {}, { tries: 1 });
    expect(r).toMatchObject({ ok: false, reason: "throttled" });
    expect(throttleCount()).toBeLessThanOrEqual(10);
  });

  test("a 429 then a 200 succeeds, and Retry-After is actually waited out", async () => {
    let n = 0;
    vi.stubGlobal("fetch", async () =>
      ++n === 1
        ? reply(429, { "retry-after": "1" })
        : new Response('{"ok":1}', { status: 200 }),
    );
    const t0 = Date.now();
    const r = await eopCall<{ ok: number }>(
      "GetPublishedLots",
      {},
      { tries: 3, baseDelayMs: 0 },
    );
    expect(r).toMatchObject({ ok: true });
    expect(Date.now() - t0).toBeGreaterThanOrEqual(900);
  });

  test("the brake is process-wide: a concurrent call waits behind it", async () => {
    // A is throttled once (1s brake) then succeeds; B is never throttled itself.
    // B must still be held, because the brake is shared — that is the whole point,
    // and a per-call backoff would let B sail through while A waits.
    let n = 0;
    vi.stubGlobal("fetch", async (url: unknown) =>
      String(url).endsWith("/GetPublishedLots") && ++n === 1
        ? reply(429, { "retry-after": "1" })
        : new Response("{}", { status: 200 }),
    );
    const t0 = Date.now();
    const [, bMs] = await Promise.all([
      eopCall("GetPublishedLots", {}, { tries: 2, baseDelayMs: 0 }),
      // Start B a beat later so A's 429 has certainly landed and set the deadline.
      (async () => {
        await new Promise((r) => setTimeout(r, 50));
        const s = Date.now();
        await eopCall("GetPublishedTenderDetails", {}, { tries: 1 });
        return Date.now() - s;
      })(),
    ]);
    expect(bMs).toBeGreaterThanOrEqual(700);
    expect(Date.now() - t0).toBeLessThan(5000);
  });

  // A throttle must not consume the retry budget: charging it against `tries` makes
  // the crawl abandon a subject purely because the register was busy.
  test("a throttle does not spend a retry — the call still succeeds after several", async () => {
    let n = 0;
    vi.stubGlobal("fetch", async () =>
      ++n <= 3 ? reply(429) : new Response('{"ok":1}', { status: 200 }),
    );
    // tries: 1 would be exhausted immediately if throttles counted against it.
    const r = await eopCall<{ ok: number }>(
      "GetPublishedLots",
      {},
      { tries: 1 },
    );
    expect(r).toMatchObject({ ok: true });
    expect(throttleCount()).toBe(3);
  });

  test("a 401 short-circuits and never engages the brake", async () => {
    vi.stubGlobal("fetch", async () => reply(401));
    expect(await eopCall("GetPublishedLots", {}, { tries: 3 })).toMatchObject({
      reason: "denied",
    });
    expect(throttleCount()).toBe(0);
  });

  test("throttleSummary is null when quiet and names the count when not", async () => {
    expect(throttleSummary()).toBeNull();
    let n = 0;
    vi.stubGlobal("fetch", async () =>
      ++n === 1 ? reply(429) : new Response("{}", { status: 200 }),
    );
    await eopCall("GetPublishedLots", {}, { tries: 2, baseDelayMs: 0 });
    expect(throttleSummary()).toContain("1 time(s)");
  });
});

// Transport failures (`fetch failed`) get their own, wider budget — measured on the
// 2026-11-30 crawl, the old 1.2 s of retries lost 2% of calls to blips of a few
// seconds. `transportBaseMs: 0` keeps these fast; one test waits for real.
describe("eopCall transport retries", () => {
  const failing = () => {
    const f = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    vi.stubGlobal("fetch", f);
    return f;
  };
  const fast = { tries: 1, baseDelayMs: 0, transportBaseMs: 0 };

  test("a transport failure does not spend `tries` — a blip is ridden out", async () => {
    let n = 0;
    const f = vi.fn(async () => {
      if (++n <= 3) throw new TypeError("fetch failed");
      return new Response('{"ok":1}', { status: 200 });
    });
    vi.stubGlobal("fetch", f);
    // tries: 1 — the old shape would have recorded a failure on the first throw.
    expect(await eopCall("GetPublishedLots", {}, fast)).toMatchObject({
      ok: true,
    });
    expect(f).toHaveBeenCalledTimes(4);
  });

  test("a sustained transport failure terminates via its own budget", async () => {
    const f = failing();
    expect(await eopCall("GetPublishedLots", {}, fast)).toMatchObject({
      ok: false,
      reason: "transport",
      detail: "fetch failed",
    });
    // tries (1) + MAX_TRANSPORT_RETRIES (4)
    expect(f).toHaveBeenCalledTimes(5);
  });

  test("the transport backoff is actually waited out", async () => {
    let n = 0;
    vi.stubGlobal("fetch", async () => {
      if (++n === 1) throw new TypeError("fetch failed");
      return new Response("{}", { status: 200 });
    });
    const t0 = Date.now();
    await eopCall("GetPublishedLots", {}, { tries: 1, transportBaseMs: 200 });
    // 200 ms with ±25% jitter.
    expect(Date.now() - t0).toBeGreaterThanOrEqual(140);
  });

  // The cut-off is what keeps a REAL outage from costing ~15 s per call.
  test("a sustained outage withholds the wide budget until a call gets through", async () => {
    const f = failing();
    for (let i = 0; i < OUTAGE_CALL_THRESHOLD; i++)
      await eopCall("GetPublishedLots", {}, fast);
    expect(transportOutage()).toBe(true);
    f.mockClear();
    await eopCall("GetPublishedLots", {}, fast);
    expect(f).toHaveBeenCalledTimes(1); // fast-fail: tries only

    // One answer — any answer — proves the exit is back.
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    await eopCall("GetPublishedLots", {}, fast);
    expect(transportOutage()).toBe(false);

    const g = failing();
    await eopCall("GetPublishedLots", {}, fast);
    expect(g).toHaveBeenCalledTimes(5); // the wide budget is granted again
  });

  test("scattered failures between answers never trip the cut-off", async () => {
    let n = 0;
    // Runs of five fetches alternate failing and answering, so every call that
    // fails outright is followed by answered ones.
    vi.stubGlobal("fetch", async () => {
      n++;
      if (Math.floor((n - 1) / 5) % 2 === 0)
        throw new TypeError("fetch failed");
      return new Response("{}", { status: 200 });
    });
    for (let i = 0; i < OUTAGE_CALL_THRESHOLD * 3; i++)
      await eopCall("GetPublishedLots", {}, fast);
    expect(transportOutage()).toBe(false);
  });
});
