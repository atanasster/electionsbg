// runWithLockBudget (pg.ts) — the bounded lock wait exec()/execEach() run under on the
// serving database. Pure: a fake client, no Postgres.

import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LOCK_RETRY_DELAYS_MS,
  SERVING_LOCK_TIMEOUT,
  runWithLockBudget,
  statementLabel,
} from "./pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const lockTimeout = () =>
  Object.assign(new Error("canceling statement due to lock timeout"), {
    code: "55P03",
  });

/** A client that records every query in order, the SQL run included. */
const fakeClient = (failures: Error[]) => {
  const calls: string[] = [];
  const client = {
    query: async (sql: string) => {
      calls.push(sql);
      if (sql === "MIGRATION") {
        const e = failures.shift();
        if (e) throw e;
      }
      return { rows: [] };
    },
  };
  return { client, calls };
};

const noSleep = async () => undefined;

describe("runWithLockBudget", () => {
  test("serving: SET on the same client, retries 55P03, then RESET", async () => {
    const { client, calls } = fakeClient([lockTimeout(), lockTimeout()]);
    const slept: number[] = [];
    const logged: string[] = [];
    await runWithLockBudget(
      client as never,
      true,
      () => client.query("MIGRATION"),
      {
        sleep: async (ms) => slept.push(ms),
        log: (m) => logged.push(m),
      },
    );
    expect(calls).toEqual([
      `SET lock_timeout = '${SERVING_LOCK_TIMEOUT}'`,
      "MIGRATION",
      "MIGRATION",
      "MIGRATION",
      "RESET lock_timeout",
    ]);
    expect(slept).toEqual(LOCK_RETRY_DELAYS_MS.slice(0, 2));
    expect(logged).toHaveLength(2);
    expect(logged[0]).toMatch(/retry 1\/5/);
  });

  test("not serving: no SET, no retry", async () => {
    const { client, calls } = fakeClient([lockTimeout()]);
    await expect(
      runWithLockBudget(
        client as never,
        false,
        () => client.query("MIGRATION"),
        {
          sleep: noSleep,
        },
      ),
    ).rejects.toMatchObject({ code: "55P03" });
    expect(calls).toEqual(["MIGRATION"]);
  });

  test("serving: gives up after the last retry and rethrows", async () => {
    const failures = Array.from({ length: 10 }, lockTimeout);
    const { client, calls } = fakeClient(failures);
    await expect(
      runWithLockBudget(
        client as never,
        true,
        () => client.query("MIGRATION"),
        {
          sleep: noSleep,
          log: () => undefined,
        },
      ),
    ).rejects.toMatchObject({ code: "55P03" });
    expect(calls.filter((c) => c === "MIGRATION")).toHaveLength(
      LOCK_RETRY_DELAYS_MS.length + 1,
    );
    expect(calls).not.toContain("RESET lock_timeout");
  });

  test("serving: any other error is not retried", async () => {
    const other = Object.assign(new Error("syntax"), { code: "42601" });
    const { client, calls } = fakeClient([other]);
    await expect(
      runWithLockBudget(
        client as never,
        true,
        () => client.query("MIGRATION"),
        {
          sleep: noSleep,
        },
      ),
    ).rejects.toBe(other);
    expect(calls.filter((c) => c === "MIGRATION")).toHaveLength(1);
  });
});

describe("the serving lock budget", () => {
  test("gives up before the /api/db readers queued behind it do", () => {
    const src = readFileSync(
      path.join(__dirname, "../../../functions/index.js"),
      "utf8",
    );
    const reader = Number(/lock_timeout:\s*(\d+)/.exec(src)?.[1]);
    expect(reader).toBeGreaterThan(0);
    const ours = Number(/^(\d+)s$/.exec(SERVING_LOCK_TIMEOUT)?.[1]) * 1000;
    expect(ours).toBeLessThan(reader);
  });
});

describe("statementLabel", () => {
  test("names the first locking statement, skipping comments and SETs", () => {
    expect(
      statementLabel(`/* header
ALTER TABLE in prose */
-- a line comment
SET check_function_bodies = off;
SELECT ensure_column('t', 'c', 'ALTER TABLE t ADD COLUMN c int');`),
    ).toBe("SELECT ensure_column('t', 'c', 'ALTER TABLE t ADD COLUMN c int');");
  });

  test("falls back to the first line of code", () => {
    expect(statementLabel("-- x\nANALYZE t")).toBe("ANALYZE t");
    expect(statementLabel("-- only a comment")).toBe("statement");
  });
});
