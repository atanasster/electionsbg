// Remove every person in functions/person_suppressions.json from ONE Postgres database.
// Run it against each database that serves or feeds the site (local, then Cloud SQL).
//
//   pnpm exec tsx scripts/person/suppress_db.ts                  # local, dry run
//   pnpm exec tsx scripts/person/suppress_db.ts --apply
//   DATABASE_URL=postgres://postgres@127.0.0.1:5434/electionsbg \
//     pnpm exec tsx scripts/person/suppress_db.ts --apply        # Cloud SQL
//
// The list stores only SHA-256s (see functions/person_suppression.js), so matching happens
// in SQL by hashing: a filing by the hash of the register GUID in its source_url, a person
// by the hash of their slug. A person also goes when every filing behind them goes; the
// older slugs that redirected to them go with them.
//
// Base rows are deleted in one transaction (RowExclusiveLock only — readers are never
// blocked), then the matviews that copy them are refreshed CONCURRENTLY, so no page that
// lists people goes down during the removal.

import {
  allRows,
  end,
  isServingDatabase,
  refreshMatviewConcurrently,
  withTx,
} from "../db/lib/pg";
import {
  suppressedGuidHashes,
  suppressedSlugHashes,
} from "../lib/person_suppression";

const APPLY = process.argv.includes("--apply");

/** SQL: the hex SHA-256 of the register GUID in a source_url / xml_file, or NULL. */
const guidHash = (col: string) =>
  `encode(sha256(convert_to(upper(substring(${col} from ` +
  `'([0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12})[0-9]*\\.xml$')), 'UTF8')), 'hex')`;
const slugHash = (col: string) =>
  `encode(sha256(convert_to(${col}, 'UTF8')), 'hex')`;

/** Matviews that copy person or declaration rows, in dependency order. */
const MATVIEWS = [
  "person_wealth_year",
  "person_cohort_wealth",
  "officials_rankings_table",
  "person_crypto_table",
  "person_abroad_table",
  "declaration_stake_company",
  "person_browse_table",
];

const exists = async (rel: string) =>
  (
    await allRows<{ r: string | null }>(`SELECT to_regclass($1)::text AS r`, [
      `public.${rel}`,
    ])
  )[0].r !== null;

const main = async () => {
  const guids = suppressedGuidHashes();
  const slugHashes = suppressedSlugHashes();
  console.log(
    `[suppress] ${isServingDatabase() ? "SERVING database" : "local database"} · ` +
      `${guids.length} register id(s), ${slugHashes.length} slug(s) on the list`,
  );

  const decls = await allRows<{
    declaration_id: string;
    person_id: string | null;
  }>(
    `SELECT declaration_id, person_id FROM declaration
      WHERE ${guidHash("source_url")} = ANY($1)`,
    [guids],
  );
  // A person whose slug is listed, or every one of whose filings is.
  const people = await allRows<{ person_id: string; slug: string }>(
    `SELECT p.person_id, p.slug FROM person p
      WHERE ${slugHash("p.slug")} = ANY($1)
         OR (p.person_id = ANY($2::bigint[])
             AND NOT EXISTS (SELECT 1 FROM declaration d
                              WHERE d.person_id = p.person_id
                                AND NOT (${guidHash("d.source_url")} = ANY($3))))`,
    [slugHashes, decls.map((d) => d.person_id).filter(Boolean), guids],
  );
  const pids = people.map((p) => p.person_id);
  // Their current slugs, plus older slugs listed or redirecting to them.
  const slugs = (
    await allRows<{ slug: string }>(
      `SELECT unnest($1::text[]) AS slug
       UNION SELECT slug FROM person_slug_retired
              WHERE target_slug = ANY($1) OR ${slugHash("slug")} = ANY($2)`,
      [people.map((p) => p.slug), slugHashes],
    )
  ).map((r) => r.slug);

  console.log(
    `[suppress] matched ${decls.length} filing(s), ${pids.length} person row(s), ${slugs.length} slug(s)`,
  );

  // [relation, WHERE clause] — every place a removed person's rows can sit. person's own
  // FK children (person_role, person_alias, …) and declaration's (assets, income, stakes,
  // events) go by ON DELETE CASCADE.
  const deletes: [string, string][] = [
    ["declaration", `${guidHash("source_url")} = ANY($1)`],
    ["declaration_obligation", `${guidHash("xml_file")} = ANY($1)`],
    [
      "declaration_subject_alias",
      `${guidHash("source_url")} = ANY($1) OR subject_ref = ANY($3)`,
    ],
    [
      "ingest_first_seen",
      `source = 'cacbg_declarations' AND ${guidHash("key")} = ANY($1)`,
    ],
    [
      "person_search",
      `href = ANY(SELECT '/person/' || s FROM unnest($3::text[]) s)`,
    ],
    ["official_roster", `slug = ANY($3)`],
    ["official_candidate_link", `official_slug = ANY($3)`],
    [
      "candidate_person",
      `person_id = ANY($2::bigint[]) OR person_slug = ANY($3)`,
    ],
    ["person_election_stats", `person_id = ANY($2::bigint[])`],
    ["company_politicians", `person_id = ANY($2::bigint[])`],
    ["graph_edge", `person_id = ANY($2::bigint[])`],
    ["graph_person_node", `person_id = ANY($2::bigint[]) OR slug = ANY($3)`],
    ["person_slug_retired", `slug = ANY($3) OR target_slug = ANY($3)`],
    ["person_slug_lock", `slug = ANY($3)`],
    ["person", `person_id = ANY($2::bigint[])`],
    // Operator scratch snapshots found on the local database; skipped where absent.
    ["_pid_before", `person_id = ANY($2::bigint[]) OR slug = ANY($3)`],
    ["_pwy_before", `person_id = ANY($2::bigint[])`],
    ["tmp_all_slugs", `slug = ANY($3)`],
    ["tmp_rank_slugs", `slug = ANY($3)`],
  ];

  let total = 0;
  await withTx(async (c) => {
    for (const [rel, where] of deletes) {
      if (!(await exists(rel))) continue;
      // A savepoint per relation: a column this database's copy lacks (42703) skips that
      // one relation, loudly, instead of aborting the whole removal.
      await c.query("SAVEPOINT s");
      let n = 0;
      try {
        const r = await c.query(
          // Every clause gets all three parameters; the type casts let a clause ignore
          // the ones it does not use.
          `${APPLY ? "DELETE FROM" : "SELECT 1 FROM"} ${rel} ` +
            `WHERE $1::text[] IS NOT NULL AND $2::bigint[] IS NOT NULL AND $3::text[] IS NOT NULL ` +
            `AND (${where})`,
          [guids, pids, slugs],
        );
        n = r.rowCount ?? 0;
        await c.query("RELEASE SAVEPOINT s");
      } catch (e) {
        if ((e as { code?: string }).code !== "42703") throw e;
        await c.query("ROLLBACK TO SAVEPOINT s");
        console.warn(`[suppress]   skip ${rel}: ${(e as Error).message}`);
        continue;
      }
      if (n) console.log(`[suppress]   ${rel}: ${n}`);
      total += n;
    }
    if (!APPLY) throw Object.assign(new Error("dry run"), { dryRun: true });
  }).catch((e) => {
    if (!(e as { dryRun?: boolean }).dryRun) throw e;
  });

  if (!APPLY) {
    console.log(`[suppress] dry run: ${total} row(s) would go — pass --apply`);
    return;
  }
  for (const mv of MATVIEWS) {
    if (await refreshMatviewConcurrently(mv))
      console.log(`[suppress]   refreshed ${mv}`);
  }
  console.log(`[suppress] removed ${total} row(s)`);
};

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(end);
