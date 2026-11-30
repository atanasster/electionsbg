import { describe, test, expect } from "vitest";
import {
  isUnsettled,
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
