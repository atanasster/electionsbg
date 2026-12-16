import { describe, expect, it } from "vitest";
import {
  FILING_FACT_COLUMNS,
  readCarriedFacts,
  type FactsClient,
} from "./magistrate_filing_facts";

const client = (present: boolean, rows: unknown[] = []): FactsClient => ({
  query: async (sql) => {
    if (sql.includes("to_regclass")) return { rows: [{ present }] };
    if (!present) throw new Error("42P01: queried a table that is absent");
    return { rows };
  },
});

const row = (source_url: string, over: object = {}) => ({
  source_url,
  kind: "annual",
  period_year: 2024,
  form_version: "3.0",
  table1_refused: null,
  table2_refused: null,
  properties: 2,
  ...over,
});

describe("readCarriedFacts", () => {
  it("returns a read document's facts in COPY order", async () => {
    const f = await readCarriedFacts(client(true, [row("u1")]));
    expect(f.size).toBe(1);
    expect(f.filing("u1")).toEqual(["annual", 2024, "3.0", null, null]);
    expect(f.filing("u1")).toHaveLength(FILING_FACT_COLUMNS.length);
    expect(f.propertyCount("u1")).toBe(2);
  });

  it("keeps 'none declared' apart from 'not read'", async () => {
    const f = await readCarriedFacts(
      client(true, [
        row("none", { properties: 0 }),
        row("refused", { table1_refused: "legacy form", properties: 0 }),
      ]),
    );
    expect(f.propertyCount("none")).toBe(0);
    expect(f.propertyCount("refused")).toBeNull();
    expect(f.propertyCount("never-read")).toBeNull();
    expect(f.propertyCount(undefined)).toBeNull();
    expect(f.filing("never-read")).toEqual([null, null, null, null, null]);
  });

  it("does not touch the asset table on a database that lacks it", async () => {
    const f = await readCarriedFacts(client(false));
    expect(f.available).toBe(false);
    expect(f.propertyCount("u1")).toBeNull();
  });
});
