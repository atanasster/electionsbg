// The CR Deeds step of the TR daily refresh (daily_refresh.ts), separate so it can be
// tested without running the refresh. docs/plans/nightly-speed-v1.md B3.

import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { CrDeedsStore } from "./cr_deeds_store";
import { projectCrDeedsToState } from "./project_cr_deeds";
import { stampGeneration, type IncrementalResult } from "./reconstruct_state";

/**
 * Fold the CR Deeds captures into state.sqlite. After a full reconstruct every capture
 * is projected. After an incremental one: every company stamped since the last
 * projection that FINISHED (meta.cr_projected_gen — durable, so a projection that died
 * last night is redone tonight rather than leaving those companies without their CR
 * rows), plus the captures taken since the last projection, which are then stamped
 * with the run's generation so the PG load picks them up. The founding-date fold to PG
 * is a separate step (db:load:cr-founding:pg).
 */
export const projectCr = (
  statePath: string,
  crDbPath: string,
  inc: Extract<IncrementalResult, { mode: "incremental" }> | null,
): { only: Set<string> | null } => {
  const gen = inc?.gen ?? 0;
  const meta = (db: DatabaseSync, key: string): string | undefined =>
    (
      db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as
        | { value: string }
        | undefined
    )?.value;
  const finish = (fresh: Set<string>, through: string | null): void => {
    const db = new DatabaseSync(statePath);
    try {
      db.exec("BEGIN");
      if (fresh.size) stampGeneration(db, fresh, gen);
      const set = db.prepare(
        "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
      );
      set.run("cr_projected_gen", String(gen));
      if (through) set.run("cr_projected_through", through);
      db.exec("COMMIT");
    } finally {
      db.close();
    }
  };
  if (!fs.existsSync(crDbPath)) {
    finish(new Set(), null);
    return { only: null };
  }
  const store = new CrDeedsStore(crDbPath);
  try {
    let only: Set<string> | undefined;
    let fresh = new Set<string>();
    if (inc) {
      const db = new DatabaseSync(statePath, { readOnly: true });
      try {
        const through = meta(db, "cr_projected_through");
        const doneGen = Number(meta(db, "cr_projected_gen") ?? "0");
        const pending = (
          db
            .prepare("SELECT uic FROM uic_gen WHERE gen > ?")
            .all(doneGen) as Array<{
            uic: string;
          }>
        ).map((r) => r.uic);
        fresh = through ? store.freshSet(through) : store.freshSet();
        only = new Set([...pending, ...fresh]);
      } finally {
        db.close();
      }
    }
    const through = store.maxFetchedAt();
    const proj = projectCrDeedsToState(statePath, store, only);
    console.log(
      `[tr/daily-refresh] CR Deeds projection${only ? ` (${only.size.toLocaleString()} companies)` : ""}: ` +
        `${proj.companies.toLocaleString()} companies, ` +
        `${proj.parties.toLocaleString()} owner/officer rows merged, ` +
        `${proj.subjects.toLocaleString()} предмет-на-дейност gaps filled, ` +
        `${proj.seats.toLocaleString()} седалище gaps filled ` +
        `(of ${proj.seatsOffered.toLocaleString()} captures carrying a seat)`,
    );
    finish(fresh, through);
    return { only: only ?? null };
  } finally {
    store.close();
  }
};
