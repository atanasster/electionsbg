// The facts about a magistrate's declarations that only the DOCUMENT states, carried across a
// roster reload.
//
// `db:load:magistrates:pg` opens with `TRUNCATE magistrate CASCADE`, which empties
// `magistrate_filing` too. Five of that table's columns (and the property count on the
// magistrate) come from the crawled PDFs via db:load:magistrate-filing-assets:pg, not from the
// roster artifact, so a reload used to write them back as NULL with every row count
// reconciling. On 2026-12-09 that reached Cloud SQL and stayed for a week.
//
// A filed document does not change, so its facts stay true whichever roster lists it. The key
// is `source_url`, the one identity both loaders share: names are re-spelled between vintages.

/** The slice of pg's client this needs, so a test can pass a fake. */
export interface FactsClient {
  query(sql: string): Promise<{ rows: unknown[] }>;
}

/** 185's columns, in COPY order. */
export const FILING_FACT_COLUMNS = [
  "kind",
  "period_year",
  "form_version",
  "table1_refused",
  "table2_refused",
] as const;

interface FactRow {
  source_url: string;
  kind: string;
  period_year: number | null;
  form_version: string | null;
  table1_refused: string | null;
  table2_refused: string | null;
  properties: number;
}

export interface CarriedFacts {
  /** False on a database 185 never reached: its columns do not exist and must not be COPYed. */
  available: boolean;
  /** Filings whose document had been read before the reload. */
  size: number;
  /** FILING_FACT_COLUMNS for one document; all NULL when it was never read. */
  filing(sourceUrl: string): (string | number | null)[];
  /** The declared-property count of one document. NULL means "not read", never "none". */
  propertyCount(sourceUrl: string | null | undefined): number | null;
}

/** Must run BEFORE the TRUNCATE, in the same transaction. */
export const readCarriedFacts = async (
  client: FactsClient,
): Promise<CarriedFacts> => {
  // Asked separately, not as a guard inside the query below: Postgres resolves relations at
  // parse time, so naming an absent table raises 42P01 whatever the WHERE says. 185 adds the
  // columns and then creates this table in one transaction, so the table implies the columns.
  const probe = await client.query(
    "SELECT to_regclass('public.magistrate_filing_asset') IS NOT NULL AS present",
  );
  const available = (probe.rows[0] as { present: boolean }).present;

  const facts = new Map<string, FactRow>();
  if (available) {
    // `kind` is set on every filing that was read ('unknown' is an answer), so it is what
    // separates "read, not refused" from "never read". table1_refused is NULL for both.
    const { rows } = await client.query(
      `SELECT DISTINCT ON (f.source_url)
              f.source_url, f.kind, f.period_year, f.form_version,
              f.table1_refused, f.table2_refused,
              coalesce(a.n, 0)::int AS properties
         FROM magistrate_filing f
         LEFT JOIN (SELECT source_url, count(*) AS n
                      FROM magistrate_filing_asset
                     WHERE table_num = '1'
                     GROUP BY source_url) a USING (source_url)
        WHERE f.kind IS NOT NULL
        ORDER BY f.source_url`,
    );
    for (const r of rows as FactRow[]) facts.set(r.source_url, r);
  }

  return {
    available,
    size: facts.size,
    filing: (url) => {
      const f = facts.get(url);
      return FILING_FACT_COLUMNS.map((c) => f?.[c] ?? null);
    },
    propertyCount: (url) => {
      const f = url ? facts.get(url) : undefined;
      return !f || f.table1_refused != null ? null : f.properties;
    },
  };
};
