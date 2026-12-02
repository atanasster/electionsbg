// Static half of the lock-hygiene gate (docs/plans/postgres-lock-hygiene-v1.md, T4): no
// loader-applied schema file may carry a top-level `ALTER TABLE` on a table it did not just
// create, or a `DROP INDEX` it then re-creates — both take an AccessExclusiveLock on the
// served table on every load. No Postgres; runs in CI. The rule lives in
// ../lib/ddl_guard_scan.ts; warm_reapply_locks.data.test.ts runs the same files against
// the engine.

import { describe, expect, test } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  AE_BY_DESIGN,
  SCHEMA_DIR,
  loaderAppliedFiles,
  rebuildsByDesign,
  scanSql,
} from "../lib/ddl_guard_scan";

const FILES = loaderAppliedFiles();

describe("loader-applied schema files", () => {
  test("the derived file set is not vacuous", () => {
    // 003 (TR), 089 (declarations) and 113 (tenders) are each applied by a loader; if the
    // derivation stops finding them, the gate below has silently stopped looking.
    for (const f of [
      "003_tr_search.sql",
      "089_declarations.sql",
      "113_procurement_browser_covering_indexes.sql",
    ])
      expect(FILES).toContain(f);
    expect(FILES.length).toBeGreaterThan(100);
  });

  test("no top-level ALTER TABLE / re-created DROP INDEX on an existing table", () => {
    const violations = FILES.filter((f) => !(f in AE_BY_DESIGN)).flatMap((f) =>
      scanSql(f, fs.readFileSync(path.join(SCHEMA_DIR, f), "utf8")),
    );
    expect(
      violations.map((v) => `${v.file}: ${v.statement}`),
      "use ensure_column / ensure_constraint / ensure_index (210_ddl_guards.sql), or add the file to AE_BY_DESIGN with a reason",
    ).toEqual([]);
  });

  test("every AE_BY_DESIGN entry is still loader-applied", () => {
    expect(Object.keys(AE_BY_DESIGN).filter((f) => !FILES.includes(f))).toEqual(
      [],
    );
  });
});

describe("scanSql", () => {
  const scan = (sql: string) => scanSql("t.sql", sql).map((v) => v.statement);

  test("flags a reconcile ALTER, ignores prose and DO bodies", () => {
    expect(
      scan(`-- ALTER TABLE x ADD COLUMN y int; (prose)
CREATE TABLE IF NOT EXISTS x (a int);
ALTER TABLE x ADD COLUMN IF NOT EXISTS y int;
DO $$ BEGIN ALTER TABLE x ADD COLUMN z int; END $$;
SELECT ensure_column('x', 'w', 'ALTER TABLE x ADD COLUMN w int');`),
    ).toEqual(["ALTER TABLE x ADD COLUMN IF NOT EXISTS y int"]);
  });

  test("allows an ALTER on a table the file just created fresh", () => {
    expect(
      scan(`DROP TABLE IF EXISTS x;
CREATE TABLE x (a int);
ALTER TABLE x ADD CONSTRAINT x_pk PRIMARY KEY (a);`),
    ).toEqual([]);
  });

  test("sees an ALTER behind a block comment", () => {
    expect(
      scan(`/* a banner
   that spans lines */
ALTER TABLE x ADD COLUMN IF NOT EXISTS y int;`),
    ).toEqual(["ALTER TABLE x ADD COLUMN IF NOT EXISTS y int"]);
  });

  test("a DROP INDEX is a violation only when the file re-creates it", () => {
    expect(scan(`DROP INDEX IF EXISTS gone_ix;`)).toEqual([]);
    expect(
      scan(`DROP INDEX IF EXISTS i;
CREATE INDEX IF NOT EXISTS i ON x (a);`),
    ).toEqual(["DROP INDEX IF EXISTS i"]);
  });
});

describe("rebuildsByDesign", () => {
  test("reads top-level statements, not prose or function bodies", () => {
    expect(
      rebuildsByDesign(`-- we no longer DROP TABLE here
CREATE TABLE IF NOT EXISTS x (a int);`),
    ).toBe(false);
    expect(
      rebuildsByDesign(`CREATE OR REPLACE FUNCTION f() RETURNS void LANGUAGE sql AS $$
  INSERT INTO x VALUES (1);
$$;`),
    ).toBe(false);
    expect(rebuildsByDesign(`/* note */ REFRESH MATERIALIZED VIEW m;`)).toBe(
      true,
    );
  });
});
