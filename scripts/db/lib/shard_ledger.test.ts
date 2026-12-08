import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import {
  isWeeklyFullDay,
  planShardLoad,
  readMonthShards,
  type MonthShard,
} from "./shard_ledger";

const MONDAY = new Date(2026, 11, 7, 3);
const SUNDAY = new Date(2026, 11, 6, 3);
const monthOf = (r: unknown) => (r as { date: string }).date.slice(0, 7);

/** A client whose pipeline_input_mark holds `marks` (full names). */
const fakeClient = (marks: Record<string, string>): PoolClient =>
  ({
    query: async (sql: string, params?: unknown[]) => {
      if (sql.includes("to_regclass"))
        return { rows: [{ r: "pipeline_input_mark" }] };
      if (sql.includes("starts_with")) {
        const prefix = String(params?.[0]);
        return {
          rows: Object.entries(marks)
            .filter(([n]) => n.startsWith(prefix))
            .map(([name, fingerprint]) => ({ name, fingerprint })),
        };
      }
      throw new Error(`unexpected query: ${sql}`);
    },
  }) as unknown as PoolClient;

const shard = (
  month: string,
  sha: string,
  dates = [`${month}-15`],
): MonthShard => ({
  month,
  file: `${month}.json`,
  sha,
  rows: dates.map((date) => ({ date })),
});

const plan = (
  marks: Record<string, string>,
  shards: MonthShard[],
  now = MONDAY,
) =>
  planShardLoad(fakeClient(marks), {
    prefix: "x:",
    shards,
    codeSha: "code1",
    monthOf,
    now,
  });

const ledger = {
  "x:code": "code1",
  "x:2026-01": "a",
  "x:2026-02": "b",
  "x:2026-03": "c",
};
const disk = [
  shard("2026-01", "a"),
  shard("2026-02", "b"),
  shard("2026-03", "c"),
];

describe("planShardLoad", () => {
  it("is a full load with no ledger", async () => {
    expect(await plan({}, disk)).toEqual({ mode: "full", reason: "no ledger" });
  });

  it("is a full load when the code mark differs", async () => {
    expect(await plan({ ...ledger, "x:code": "old" }, disk)).toEqual({
      mode: "full",
      reason: "loader code changed",
    });
  });

  it("reloads only the months whose sha changed", async () => {
    expect(
      await plan(ledger, [
        shard("2026-01", "a"),
        shard("2026-02", "B"),
        shard("2026-03", "c"),
      ]),
    ).toEqual({ mode: "scoped", changed: ["2026-02"] });
  });

  it("treats a vanished shard and a new shard as changed months", async () => {
    const four = { ...ledger, "x:2026-04": "d" };
    const onDisk = [
      ...disk,
      shard("2026-05", "e"),
      shard("2026-06", "f"),
      shard("2026-07", "g"),
    ];
    // 2026-04 vanished, 2026-05..07 new: 4 changed of 6 on disk is over half → full.
    expect((await plan(four, onDisk)).mode).toBe("full");
    expect(await plan(four, [...disk, shard("2026-05", "e")])).toEqual({
      mode: "scoped",
      changed: ["2026-04", "2026-05"],
    });
  });

  it("is scoped with nothing to reload when every sha matches", async () => {
    expect(await plan(ledger, disk)).toEqual({ mode: "scoped", changed: [] });
  });

  it("falls back to a full load when a row sits in the wrong month file", async () => {
    const misplaced = [
      shard("2026-01", "a", ["2026-01-02", "2026-02-01"]),
      ...disk.slice(1),
    ];
    const p = await plan(ledger, misplaced);
    expect(p.mode).toBe("full");
  });

  it("is a full load on Sundays", async () => {
    expect(await plan(ledger, disk, SUNDAY)).toEqual({
      mode: "full",
      reason: "weekly",
    });
    expect(isWeeklyFullDay(SUNDAY)).toBe(true);
    expect(isWeeklyFullDay(MONDAY)).toBe(false);
  });
});

describe("readMonthShards", () => {
  it("reads only YYYY/YYYY-MM.json and hashes the bytes", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "shards-"));
    mkdirSync(path.join(dir, "2026"));
    mkdirSync(path.join(dir, "by-id"));
    writeFileSync(
      path.join(dir, "2026", "2026-02.json"),
      '[{"date":"2026-02-03"}]',
    );
    writeFileSync(path.join(dir, "2026", "2026-01.json"), "[]");
    writeFileSync(path.join(dir, "2026", "notes.json"), "[]");
    writeFileSync(path.join(dir, "by-id", "abc.json"), "{}");
    const got = readMonthShards(dir);
    expect(got.map((s) => s.month)).toEqual(["2026-01", "2026-02"]);
    expect(got[1].rows).toEqual([{ date: "2026-02-03" }]);
    expect(got[0].sha).toMatch(/^[0-9a-f]{64}$/);
  });
});
