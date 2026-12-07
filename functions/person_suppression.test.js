// Gates on the removal-on-request list (functions/person_suppression.js).
//
// Every case here uses a SYNTHETIC person: the repository is public, so a test naming the
// real people on the list would republish what they asked us to remove.

const test = require("node:test");
const assert = require("node:assert");
const {
  makeSuppression,
  sha256,
  isSuppressedSlug,
} = require("./person_suppression.js");
const { entries } = require("./person_suppressions.json");
const { handlePersonRequest } = require("./person_redirect.js");

const GUID = "0000ABCD-1111-2222-3333-444455556666";
const SLUG = "test-person-000000";
const s = makeSuppression([
  { registerGuidSha256: [sha256(GUID)], slugSha256: [sha256(SLUG)] },
]);

test("the list holds only SHA-256 hex — never a name, slug, GUID or filename", () => {
  const HEX = /^[0-9a-f]{64}$/;
  for (const e of entries) {
    for (const k of Object.keys(e)) {
      assert.ok(
        ["id", "receivedOn", "basis", "registerGuidSha256", "slugSha256"].includes(k),
        `unexpected field ${k}`,
      );
    }
    for (const h of [...(e.registerGuidSha256 || []), ...(e.slugSha256 || [])]) {
      assert.match(h, HEX);
    }
    assert.match(e.receivedOn, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test("a filing matches by its register GUID, in any case, with or without the sequence", () => {
  assert.ok(s.isSuppressedFiling(`https://register.cacbg.bg/2019/${GUID}95731.xml`));
  assert.ok(s.isSuppressedFiling(`${GUID.toLowerCase()}12.xml`));
  assert.ok(s.isSuppressedFiling(`${GUID}.xml`));
  assert.ok(!s.isSuppressedFiling("FABC4CD0-EE60-4532-8F5A-68404AE4F910212933.xml"));
  assert.ok(!s.isSuppressedFiling(null));
  assert.ok(!s.isSuppressedFiling("not-a-filing"));
});

test("a slug matches exactly, never by prefix", () => {
  assert.ok(s.isSuppressedSlug(SLUG));
  assert.ok(!s.isSuppressedSlug(`${SLUG}-2`));
  assert.ok(!s.isSuppressedSlug(""));
  assert.ok(!makeSuppression([]).isSuppressedSlug(SLUG));
});

test("the shipped list is wired: an unlisted slug is not suppressed", () => {
  assert.ok(!isSuppressedSlug("ivan-petrov-a1b2c3"));
});

const mkRes = () => ({
  statusCode: null,
  headers: {},
  body: null,
  location: null,
  set(k, v) {
    this.headers[k] = v;
    return this;
  },
  status(c) {
    this.statusCode = c;
    return this;
  },
  type() {
    return this;
  },
  send(b) {
    this.body = b;
    return this;
  },
  redirect(c, u) {
    this.statusCode = c;
    this.location = u;
    return this;
  },
});

for (const prefix of ["", "/en"]) {
  test(`a removed profile answers 410 without naming anyone (${prefix || "bg"})`, async () => {
    const res = mkRes();
    let resolved = false;
    const handled = await handlePersonRequest(
      { path: `${prefix}/person/${SLUG}` },
      res,
      {
        resolve: async () => {
          resolved = true;
          return "somewhere-else";
        },
        loadShell: async () => "<shell>",
        isSuppressed: s.isSuppressedSlug,
      },
    );
    assert.ok(handled);
    assert.strictEqual(res.statusCode, 410);
    assert.strictEqual(res.location, null, "must never redirect a removed profile");
    assert.ok(!resolved, "checked before the retired-slug lookup");
    assert.ok(!res.body.includes(SLUG));
    assert.match(res.body, /noindex/);
  });
}

test("an ordinary person URL is unaffected", async () => {
  const res = mkRes();
  await handlePersonRequest({ path: "/person/other-person-1" }, res, {
    resolve: async () => null,
    loadShell: async () => "<shell>",
    isSuppressed: s.isSuppressedSlug,
  });
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.body, "<shell>");
});
