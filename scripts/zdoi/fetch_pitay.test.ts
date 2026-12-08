import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { classify, idArg } from "./fetch_pitay";
import { FINAL_STATUSES } from "./pitay_parse";
import { isRefreshDue, PitayStore } from "./pitay_store";

const fixture = (id: number) =>
  fs.readFileSync(
    path.join(__dirname, "__fixtures__", `pitay_${id}.html`),
    "utf8",
  );

describe("classify", () => {
  it("an application page is stored with its status", () => {
    expect(classify(200, fixture(8905), 8905)).toEqual({
      kind: "application",
      status: "Одобрено",
    });
  });
  it("only the platform's own not-found page is a missing id", () => {
    expect(classify(404, fixture(100), 100)).toEqual({ kind: "missing" });
  });
  it("a 200 that is not an application is retried, never recorded as missing", () => {
    expect(classify(200, "<html><h1>Поддръжка</h1></html>", 1).kind).toBe(
      "failed",
    );
  });
  it("a bare 404 or a 5xx is retried", () => {
    expect(classify(404, "Not Found", 1).kind).toBe("failed");
    expect(classify(503, "", 1)).toEqual({
      kind: "failed",
      reason: "HTTP 503",
    });
  });
});

describe("idArg", () => {
  it("defaults, parses, and refuses junk instead of a NaN range", () => {
    expect(idArg(undefined, 7)).toBe(7);
    expect(idArg("8905", 1)).toBe(8905);
    expect(() => idArg("abc", 1)).toThrow(/positive integer/);
    expect(() => idArg("0", 1)).toThrow();
  });
});

describe("PitayStore", () => {
  const dirs: string[] = [];
  const open = () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "pitay-"));
    dirs.push(d);
    return new PitayStore(path.join(d, "p.sqlite"));
  };
  afterEach(() => {
    for (const d of dirs.splice(0))
      fs.rmSync(d, { recursive: true, force: true });
  });

  it("round-trips a page and resumes past answered ids", () => {
    const s = open();
    s.put(8905, 200, fixture(8905), "Одобрено");
    s.put(100, 404, "", null);
    s.fail(7, "HTTP 503");
    expect([...s.answeredIds()].sort()).toEqual([100, 8905]);
    const pages = [...s.pages()];
    expect(pages.map((p) => p.id)).toEqual([8905]);
    expect(pages[0].html).toBe(fixture(8905));
    expect(s.counts()).toEqual({ pages: 1, missing: 1, failed: 1 });
    expect(s.missingIds()).toEqual([100]);
    // a later answer clears the failure
    s.put(7, 200, fixture(22940), "Прието на платформата");
    expect(s.counts().failed).toBe(0);
    s.close();
  });

  it("refreshes open requests now and leaves fresh final ones alone", () => {
    const s = open();
    s.put(1, 200, "x", "Одобрено");
    s.put(2, 200, "x", "Прието на платформата"); // no parsable date → young
    s.put(3, 200, "x", "Препратено по компетентност");
    s.put(4, 200, "x", "Непроизнесени в срок"); // just fetched: slow lane, not due
    expect(s.refreshIds(FINAL_STATUSES)).toEqual([2]);
    // far enough ahead, every page is past twice its period
    expect(
      s.refreshIds(FINAL_STATUSES, new Date(Date.now() + 400 * 86_400_000)),
    ).toEqual([1, 2, 3, 4]);
    s.close();
  });

  it("stores the submission date and dates a status from when it changed", () => {
    const s = open();
    s.put(8905, 200, fixture(8905), "Одобрено");
    const row = () =>
      s.db
        .prepare(
          "SELECT status_since, submitted_on FROM pitay_page WHERE id = 8905",
        )
        .get() as { status_since: string; submitted_on: string | null };
    const first = row();
    expect(first.submitted_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    s.db
      .prepare(
        "UPDATE pitay_page SET status_since = '2020-01-01T00:00:00Z' WHERE id = 8905",
      )
      .run();
    s.put(8905, 200, fixture(8905), "Одобрено"); // same status: keeps its date
    expect(row().status_since).toBe("2020-01-01T00:00:00Z");
    s.put(8905, 200, fixture(8905), "Възобновено"); // moved: re-dated
    expect(row().status_since > "2026").toBe(true);
    s.close();
  });
});

describe("isRefreshDue", () => {
  const NOW = new Date("2026-12-24T03:00:00Z");
  const daysAgo = (n: number) =>
    new Date(NOW.getTime() - n * 86_400_000).toISOString();
  const due = (r: Partial<Parameters<typeof isRefreshDue>[0]>) =>
    isRefreshDue(
      {
        id: 1,
        status: "Одобрено",
        fetchedAt: daysAgo(0),
        submittedOn: null,
        ...r,
      },
      FINAL_STATUSES,
      NOW,
    );

  it("re-reads a young open request every run", () => {
    expect(
      due({
        status: "Регистрирано/в процес на обработка",
        submittedOn: daysAgo(10).slice(0, 10),
      }),
    ).toBe(true);
  });

  it("moves an old open request to the weekly lane and an overdue one to the monthly", () => {
    const old = {
      status: "Очаква регистрация при задължен субект",
      submittedOn: "2025-01-01",
    };
    expect(due({ ...old, fetchedAt: daysAgo(3) })).toBe(false);
    expect(due({ ...old, fetchedAt: daysAgo(15) })).toBe(true); // > 2 periods
    expect(
      due({ status: "Непроизнесени в срок", fetchedAt: daysAgo(20) }),
    ).toBe(false);
    expect(
      due({ status: "Непроизнесени в срок", fetchedAt: daysAgo(61) }),
    ).toBe(true);
  });

  it("spreads due pages by id instead of a cliff", () => {
    // Every final page fetched 100 days ago — past 90, under 180.
    const ids = Array.from({ length: 9_000 }, (_, i) => i + 1);
    const dueIds = ids.filter((id) => due({ id, fetchedAt: daysAgo(100) }));
    expect(dueIds.length).toBe(100); // 1/90th
  });

  it("does not repeat the 2026-12-24 cliff of the old 30-day rule", () => {
    // The real shape: 17k final pages fetched on 2026-11-24, 30 days earlier.
    const ids = Array.from({ length: 17_000 }, (_, i) => i + 1);
    const n = ids.filter((id) =>
      due({ id, fetchedAt: "2026-11-24T10:00:00Z" }),
    ).length;
    expect(n).toBe(0);
    // …and once they reach 90 days, about 1/90th a night.
    const later = new Date("2027-02-23T03:00:00Z");
    const m = ids.filter((id) =>
      isRefreshDue(
        {
          id,
          status: "Одобрено",
          fetchedAt: "2026-11-24T10:00:00Z",
          submittedOn: null,
        },
        FINAL_STATUSES,
        later,
      ),
    ).length;
    expect(m).toBeLessThan(17_000 / 60);
  });
});
