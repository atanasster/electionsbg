// The resolver's input gate (B6) skips a rebuild when its inputs hash the same. A
// relation the rebuild reads but the gate omits would make a change to it invisible —
// the person layer would keep the previous vintage. This derives the set from the SQL
// in every scripts/ module the resolver imports.

import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sourceClosure } from "../db/lib/input_mark";
import {
  RESOLVE_INPUTS,
  RESOLVE_MONEY_INPUTS,
  RESOLVE_OUTPUTS,
} from "./resolve_persons";

const inputNames = [
  ...RESOLVE_INPUTS.map((s) => (typeof s === "string" ? s : s.table)),
  ...RESOLVE_MONEY_INPUTS,
];

const DIR = path.dirname(fileURLToPath(import.meta.url));
// Every scripts/ module in the resolver's import closure — the src/ ones are UI data
// helpers and issue no SQL.
const FILES = sourceClosure(path.join(DIR, "resolve_persons.ts")).filter((f) =>
  path.relative(path.join(DIR, "../.."), f).startsWith("scripts/"),
);

// Set-returning functions, aliases of a VALUES list, and words the regex picks up
// from prose rather than SQL.
const NOT_RELATIONS = new Set([
  "unnest",
  "generate_series",
  "jsonb_array_elements",
  "jsonb_each",
  "lateral",
  "pg_constraint",
]);

test("RESOLVE_INPUTS covers every relation the resolver's SQL reads", () => {
  const read = new Set<string>();
  const ctes = new Set<string>();
  for (const f of FILES) {
    // Comments are prose, not SQL — a block comment can quote a query in backticks.
    const src = readFileSync(f, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/[^\n]*$/gm, "");
    // SQL lives in template literals; only scan inside them.
    for (const lit of src.matchAll(/`([^`]*)`/g)) {
      const sql = lit[1].replace(/--[^\n]*/g, "");
      for (const m of sql.matchAll(
        /\b([a-z_][a-z0-9_]*)(?:\s*\([^)]*\))?\s+AS\s+(?:NOT\s+)?(?:MATERIALIZED\s+)?\(/gi,
      ))
        ctes.add(m[1].toLowerCase());
      // Uppercase keywords only: this repo writes SQL that way, and it keeps prose in
      // log-message templates („absent from canonical_parties.json") out of the set.
      for (const m of sql.matchAll(/\b(?:FROM|JOIN)\s+([a-z_][a-z0-9_]*)/g))
        read.add(m[1].toLowerCase());
    }
  }
  const known = new Set<string>([...inputNames, ...RESOLVE_OUTPUTS]);
  const missing = [...read]
    .filter((n) => !ctes.has(n) && !NOT_RELATIONS.has(n) && !known.has(n))
    .filter((n) => n.length > 2) // single-letter table aliases (`FROM f`) are CTE refs
    // System catalogs (lib/pg.ts's own housekeeping) are not data inputs.
    .filter((n) => !n.startsWith("pg_"))
    .sort();
  assert.deepEqual(
    missing,
    [],
    "relations the resolver reads that RESOLVE_INPUTS omits",
  );
});

test("no relation is both an input and an output", () => {
  const out = new Set<string>(RESOLVE_OUTPUTS);
  assert.deepEqual(
    inputNames.filter((t) => out.has(t)),
    [],
  );
});
