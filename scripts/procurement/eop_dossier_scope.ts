// What an incremental tender-dossier load must re-project, and the УНП of every
// stored tender — read from the store's meta table when it is complete, otherwise by
// walking the stored bodies. Split out of load_tender_dossier_pg.ts (which runs its
// CLI on import) so both paths can be tested. docs/plans/nightly-speed-v1.md B4.

import type { EopDossierStore } from "./eop_dossier_store";

/** The tender-keyed store kinds — the ones whose subject_id IS a tenderId. */
export const TENDER_KINDS = new Set([
  "details",
  "announcements",
  "contract_items",
  "lots",
  "exports",
]);

/** УНП per tenderId, plus the УНП set that scopes the merge. Small by construction —
 *  131k short strings, not 131k × 400 KB bodies. */
export interface Scope {
  unpByTender: Map<number, string>;
  unps: string[];
}

/** The slice of a stored `details` body readScope needs. */
type Details = { SpecialNumber?: string };

export const readScope = (store: EopDossierStore): Scope => {
  const unpByTender = new Map<number, string>();
  // From the meta table when it is complete: the УНП of every tender without
  // decompressing 137k bodies (57 min on 2026-12-08). The body walk below is the
  // fallback for a store no current crawler has upgraded (nightly-speed-v1 B4).
  const meta = store.detailsMeta();
  if (meta) {
    for (const [tenderId, m] of meta)
      if (m.unp) unpByTender.set(tenderId, m.unp);
    return { unpByTender, unps: [...new Set(unpByTender.values())] };
  }
  for (const { subjectId, body } of store.iterate<Details>("details")) {
    const unp = body.SpecialNumber?.trim();
    // A body with no УНП is a lot stub, not a procedure (eop_tender_class.ts).
    if (unp) unpByTender.set(subjectId, unp);
  }
  return { unpByTender, unps: [...new Set(unpByTender.values())] };
};

/** Which tenders an incremental load must re-project: every tender with a changed
 *  tender-keyed row, plus the owner of every changed announcement_docs row (keyed on
 *  the announcement, so its tender comes from the announcements' child ids — the
 *  meta table, or a walk of the bodies on a store without one, and only when such
 *  a row exists). buyer_profile rows are keyed on
 *  the organisation and are upserted on every load regardless. */
export const changedTenders = (
  store: EopDossierStore,
  since: string,
): Set<number> => {
  const out = new Set<number>();
  const annIds = new Set<number>();
  for (const { kind, subjectId } of store.changedSince(since)) {
    if (TENDER_KINDS.has(kind)) out.add(subjectId);
    else if (kind === "announcement_docs") annIds.add(subjectId);
  }
  if (!annIds.size) return out;
  const children = store.announcementChildren();
  if (children) {
    for (const [tenderId, ids] of children)
      if (ids.some((id) => annIds.has(id))) out.add(tenderId);
    return out;
  }
  for (const { subjectId, body } of store.iterate<{ Id?: number }[]>(
    "announcements",
  ))
    if (Array.isArray(body) && body.some((a) => a.Id && annIds.has(a.Id)))
      out.add(subjectId);
  return out;
};
