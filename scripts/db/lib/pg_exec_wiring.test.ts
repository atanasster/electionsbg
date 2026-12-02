// exec()/execEach() wiring of the serving lock budget (pg.ts, LOCK-003): the SET must go
// to the same pooled client that runs the SQL, and only when the target is the serving
// database. pg_lock_budget.test.ts covers runWithLockBudget itself. No Postgres: `pg` is
// mocked, and pg.ts is re-imported per case because it reads DATABASE_URL at load.

import { afterEach, describe, expect, test, vi } from "vitest";

type Call = { client: number; sql: string };
const calls: Call[] = [];
let nextClient = 0;

vi.mock("pg", () => {
  class Pool {
    on() {}
    async query() {
      return { rows: [{ stamp: null }] };
    }
    async connect() {
      const id = ++nextClient;
      return {
        query: async (sql: string) => {
          calls.push({ client: id, sql });
          return { rows: [{ ok: true }] };
        },
        release: () => undefined,
      };
    }
  }
  return { default: { Pool }, Pool };
});

const load = async (url: string) => {
  vi.resetModules();
  vi.stubEnv("DATABASE_URL", url);
  return import("./pg");
};

afterEach(() => {
  calls.length = 0;
  vi.unstubAllEnvs();
});

const SERVING = "postgres://postgres@127.0.0.1:5434/electionsbg";
const LOCAL = "postgres://postgres:postgres@localhost:5433/electionsbg";

describe("exec / execEach on the serving database", () => {
  test("exec sets the lock budget on the client that runs the file", async () => {
    const { exec, SERVING_LOCK_TIMEOUT } = await load(SERVING);
    await exec("ALTER TABLE t ADD COLUMN c int");
    const set = calls.find((c) => c.sql.startsWith("SET lock_timeout"));
    const run = calls.find((c) => c.sql === "ALTER TABLE t ADD COLUMN c int");
    expect(set?.sql).toBe(`SET lock_timeout = '${SERVING_LOCK_TIMEOUT}'`);
    expect(run).toBeDefined();
    expect(set?.client).toBe(run?.client);
    expect(calls.at(-1)?.sql).toBe("RESET lock_timeout");
  });

  test("execEach sets it per statement on the same client", async () => {
    const { execEach } = await load(SERVING);
    await execEach("SELECT 1; SELECT 2;");
    const sqls = calls.map((c) => c.sql);
    expect(sqls.filter((s) => s.startsWith("SET lock_timeout"))).toHaveLength(
      2,
    );
    expect(new Set(calls.map((c) => c.client)).size).toBe(1);
  });
});

describe("exec / execEach locally", () => {
  test("set no lock budget", async () => {
    const { exec, execEach } = await load(LOCAL);
    await exec("SELECT 1");
    await execEach("SELECT 2; SELECT 3;");
    expect(calls.some((c) => /lock_timeout/.test(c.sql))).toBe(false);
  });
});
