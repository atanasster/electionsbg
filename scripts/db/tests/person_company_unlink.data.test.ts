// A company an operator refused (data/person/link_overrides.json `companyUnlinks`) must not
// come back through the name bridge. Runs the resolver's own predicate over the live corpus,
// with and without the refusals, so a predicate that filters nothing cannot pass.
//
//   pnpm run test:data

import { test, afterAll } from "vitest";
import assert from "node:assert/strict";
import { allRows, end } from "../lib/pg";
import {
  BRIDGE_B_CTE,
  FOOTPRINT_CAP,
  NOT_UNLINKED_SQL,
} from "../../person/bridgeB";
import { loadCompanyUnlinks } from "../../person/overrideRegistry";
import { reportSkip } from "../../lib/report_skip";

const unlinks = loadCompanyUnlinks();

const bridged = async (
  refused: typeof unlinks,
): Promise<{ person_id: string; uic: string }[]> =>
  allRows(
    `WITH ${BRIDGE_B_CTE}
     SELECT DISTINCT h.person_id::text, h.uic
       FROM hits h JOIN footprint f ON f.person_id = h.person_id
      WHERE f.n_uic <= $1 AND ${NOT_UNLINKED_SQL}`,
    [FOOTPRINT_CAP, refused.map((u) => u.ref), refused.map((u) => u.eik)],
  );

const haveDb = await allRows<{ n: string }>(
  `SELECT count(*) n FROM person_role WHERE source = 'tr'`,
)
  .then(([r]) => Number(r.n) > 0)
  .catch(() => false);
const skip = haveDb ? false : "Postgres unreachable / person layer empty";
reportSkip(import.meta.url, skip);

afterAll(end);

test.skipIf(!!skip)(
  "the name bridge withholds exactly the refused companies",
  async () => {
    const people = await allRows<{ ref: string; person_id: string }>(
      `SELECT DISTINCT ref, person_id::text FROM person_role WHERE ref = ANY($1::text[])`,
      [unlinks.map((u) => u.ref)],
    );
    const refused = new Set(
      unlinks.flatMap((u) =>
        people
          .filter((p) => p.ref === u.ref)
          .map((p) => `${p.person_id}:${u.eik}`),
      ),
    );
    const key = (r: { person_id: string; uic: string }) =>
      `${r.person_id}:${r.uic}`;
    const all = (await bridged([])).map(key);
    const kept = new Set((await bridged(unlinks)).map(key));
    const withheld = all.filter((k) => !kept.has(k));
    assert.deepEqual(withheld.sort(), all.filter((k) => refused.has(k)).sort());
    assert.ok(
      withheld.length > 0,
      "no refusal matches a bridged pair any more — the predicate is untested",
    );
  },
  60_000,
);
