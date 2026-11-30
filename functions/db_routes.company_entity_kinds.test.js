// /api/db/company `entityKinds` — which hospital/school tiles CompanyDbScreen mounts.
//
// The screen hides a tile only on an explicit `false`; NULL means "unknown, mount them
// all". So the property worth pinning is that every failure of the probe degrades to
// NULL (never to false, which would silently drop a real hospital's tiles), and that a
// non-degrade error still surfaces instead of being swallowed.
//
//   npm run functions:test

const test = require("node:test");
const assert = require("node:assert/strict");
const { DB_ROUTES } = require("./db_routes.js");

const EIK = "101615428";
const err = (code) => Object.assign(new Error(`pg ${code}`), { code });
const isProbe = (sql) =>
  sql.includes("FROM nzok_hospital_payments WHERE eik") &&
  sql.includes("FROM schools WHERE eik");

const call = (probe) =>
  DB_ROUTES.company(
    (sql) => (isProbe(sql) ? probe() : Promise.resolve([])),
    { eik: EIK },
  ).then((r) => r.body);

test("passes the two flags through as booleans", async () => {
  const body = await call(() =>
    Promise.resolve([{ nzok: true, school: false }]),
  );
  assert.deepEqual(body.entityKinds, { nzok: true, school: false });
});

test("a non-hospital, non-school EIK is explicitly false on both", async () => {
  const body = await call(() =>
    Promise.resolve([{ nzok: false, school: false }]),
  );
  assert.deepEqual(body.entityKinds, { nzok: false, school: false });
});

for (const code of ["42P01", "42883", "55000", "55P03", "42501"]) {
  test(`a ${code} degrades to null (mount every tile), not false`, async () => {
    const body = await call(() => Promise.reject(err(code)));
    assert.equal(body.entityKinds, null);
  });
}

test("a statement timeout still rejects the payload", async () => {
  await assert.rejects(() => call(() => Promise.reject(err("57014"))));
});
