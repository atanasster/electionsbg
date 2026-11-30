// Anonymous client for the ЦАИС ЕОП JSON service behind app.eop.bg.
//
// The service is `https://service.eop.bg/api/v1/<Controller>/<Method>?<params>` —
// GET, NAMED parameters in the query string. Everything here was verified to answer
// with no session, cookie or token.
//
// ⚠️ THE OLD SURFACE IS GONE, AND IT FAILED AS `denied`, NOT AS AN ERROR. Until
// 2026-11 this was a WCF service, `POST /NX1Service.svc/<Method>` with a JSON body.
// That endpoint now answers 401 to every method, from any exit. A 401 is the result
// this client deliberately does NOT retry (it means "not anonymous"), so both
// crawlers ran to completion and recorded every subject as a `denied` failure, and
// the `/api/db/tender-document` route 502'd every link, with nothing else failing.
// The REST surface is what app.eop.bg itself calls. Find a method's controller in
// the app's JS chunks: each service class ends `get controller(){return"X"}`, and
// its calls read `getRequest("Method",{…params})`.
//
// ⚠️ THE DATE ENCODING CHANGED WITH IT. WCF serialised dates as `/Date(epochMs)/`;
// REST returns ISO-8601 with a zone (`2025-11-14T12:00:00Z`) for the same instant.
// The store holds both vintages, so `wcfDate` below reads both. The body SHAPES did
// not change: verified key-for-key on tender 169423 across all five tender kinds.
//
// ⚠️ THE ANONYMOUS SURFACE IS EXACTLY THE `GetPublic*` / `GetPublished*` PREFIX,
// plus RetrieveTenderAnnouncementDocuments and GetSignedUrlByDocumentId. 16 other
// per-tender methods were probed and every one is denied (401 ErrorCode 1, or 403
// ErrorCode 2) — including GetEvaluatedOffersByTenderId, so per-bidder scores are
// NOT available as structured data anywhere. Do not add a method to
// `METHOD_CONTROLLER` without probing it first.
//
// ⚠️ THE INVARIANT, inherited verbatim from the CR Deeds crawl (which exists because
// fetch_company_founded silently corrupted its own table by persisting `null` for
// every failure mode): an ANSWER and a FAILURE are different things and must never
// share a representation. Hence the discriminated result below — there is no way to
// hand a caller a "successful empty" that was actually a timeout. A confirmed empty
// body IS an answer (the register said "nothing here") and is returned as ok with
// `body: null`; a transport error is `ok: false` and must be retried, never stored.
//
// Measured behaviour (300-call burst, concurrency 6, 2026-08-03): 8.97 req/s,
// p50 567ms / p90 794ms / p99 2222ms, NO throttling (mean latency improved across the
// run), and 1.3% transient `fetch failed`. Retries are therefore mandatory, and the
// default concurrency is set at the measured-safe 6 rather than guessed higher.
//
// ⚠️ "No throttling" is evidence about a 300-call burst, NOT about a 26-hour crawl.
// Reading only this far is what left the first revision with no 429 handling at all —
// see the global throttle brake below, which exists for exactly that gap.

const SERVICE = "https://service.eop.bg/api/v1";
const ORIGIN = "https://app.eop.bg";

/** Politeness + identification. The register's robots.txt is `Allow: /`. */
const HEADERS: Record<string, string> = {
  Accept: "application/json",
  Origin: ORIGIN,
  Referer: `${ORIGIN}/`,
  "User-Agent": "electionsbg.com data pipeline (procurement/eop-dossier)",
};

/** Stamped on every stored answer. Bump it when the surface changes, so a row's
 *  vintage — and therefore its date encoding — is readable from the row. */
export const EOP_API_VERSION = "service.eop.bg/api/v1";
export const IANA_TZ = "Europe/Sofia";

/**
 * Which controller serves each anonymous method. Read from app.eop.bg's own JS
 * (2026-11-30) and probed. A method missing here is a programming error, not a
 * register answer, so `eopUrl` throws rather than guessing a controller — a guess
 * 401s, and a 401 is recorded as `denied` and never retried.
 */
export const METHOD_CONTROLLER: Readonly<Record<string, string>> = {
  GetPublishedTenderDetails: "PublishedTenders",
  GetPublicTenderAnnouncementsByTenderId: "PublishedTenders",
  GetPublishedContractListItems: "PublishedTenders",
  GetPublishedLots: "PublishedTenders",
  GetPublishedTenderExportsByTenderId: "PublishedTenders",
  // The app also calls this through `TenderAnnouncement/…`, which answered the same
  // body on the probe; `PublishedTenders` is the controller of the PUBLIC page.
  RetrieveTenderAnnouncementDocuments: "PublishedTenders",
  GetPublicBuyerProfileBasicInformation: "PublicBuyerProfile",
  GetSignedUrlByDocumentId: "DefaultDocument",
};

/** The GET URL for one call. Exported for eop_api.test.ts. */
export const eopUrl = (
  method: string,
  params: Record<string, unknown>,
): string => {
  const controller = METHOD_CONTROLLER[method];
  if (!controller)
    throw new Error(
      `eop_api: no controller known for "${method}" — probe it and add it to METHOD_CONTROLLER`,
    );
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params))
    if (v !== undefined && v !== null) qs.set(k, String(v));
  const q = qs.toString();
  return `${SERVICE}/${controller}/${method}${q ? `?${q}` : ""}`;
};

/** Why a call did not produce an answer. Every one of these is retryable EXCEPT
 *  `denied`, which means the method is not on the anonymous surface at all. */
export type EopFailReason =
  | "transport" // fetch threw — DNS, reset, timeout
  | "http" // non-200 that is not an auth denial
  | "denied" // 401/403 — not anonymous; retrying cannot help
  | "throttled" // 429/503 — the register asked us to slow down
  | "malformed"; // 200 with a body that is not JSON

export type EopResult<T> =
  | { ok: true; body: T | null; status: number }
  | { ok: false; reason: EopFailReason; status?: number; detail?: string };

const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms));

// ---- global throttle brake ---------------------------------------------------
//
// ⚠️ WHY A PROCESS-WIDE BRAKE AND NOT JUST A PER-CALL RETRY (plan §13.3).
// The first version folded 429 into the generic `http` branch: three tries at a
// fixed 400/800 ms backoff, then a recorded failure. Under real throttling, N
// concurrent workers would each independently hammer and then write failure rows —
// i.e. the crawl answers "slow down" by speeding up, and a 26-hour run could
// manufacture ~830k failures. No 429 was ever observed in ~1,700 requests, which is
// exactly why this was easy to get wrong: §2.1's "no throttling" is evidence about a
// 300-call burst, not about the full crawl.
//
// So a 429/503 sets a shared deadline that EVERY worker waits behind, honouring
// `Retry-After` when the register sends one. Cheap when it never fires.

const THROTTLE_STATUSES = new Set([429, 503]);
/** Cap so a hostile or malformed Retry-After cannot park the crawl for hours. */
const MAX_BACKOFF_MS = 120_000;
const DEFAULT_THROTTLE_MS = 5_000;
/** Ceiling on throttle-only retries, separate from `tries`.
 *
 *  Five, not more: with the escalation below (5s·2^n) the worst case is
 *  5+10+20+40+80 ≈ 155 s of waiting on ONE subject before it is finally recorded.
 *  Eight would be ~8.5 minutes, which is long enough that a throttled crawl looks
 *  hung rather than slow. */
const MAX_THROTTLE_RETRIES = 5;

let brakeUntil = 0;
let throttleHits = 0;

/** Seconds or an HTTP-date, per RFC 9110. Returns null when absent/unparseable.
 *  Exported for eop_api.test.ts — a wrong parse here either ignores the register's
 *  instruction or parks the crawl. */
export const parseRetryAfter = (v: string | null): number | null => {
  if (!v) return null;
  const t = v.trim();
  if (!t) return null;
  // Numeric-looking values are delay-seconds and are handled ONLY here. Falling
  // through to Date.parse for a malformed number is a trap: Date.parse("-1")
  // returns 2001-01-01, whose delta clamps to 0 — so a garbage Retry-After would
  // mean "no backoff at all" precisely when the register is asking us to stop.
  // A bad number returns null so the caller applies its own default instead.
  if (/^[+-]?\d+(\.\d+)?$/.test(t)) {
    const secs = Number(t);
    return Number.isFinite(secs) && secs >= 0
      ? Math.min(secs * 1000, MAX_BACKOFF_MS)
      : null;
  }
  const at = Date.parse(t);
  if (Number.isFinite(at))
    return Math.min(Math.max(0, at - Date.now()), MAX_BACKOFF_MS);
  return null;
};

const applyBrake = (ms: number): void => {
  throttleHits++;
  brakeUntil = Math.max(brakeUntil, Date.now() + ms);
};

/** Every worker waits behind the shared deadline before issuing a request. */
const awaitBrake = async (): Promise<void> => {
  for (;;) {
    const wait = brakeUntil - Date.now();
    if (wait <= 0) return;
    // Jitter, so N workers do not all observe the deadline crossing the same
    // millisecond and re-burst the register with `concurrency` simultaneous requests
    // — which is the first thing it sees after telling us to slow down.
    await sleep(Math.min(wait, MAX_BACKOFF_MS) + Math.random() * 250);
  }
};

/** How many times the register asked us to slow down — surfaced by the crawlers so
 *  a throttled run is visible in its summary rather than only in the failure rows. */
export const throttleCount = (): number => throttleHits;

/** One line for a crawler's run summary, or null when the register never throttled.
 *  Lives beside the state it describes so both crawlers report a throttle in the
 *  same words — the operator reading them is the same person. */
export const throttleSummary = (): string | null =>
  throttleHits
    ? `  ⚠ the register throttled us ${throttleHits} time(s) — the run backed off and ` +
      `continued, but re-check the concurrency before the next full pass.`
    : null;

/** Test-only. The brake is process-wide by design, which makes it sticky across
 *  tests sharing a module registry; without this a test that trips it silently
 *  delays every later test in the file. */
export const __resetThrottleForTests = (): void => {
  brakeUntil = 0;
  throttleHits = 0;
  failedTransportCalls = 0;
};

// ---- transport retries -------------------------------------------------------
//
// A transport failure (`fetch failed` — a reset, a DNS blip, a dropped proxy hop)
// used to share the generic budget: three tries 400/800 ms apart, i.e. the whole
// budget spent inside 1.2 s. That is shorter than the blips actually seen. Measured
// on the 2026-11-30 Phase 1 crawl through the BG proxy: 805 of ~40k calls (2%)
// ended in `fetch failed` at a STEADY 5–8 a minute, every endpoint alike — never
// a burst. A 2% call-level loss after three tries is not three independent 27%
// coin flips; it is a hiccup of a few seconds that all three tries fell inside,
// leaving ~9% of tenders with a missing piece for a later run to mop up.
//
// So a transport failure gets its OWN budget (the throttle's pattern — it does not
// spend `tries`), escalating 1 s, 2 s, 4 s, 8 s with jitter: ~15 s per call at
// most, long enough to ride out a blip.
//
// ⚠️ THE OUTAGE CUT-OFF IS WHAT MAKES THAT SAFE. Widening the backoff alone makes a
// REAL outage (the proxy down, the home line gone) ~12× slower to fail: every call
// would sit out its 15 s before giving up, and a crawl of ~440k calls would grind
// on for days instead of reporting „every call failed". So the process counts
// consecutive CALLS that ended in a transport failure, and past
// OUTAGE_CALL_THRESHOLD it stops granting the wide budget — calls fall back to the
// old fast-fail shape until one gets through, which resets the count. A blip never
// trips it (a blip is what the wide budget absorbs); only a sustained outage does.

const TRANSPORT_BASE_MS = 1_000;
const TRANSPORT_MAX_MS = 8_000;
/** Ceiling on transport-only retries, separate from `tries`: 1+2+4+8 ≈ 15 s. */
const MAX_TRANSPORT_RETRIES = 4;
/** Consecutive transport-failed calls after which the wide budget is withheld. */
export const OUTAGE_CALL_THRESHOLD = 25;

let failedTransportCalls = 0;

/** Escalating, capped, ±25% jittered — so N workers that all lost the same hop do
 *  not reconnect in the same millisecond. `base` 0 (tests) means no wait at all. */
const transportDelay = (n: number, base: number): number =>
  Math.min(base * 2 ** n, TRANSPORT_MAX_MS) * (0.75 + Math.random() * 0.5);

/** True while the process believes the exit is down — exported for the crawlers'
 *  summaries and for eop_api.test.ts. */
export const transportOutage = (): boolean =>
  failedTransportCalls >= OUTAGE_CALL_THRESHOLD;

/**
 * One anonymous call, with bounded retries on the transient reasons only.
 *
 * `tries` counts TOTAL attempts. A `denied` result short-circuits: the method is
 * not public, and hammering it neither helps us nor is polite.
 */
export const eopCall = async <T = unknown>(
  method: string,
  params: Record<string, unknown>,
  opts: { tries?: number; baseDelayMs?: number; transportBaseMs?: number } = {},
): Promise<EopResult<T>> => {
  const r = await eopCallInner<T>(method, params, opts);
  // Only a call that ENDED in a transport failure counts toward an outage; any
  // answer — even a 404 or a denial — proves the exit is up.
  failedTransportCalls =
    !r.ok && r.reason === "transport" ? failedTransportCalls + 1 : 0;
  return r;
};

const eopCallInner = async <T = unknown>(
  method: string,
  params: Record<string, unknown>,
  opts: { tries?: number; baseDelayMs?: number; transportBaseMs?: number },
): Promise<EopResult<T>> => {
  const tries = opts.tries ?? 3;
  const base = opts.baseDelayMs ?? 400;
  const transportBase = opts.transportBaseMs ?? TRANSPORT_BASE_MS;
  let transportRetries = 0;
  // Set by a transport failure that was granted a wide retry; otherwise the next
  // attempt waits the generic `base * attempt`.
  let transportWait: number | null = null;
  /** Called on a transport failure. True → retry after a transport backoff without
   *  spending `tries` (the caller must `attempt--`). False → fall back to the
   *  generic budget: the wide one is used up, or the exit looks down. */
  const grantTransportRetry = (): boolean => {
    if (transportOutage() || transportRetries >= MAX_TRANSPORT_RETRIES)
      return false;
    transportWait = transportDelay(transportRetries++, transportBase);
    return true;
  };
  let last: EopResult<T> = { ok: false, reason: "transport" };
  // A throttle gets its OWN budget and does not consume `tries`. Charging it against
  // the retry budget means the crawl abandons a subject purely because the register
  // was busy — turning a slow run into a failure-manufacturing one. The brake IS the
  // wait; the separate ceiling is what stops an indefinite hang.
  let throttleRetries = 0;
  // Outside the loop: an unknown method throws here, once, instead of being
  // mistaken for a transport failure and retried.
  const url = eopUrl(method, params);
  for (let attempt = 0; attempt < tries; attempt++) {
    if (transportWait !== null) await sleep(transportWait);
    else if (attempt > 0) await sleep(base * attempt);
    transportWait = null;
    await awaitBrake();
    let res: Response;
    try {
      res = await fetch(url, { method: "GET", headers: HEADERS });
    } catch (e) {
      last = {
        ok: false,
        reason: "transport",
        detail: (e as Error).message.slice(0, 120),
      };
      if (grantTransportRetry()) attempt--;
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      // Not on the anonymous surface. Deterministic — do not retry.
      return { ok: false, reason: "denied", status: res.status };
    }
    if (THROTTLE_STATUSES.has(res.status)) {
      // Engage the brake BEFORE consuming the body, so sibling workers start waiting
      // immediately rather than after this one finishes reading.
      const hinted = parseRetryAfter(res.headers.get("retry-after"));
      // Escalate when the register gives no hint — 5s, 10s, 20s … capped. A flat
      // backoff means ten consecutive throttles back off exactly as far as one.
      const ms =
        hinted ??
        Math.min(DEFAULT_THROTTLE_MS * 2 ** throttleRetries, MAX_BACKOFF_MS);
      applyBrake(ms);
      last = {
        ok: false,
        reason: "throttled",
        status: res.status,
        detail: `backing off ${ms}ms`,
      };
      if (++throttleRetries <= MAX_THROTTLE_RETRIES) attempt--;
      continue;
    }
    let text: string;
    try {
      text = await res.text();
    } catch (e) {
      last = {
        ok: false,
        reason: "transport",
        detail: (e as Error).message.slice(0, 120),
      };
      if (grantTransportRetry()) attempt--;
      continue;
    }
    if (!res.ok) {
      last = {
        ok: false,
        reason: "http",
        status: res.status,
        detail: text.slice(0, 120),
      };
      continue;
    }
    // A 200 with an empty body is the service's "nothing here" — an ANSWER.
    // (GetPublishedTenderDetails returns it for unpublished/draft tenderIds, which
    // is how the id-space walk distinguishes them; see §9.3 of the plan.)
    if (text === "") return { ok: true, body: null, status: res.status };
    try {
      return { ok: true, body: JSON.parse(text) as T, status: res.status };
    } catch {
      // Malformed JSON on a 200 is not transient — the service does not do this
      // under load, so a retry would just re-fetch the same broken body.
      return {
        ok: false,
        reason: "malformed",
        status: res.status,
        detail: text.slice(0, 120),
      };
    }
  }
  return last;
};

// ---- the per-tender surface -------------------------------------------------
// Every one takes `ianaTimeZone` except where noted; the service uses it to render
// its `/Date(ms)/` values, so passing a consistent zone keeps the store stable.

const withTz = (tenderId: number) => ({ tenderId, ianaTimeZone: IANA_TZ });

export const getTenderDetails = <T = unknown>(tenderId: number) =>
  eopCall<T>("GetPublishedTenderDetails", withTz(tenderId));

export const getAnnouncements = <T = unknown>(tenderId: number) =>
  eopCall<T>("GetPublicTenderAnnouncementsByTenderId", withTz(tenderId));

export const getExports = <T = unknown>(tenderId: number) =>
  eopCall<T>("GetPublishedTenderExportsByTenderId", withTz(tenderId));

export const getContractItems = <T = unknown>(tenderId: number) =>
  eopCall<T>("GetPublishedContractListItems", withTz(tenderId));

export const getLots = <T = unknown>(tenderId: number) =>
  eopCall<T>("GetPublishedLots", withTz(tenderId));

/** Documents attached to ONE announcement (протокол / доклад / решение). Note this
 *  method is NOT `Get*Public*`-prefixed yet is anonymous — verified 2026-08-03. */
export const getAnnouncementDocuments = <T = unknown>(announcementId: number) =>
  eopCall<T>("RetrieveTenderAnnouncementDocuments", {
    tenderAnnouncementId: announcementId,
  });

/** Buyer profile — address / NUTS / EIK, keyed by the OrganizationId that every
 *  GetPublishedTenderDetails response already carries. */
export const getBuyerProfile = <T = unknown>(organizationId: number) =>
  eopCall<T>("GetPublicBuyerProfileBasicInformation", { organizationId });

/** Presigned blob URL for one document. **30-MINUTE EXPIRY** — never persist the
 *  result; store (documentId, container, cloudName) and re-mint on demand. */
export const getSignedUrl = <T = unknown>(documentId: number) =>
  eopCall<T>("GetSignedUrlByDocumentId", { documentId });

// ---- date helper -------------------------------------------------------------

/** A full ISO-8601 datetime that carries its own zone (`Z` or `±hh:mm`). */
const ZONED_ISO =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

/**
 * Reads a register date in EITHER encoding the store holds: the WCF form
 * `/Date(1788555599000)/` (epoch ms, sometimes with a trailing offset that is
 * presentation only) from the retired NX1Service surface, and the zoned ISO form
 * `2025-11-14T12:00:00Z` the REST surface returns. Both name an absolute instant;
 * the result is normalised to `toISOString()`, so a re-fetched row loads to the
 * identical value its WCF-era copy did.
 *
 * A ZONE-LESS string („2026-08-04", „2026-08-04T12:00:00") is refused on purpose:
 * it names no instant, and guessing UTC would shift every Sofia-local date by 2–3 h
 * — across midnight for anything stamped late in the day. Null here means "the
 * service had no usable date", which is an answer.
 */
export const wcfDate = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const m = v.match(/\/Date\((-?\d+)/);
  if (m) {
    const ms = Number(m[1]);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  }
  const t = v.trim();
  if (!ZONED_ISO.test(t)) return null;
  const ms = Date.parse(t);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

// ---- bounded-concurrency map -------------------------------------------------

/**
 * Run `fn` over `items` with at most `concurrency` in flight, preserving order.
 * Deliberately not Promise.all over the whole list: the crawl is 127k tenders and
 * the service is a shared public register.
 */
export const mapPool = async <T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> => {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(
    Array.from(
      { length: Math.max(1, Math.min(concurrency, items.length)) },
      () => worker(),
    ),
  );
  return out;
};
