import { describe, test, expect } from "vitest";
import {
  isUnsettled,
  refreshReason,
  AWARD_WATCH_DAYS,
  AWARD_REFETCH_DAYS,
  ExplicitTenderStatus,
  SETTLE_MONTHS,
  MIN_REFETCH_DAYS,
} from "./eop_refresh";

const NOW = Date.parse("2026-11-30T00:00:00Z");
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

describe("isUnsettled", () => {
  test("a tender fetched young, long enough ago, is re-fetched", () => {
    expect(
      isUnsettled({
        publishedAt: "2026-06-01",
        fetchedAt: "2026-08-19T10:00:00Z",
        now: NOW,
      }),
    ).toBe(true);
  });

  // The rule retires itself: once a tender has been fetched at SETTLE_MONTHS+ old,
  // it no longer qualifies — otherwise --refresh-open re-crawls the corpus for ever.
  test("a tender fetched when already settled is left alone", () => {
    expect(
      isUnsettled({
        publishedAt: "2021-03-01",
        fetchedAt: "2026-08-19T10:00:00Z",
        now: NOW,
      }),
    ).toBe(false);
  });

  test("the age boundary is SETTLE_MONTHS at fetch, not at now", () => {
    const pub = Date.parse("2024-01-01T00:00:00Z");
    const justUnder = pub + (SETTLE_MONTHS * 30.44 - 2) * DAY;
    const justOver = pub + (SETTLE_MONTHS * 30.44 + 2) * DAY;
    const base = {
      publishedAt: iso(pub),
      now: justOver + (MIN_REFETCH_DAYS + 30) * DAY,
    };
    expect(isUnsettled({ ...base, fetchedAt: iso(justUnder) })).toBe(true);
    expect(isUnsettled({ ...base, fetchedAt: iso(justOver) })).toBe(false);
  });

  test("a recent fetch is not repeated before MIN_REFETCH_DAYS", () => {
    const base = { publishedAt: "2026-06-01" };
    expect(
      isUnsettled({
        ...base,
        fetchedAt: iso(NOW - (MIN_REFETCH_DAYS - 1) * DAY),
        now: NOW,
      }),
    ).toBe(false);
    expect(
      isUnsettled({
        ...base,
        fetchedAt: iso(NOW - (MIN_REFETCH_DAYS + 1) * DAY),
        now: NOW,
      }),
    ).toBe(true);
  });

  test("cancelled and archived procedures are terminal", () => {
    const base = {
      publishedAt: "2026-06-01",
      fetchedAt: "2026-08-19T10:00:00Z",
      now: NOW,
    };
    for (const s of [
      ExplicitTenderStatus.Canceled,
      ExplicitTenderStatus.Archived,
    ])
      expect(isUnsettled({ ...base, explicitStatus: s })).toBe(false);
    // „None" is the default for live AND finished procedures — never a stop signal.
    for (const s of [
      ExplicitTenderStatus.None,
      ExplicitTenderStatus.Paused,
      ExplicitTenderStatus.Resumed,
      null,
    ])
      expect(isUnsettled({ ...base, explicitStatus: s })).toBe(true);
  });

  test("anything missing or unparseable selects nothing", () => {
    for (const x of [
      { publishedAt: null, fetchedAt: "2026-08-19T10:00:00Z" },
      { publishedAt: "2026-06-01", fetchedAt: null },
      { publishedAt: "junk", fetchedAt: "2026-08-19T10:00:00Z" },
      { publishedAt: "2026-06-01", fetchedAt: "junk" },
    ])
      expect(isUnsettled({ ...x, now: NOW })).toBe(false);
  });
});

describe("refreshReason — the award-pending lane", () => {
  // 00640-2026-0051: fetched while offers were open, deadline passed, no contract.
  // Under the slow lane alone it would wait until 2027-02-28.
  const insait = {
    publishedAt: "2026-10-21",
    fetchedAt: "2026-11-30T17:48:13Z",
    offerPhaseEnd: "2026-12-10T21:59:59Z",
    hasContract: false,
  };

  test("a copy fetched before the deadline is due as soon as it passes", () => {
    const now = Date.parse("2026-12-11T06:00:00Z");
    expect(refreshReason({ ...insait, now })).toBe("award-pending");
    // …and the slow lane alone would not have selected it.
    expect(refreshReason({ ...insait, offerPhaseEnd: null, now })).toBeNull();
  });

  test("not before the deadline passes", () => {
    expect(
      refreshReason({ ...insait, now: Date.parse("2026-12-09T00:00:00Z") }),
    ).toBeNull();
  });

  test("after a post-deadline fetch, weekly", () => {
    const fetchedAt = "2026-12-12T00:00:00Z";
    const at = (days: number) =>
      refreshReason({
        ...insait,
        fetchedAt,
        now: Date.parse(fetchedAt) + days * DAY,
      });
    expect(at(AWARD_REFETCH_DAYS - 1)).toBeNull();
    expect(at(AWARD_REFETCH_DAYS)).toBe("award-pending");
  });

  test("retires once a contract is stored", () => {
    const now = Date.parse("2027-01-20T00:00:00Z");
    expect(refreshReason({ ...insait, now })).toBe("award-pending");
    expect(refreshReason({ ...insait, hasContract: true, now })).toBeNull();
  });

  test("retires when the watch window closes", () => {
    const end = Date.parse(insait.offerPhaseEnd);
    const fetchedAt = iso(end + 10 * DAY);
    const base = { ...insait, fetchedAt };
    expect(
      refreshReason({ ...base, now: end + (AWARD_WATCH_DAYS - 1) * DAY }),
    ).toBe("award-pending");
    // Past the window the slow lane takes over at its own cadence.
    expect(
      refreshReason({ ...base, now: end + (AWARD_WATCH_DAYS + 1) * DAY }),
    ).toBe("unsettled");
  });

  test("an unknown contract state never selects on this lane", () => {
    const now = Date.parse("2026-12-11T06:00:00Z");
    for (const hasContract of [null, undefined])
      expect(refreshReason({ ...insait, hasContract, now })).toBeNull();
  });

  test("cancelled is terminal for both lanes", () => {
    const now = Date.parse("2027-03-30T00:00:00Z");
    expect(refreshReason({ ...insait, now })).not.toBeNull();
    expect(refreshReason({ ...insait, cancelled: true, now })).toBeNull();
    expect(
      refreshReason({
        ...insait,
        explicitStatus: ExplicitTenderStatus.Canceled,
        now,
      }),
    ).toBeNull();
  });

  test("an unparseable deadline falls back to the slow lane", () => {
    const now = Date.parse("2026-12-11T06:00:00Z");
    expect(refreshReason({ ...insait, offerPhaseEnd: "junk", now })).toBeNull();
  });
});
