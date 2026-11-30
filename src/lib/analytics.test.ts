// The analytics seam's privacy guarantees (docs/plans/gdpr-consent-v1.md, T2). The /privacy page
// promises these, and "no consent banner" depends on them staying true.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANALYTICS_HOSTNAME,
  FORBIDDEN_PROP_KEYS,
  UMAMI_SCRIPT_PATH,
  BEFORE_SEND_HOOK,
  beforeSend,
  buildTrackerScript,
  createSettledSearchTracker,
  SEARCH_SETTLE_MS,
  sanitizeProps,
  shouldLoadAnalytics,
  trackEvent,
  trackSearch,
  trackSearchSelection,
} from "./analytics";

const track = vi.fn();
beforeEach(() => {
  track.mockClear();
  vi.stubGlobal("window", { ...globalThis.window, umami: { track } });
});
afterEach(() => vi.unstubAllGlobals());

describe("sanitizeProps", () => {
  it("drops every free-text key", () => {
    const params = Object.fromEntries(FORBIDDEN_PROP_KEYS.map((k) => [k, "x"]));
    expect(sanitizeProps({ ...params, kind: "a" })).toEqual({ kind: "a" });
  });

  it("keeps scalars and drops objects, arrays, null and undefined", () => {
    expect(
      sanitizeProps({
        a: 1,
        b: true,
        c: "s",
        d: null,
        e: undefined,
        f: {},
        g: [],
      }),
    ).toEqual({ a: 1, b: true, c: "s" });
  });

  it("returns undefined rather than an empty object", () => {
    expect(sanitizeProps({ search_term: "Иван Петров" })).toBeUndefined();
  });
});

describe("what is sent", () => {
  it("a search sends its result count and never the term", () => {
    trackSearch(7);
    expect(track).toHaveBeenLastCalledWith("search", { result_count: 7 });
  });

  it("a selection sends only the result type", () => {
    trackSearchSelection("candidate");
    expect(track).toHaveBeenLastCalledWith("select_search_result", {
      result_type: "candidate",
    });
  });

  it("a caller passing a name still cannot send it", () => {
    trackEvent("x", { label: "Иван Петров", kind: "mp" });
    expect(track).toHaveBeenLastCalledWith("x", { kind: "mp" });
  });

  it("is a no-op when the tracker is absent, and never throws", () => {
    vi.stubGlobal("window", {});
    expect(() => trackEvent("x")).not.toThrow();
    vi.stubGlobal("window", {
      umami: {
        track: () => {
          throw new Error("boom");
        },
      },
    });
    expect(() => trackEvent("x")).not.toThrow();
  });
});

describe("when the tracker loads", () => {
  const base = {
    dev: false,
    webdriver: false,
    hostname: ANALYTICS_HOSTNAME,
    websiteId: "id",
  };
  it("loads only in production, on the production host, for a human, with an id", () => {
    expect(shouldLoadAnalytics(base)).toBe(true);
    expect(shouldLoadAnalytics({ ...base, dev: true })).toBe(false);
    // Playwright and the og:image screenshots must never be counted.
    expect(shouldLoadAnalytics({ ...base, webdriver: true })).toBe(false);
    expect(shouldLoadAnalytics({ ...base, hostname: "localhost" })).toBe(false);
    expect(
      shouldLoadAnalytics({ ...base, hostname: "electionsbg-staging.web.app" }),
    ).toBe(false);
    expect(shouldLoadAnalytics({ ...base, websiteId: "" })).toBe(false);
  });

  it("skips crawlers that execute JS, keeps real browsers", () => {
    const bots = [
      "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.8103.78 Mobile Safari/537.36 (compatible; Google-Firebase)",
      "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)",
      "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
      "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)",
    ];
    for (const userAgent of bots)
      expect(shouldLoadAnalytics({ ...base, userAgent })).toBe(false);
    const browsers = [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Linux; Android 13; CUBOT KingKong 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
    ];
    for (const userAgent of browsers)
      expect(shouldLoadAnalytics({ ...base, userAgent })).toBe(true);
  });
});

describe("the tracker <script>", () => {
  const s = buildTrackerScript(document, "https://naiasno.bg");
  it("strips the query string and hash — ?q= carries chat questions and searches", () => {
    expect(s.getAttribute("data-exclude-search")).toBe("true");
    expect(s.getAttribute("data-exclude-hash")).toBe("true");
  });
  it("honours Do Not Track and counts only the production host", () => {
    expect(s.getAttribute("data-do-not-track")).toBe("true");
    expect(s.getAttribute("data-domains")).toBe(ANALYTICS_HOSTNAME);
  });
  it("is first-party and pins the collect origin", () => {
    // Without data-host-url the tracker posts to <script dir>/stats/api/send =
    // /stats/stats/api/send, a 404 that silently counts nothing.
    expect(s.getAttribute("src")).toBe(UMAMI_SCRIPT_PATH);
    expect(s.getAttribute("data-host-url")).toBe("https://naiasno.bg");
  });
  it("routes every send through the title-stripping hook", () => {
    expect(s.getAttribute("data-before-send")).toBe(BEFORE_SEND_HOOK);
    expect(
      beforeSend("event", { url: "/person/x", title: "Иван Петров" }),
    ).toEqual({
      url: "/person/x",
    });
  });
  it("never opts into session replay, heatmaps or performance capture", () => {
    // Umami 3 has tables for all three; they fill only if the tracker is asked to.
    const attrs = s.getAttributeNames();
    expect(
      attrs.filter((a) => /replay|heatmap|performance|recorder/.test(a)),
    ).toEqual([]);
  });
});

describe("createSettledSearchTracker — one event per settled query", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const typeOut = (
    tracker: ReturnType<typeof createSettledSearchTracker>,
    word: string,
  ) => {
    for (let i = 1; i <= word.length; i++) {
      tracker.update(word.slice(0, i), 10 - i);
      vi.advanceTimersByTime(200);
    }
  };

  it("typing a word char-by-char sends exactly one event, with the final count", () => {
    const tracker = createSettledSearchTracker();
    typeOut(tracker, "софия");
    expect(track).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("search", { result_count: 5 });
  });

  it("flush sends the pending term at once, and never twice for the same term", () => {
    const tracker = createSettledSearchTracker();
    tracker.update("софия", 3);
    tracker.flush();
    expect(track).toHaveBeenCalledTimes(1);
    tracker.flush(); // e.g. the blur that follows a selection
    tracker.update(" СОФИЯ ", 4); // late person rows for the same term
    vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2);
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("a cleared term sends nothing, and a new term after a pause sends again", () => {
    const tracker = createSettledSearchTracker();
    tracker.update("соф", 2);
    tracker.update("", 0);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2);
    expect(track).not.toHaveBeenCalled();
    tracker.update("пловдив", 1);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    tracker.update("варна", 2);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    expect(track).toHaveBeenCalledTimes(2);
  });

  it("searching the same term again after clearing the box counts twice", () => {
    const tracker = createSettledSearchTracker();
    tracker.update("софия", 3);
    tracker.flush();
    tracker.cancel();
    tracker.update("софия", 3);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    expect(track).toHaveBeenCalledTimes(2);
  });

  it("discard drops the pending term but keeps the duplicate guard", () => {
    const tracker = createSettledSearchTracker();
    tracker.update("соф", 2);
    tracker.discard();
    vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2);
    tracker.flush();
    expect(track).not.toHaveBeenCalled();
    tracker.update("софия", 3);
    tracker.flush();
    tracker.discard();
    tracker.update("софия", 3);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("never sends the term itself", () => {
    const tracker = createSettledSearchTracker();
    tracker.update("Иван Петров", 1);
    tracker.flush();
    expect(JSON.stringify(track.mock.calls)).not.toMatch(/Иван|иван/);
  });
});
