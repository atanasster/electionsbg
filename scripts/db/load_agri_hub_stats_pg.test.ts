// The agri-hub-stats input gate skips a rebuild when none of HUB_INPUTS moved. A relation
// that 162/163 read but HUB_INPUTS omits would make a change to it invisible — the cache
// would keep the previous vintage at a 200. This derives the set from the SQL itself.

import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HUB_INPUTS } from "./load_agri_hub_stats_pg";

const DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "schema",
  "pg",
);

// What the two files define or read that is not an input: their own outputs, their CTE
// names and catalog views.
const OUTPUTS = new Set([
  "agri_hub_stats_cache",
  "agri_political_link",
  "agri_cross_programme",
]);

test("HUB_INPUTS covers every relation 162 and 163 read", () => {
  for (const f of ["162_agri_hub_stats.sql", "163_agri_political.sql"]) {
    const sql = readFileSync(path.join(DIR, f), "utf8").replace(
      /--[^\n]*/g,
      "",
    );
    const ctes = new Set(
      [
        ...sql.matchAll(/\b([a-z_][a-z0-9_]*)\s+AS\s+(?:MATERIALIZED\s+)?\(/gi),
      ].map((m) => m[1].toLowerCase()),
    );
    const read = new Set(
      [...sql.matchAll(/\b(?:FROM|JOIN)\s+([a-z_][a-z0-9_]*)/gi)]
        .map((m) => m[1].toLowerCase())
        .filter(
          (n) =>
            !ctes.has(n) &&
            !OUTPUTS.has(n) &&
            !n.startsWith("pg_") &&
            // set-returning functions and lateral sources, not relations
            ![
              "unnest",
              "jsonb_each",
              "jsonb_array_elements",
              "lateral",
              "generate_series",
            ].includes(n),
        ),
    );
    const missing = [...read].filter(
      (n) => !(HUB_INPUTS as readonly string[]).includes(n),
    );
    assert.deepEqual(missing, [], `${f} reads relations HUB_INPUTS omits`);
  }
});
