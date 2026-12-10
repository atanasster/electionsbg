// CANARY, not a data source: does the deployed `/api/db/tender-document` route still
// turn a document id into a signed ЦАИС download?
//
// It exists because of what happened without it. ЦАИС retired its WCF surface in
// 2026-08 and every „Документи" link on every /procurement tender page answered 502
// until 2026-11-30 — over three months — with nothing reporting it: the route
// degrades to a JSON 502 by design (the page then offers the app.eop.bg link), so no
// error reached a log anyone reads, and the crawler that would have noticed had not
// run since August.
//
// So the signal here is the ERROR, not a flip. `fingerprint()` THROWS when no attempt
// yields a redirect to ЦАИС's blob storage, which the runner records as `error` and
// the health ledger escalates after STANDING_FAILURE_RUNS days. The value it returns
// on success — the set of storage hosts the register signs to — is stable, and a flip
// in it (a third blob store, say) is worth one line in the report but no ingest.
//
// ⚠️ Probed through naiasno.bg, never elections-bg.web.app: the function refuses a
// request that did not come through the public origin („forbidden"). And Cloudflare
// itself answers a plain-text „error code: 502" now and then on a cold function
// (measured 2026-11-30: 2 of 6 calls, both followed by a clean 302), so a single
// failed call proves nothing — every id gets ATTEMPTS tries and one success is enough.

import type { Fingerprint, WatchSource } from "../types";

const ORIGIN = "https://naiasno.bg";
// Two documents from different 2021 procedures, both in the August capture that
// Cloud SQL has held since 2026-08 — so a 404 here means the INDEX lost them, which is
// itself worth an error. Both signed to blob.eop.bg (BlobStorageId 2) until the
// register moved them; on 2026-12-10 both sign to storage.eop.bg. TARGET accepts
// either, so that move shows as a host-set flip, not an error.
const DOCUMENT_IDS = [696186, 1277436];
const ATTEMPTS = 3;
const TARGET = /^https:\/\/(storage|blob)\.eop\.bg\//;

type Probe = { id: number; status: number | string; host?: string };

const probeOnce = async (id: number): Promise<Probe> => {
  try {
    const res = await fetch(`${ORIGIN}/api/db/tender-document?id=${id}`, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; naiasno-watch/1.0)" },
      signal: AbortSignal.timeout(20_000),
    });
    const loc = res.headers.get("location") ?? "";
    return TARGET.test(loc)
      ? { id, status: res.status, host: new URL(loc).host }
      : { id, status: res.status };
  } catch (e) {
    return { id, status: e instanceof Error ? e.name : "error" };
  }
};

const probe = async (id: number): Promise<Probe[]> => {
  const seen: Probe[] = [];
  for (let i = 0; i < ATTEMPTS; i++) {
    const p = await probeOnce(id);
    seen.push(p);
    if (p.host) break;
    await new Promise((r) => setTimeout(r, 2_000 * (i + 1)));
  }
  return seen;
};

export const tenderDocumentRoute: WatchSource = {
  id: "tender_document_route",
  label: "naiasno.bg /api/db/tender-document (ЦАИС signed-URL canary)",
  url: `${ORIGIN}/api/db/tender-document?id=${DOCUMENT_IDS[0]}`,
  cadence: "daily",
  // Nothing is published: this checks our own route against ЦАИС's signing API.
  publishes: "irregular",

  async fingerprint(): Promise<Fingerprint> {
    const runs = await Promise.all(DOCUMENT_IDS.map(probe));
    const failed = runs.filter((r) => !r.some((p) => p.host));
    if (failed.length)
      throw new Error(
        `tender-document route signed nothing for ${failed
          .map((r) => `${r[0].id} (${r.map((p) => p.status).join(", ")})`)
          .join("; ")} — every tender page's document links are down`,
      );
    const hosts = [
      ...new Set(runs.map((r) => r.find((p) => p.host)!.host!)),
    ].sort();
    return {
      value: hosts.join(","),
      detail: `${DOCUMENT_IDS.length}/${DOCUMENT_IDS.length} documents sign to ${hosts.join(", ")}`,
      meta: { hosts },
    };
  },
};
