// Cookieless, self-hosted audience measurement (Umami on Cloud Run, served first-party under
// /stats — see docs/plans/gdpr-consent-v1.md). This file is the ONLY analytics seam: every call
// site goes through `trackEvent`, so swapping the backend never touches a screen.
//
// ⚠ WHY THERE IS NO CONSENT BANNER, AND WHAT KEEPS IT THAT WAY. Umami sets no cookie and writes
// nothing to the device (its tracker only READS an opt-out flag), so ЗЕС чл. 4а asks for no
// consent. That conclusion holds only while this module never sends anything that identifies a
// person. Three rules follow, and each is enforced here rather than trusted to a caller:
//   1. No query string or hash ever leaves the page (`data-exclude-search` / `-hash`). On this
//      site `?q=` carries AI-chat questions and DbDataTable searches, i.e. free text.
//   2. Event props are scalars only, and free-text keys are refused (`FORBIDDEN_PROP_KEYS`).
//      Search terms and result labels are very often a person's name — personal data about a
//      third party that has no business in an analytics store.
//   3. Nothing loads in DEV, under automation, or off the production hostname.

declare global {
  interface Window {
    umami?: {
      track: (
        name: string,
        data?: Record<string, string | number | boolean>,
      ) => void;
    };
  }
}

/** Umami website id for naiasno.bg. Empty = analytics disabled (the loader no-ops). */
export const UMAMI_WEBSITE_ID = "4a29eca9-f428-4064-b974-0654598cce76";
/** Served by Firebase Hosting's `/stats/**` rewrite to the `umami` Cloud Run service. */
export const UMAMI_SCRIPT_PATH = "/stats/script.js";
/** Only the production host is counted — staging, preview channels and localhost never are. */
export const ANALYTICS_HOSTNAME = "naiasno.bg";

/** Prop keys that could carry free text. A call site passing one is a bug; the key is dropped. */
export const FORBIDDEN_PROP_KEYS = [
  "search_term",
  "term",
  "query",
  "q",
  "label",
  "result_label",
  "name",
  "title",
  "text",
  "url",
] as const;

type PropValue = string | number | boolean;

/** Keep scalar props, drop free-text keys and anything undefined/null/object. Exported for tests. */
export const sanitizeProps = (
  params?: Record<string, unknown>,
): Record<string, PropValue> | undefined => {
  if (!params) return undefined;
  const out: Record<string, PropValue> = {};
  for (const [k, v] of Object.entries(params)) {
    if ((FORBIDDEN_PROP_KEYS as readonly string[]).includes(k)) continue;
    if (
      typeof v === "string" ||
      typeof v === "number" ||
      typeof v === "boolean"
    )
      out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
};

/** Send a custom event. No-ops until the tracker has loaded (or when it never will). */
export const trackEvent = (
  eventName: string,
  eventParams?: Record<string, unknown>,
) => {
  if (typeof window === "undefined" || !window.umami) return;
  try {
    window.umami.track(eventName, sanitizeProps(eventParams));
  } catch {
    // Analytics must never break a page.
  }
};

/** A search ran. Only the result COUNT is recorded — never the term. */
export const trackSearch = (resultCount?: number) => {
  trackEvent("search", { result_count: resultCount });
};

/** How long the header search term must sit unchanged before it counts as one search. */
export const SEARCH_SETTLE_MS = 1500;

/**
 * Turns the header search's per-keystroke recomputation into ONE `search` event per settled
 * query. Before this, `trackSearch` fired on every keystroke: Umami recorded 1,075 `search`
 * events in 7 days against ~69 `select_search_result` (one session sent 257 in 47 min), so the
 * metric counted keystrokes and every one was a write into the shared Cloud SQL instance.
 *
 * - `update(term, count)` (re)arms a `delayMs` timer; only the last term before a pause sends.
 * - `flush()` sends the pending term now — call it on result selection and on blur, so a reader
 *   who picks a result inside the window is still counted, and counted BEFORE the selection.
 * - A term is never sent twice in a row (compared case/whitespace-folded), so person rows
 *   landing after a flush, or a blur after a selection, cannot double-count it.
 * - `discard()` drops the pending term (the caller cannot vouch for its count yet).
 * - An empty term cancels whatever is pending and resets the duplicate guard, so searching the
 *   same term again after clearing the box counts as a new search.
 *
 * The term is held in memory only to compare against — it never leaves the page; only the
 * result COUNT is sent, through `trackSearch`.
 */
export const createSettledSearchTracker = (delayMs = SEARCH_SETTLE_MS) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { term: string; count: number } | undefined;
  let lastSent: string | undefined;
  const clear = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const flush = () => {
    clear();
    const p = pending;
    pending = undefined;
    if (!p || p.term === lastSent) return;
    lastSent = p.term;
    trackSearch(p.count);
  };
  const update = (term: string, count: number) => {
    clear();
    const folded = term.trim().toLowerCase();
    if (!folded || folded === lastSent) {
      pending = undefined;
      return;
    }
    pending = { term: folded, count };
    timer = setTimeout(flush, delayMs);
  };
  const discard = () => {
    clear();
    pending = undefined;
  };
  const cancel = () => {
    discard();
    lastSent = undefined;
  };
  return { update, flush, discard, cancel };
};

/** A search result was picked. Only its TYPE is recorded — never the term, key or label. */
export const trackSearchSelection = (selectedType: string) => {
  trackEvent("select_search_result", { result_type: selectedType });
};

/** Crawlers that execute JS (Googlebot's renderer, Applebot, Meta-ExternalAgent …) ran the
 *  tracker on every page they rendered: measured 2026-11-28/29, ~99% of the `umami` service's
 *  1.5M requests/month, all discarded by Umami's own bot filter. Googlebot reaches the site as
 *  „… (compatible; Google-Firebase)" as well as „Googlebot", hence both. `bot[/;)]` rather
 *  than a bare `bot` so a phone brand such as CUBOT is still counted. Exported for tests. */
export const BOT_UA_RE =
  /bot[/;)]|crawl|spider|slurp|google-firebase|googleother|google-inspectiontool|meta-externalagent|facebookexternalhit|headlesschrome|lighthouse|chrome-lighthouse|bingpreview|semrush|ahrefs|bytespider|petalbot|yandex/i;

/** Whether the tracker should load in this environment. Exported for tests. */
export const shouldLoadAnalytics = (env: {
  dev: boolean;
  webdriver: boolean;
  hostname: string;
  websiteId: string;
  userAgent?: string;
}) =>
  !env.dev &&
  !env.webdriver &&
  !BOT_UA_RE.test(env.userAgent ?? "") &&
  env.websiteId !== "" &&
  env.hostname === ANALYTICS_HOSTNAME;

/** Name of the global the tracker calls (`window[data-before-send]`) before every send. */
export const BEFORE_SEND_HOOK = "naiasnoAnalyticsBeforeSend";

/** Drop the page title before it leaves the browser: on /person/… pages it IS a person's name.
 *  scripts/umami/privacy.sql nulls it server-side as well; this keeps it off the wire. */
export const beforeSend = (
  _type: string,
  payload: Record<string, unknown>,
): Record<string, unknown> => {
  const out = { ...payload };
  delete out.title;
  return out;
};

/** Build the tracker <script> element. Exported for tests. */
export const buildTrackerScript = (doc: Document, origin: string) => {
  const s = doc.createElement("script");
  s.defer = true;
  s.src = UMAMI_SCRIPT_PATH;
  s.dataset.websiteId = UMAMI_WEBSITE_ID;
  // The tracker would otherwise derive its endpoint from the script's directory (/stats) and
  // then append COLLECT_API_ENDPOINT (/stats/api/send) — /stats/stats/api/send. Pin the origin.
  s.dataset.hostUrl = origin;
  s.dataset.excludeSearch = "true";
  s.dataset.excludeHash = "true";
  s.dataset.doNotTrack = "true";
  s.dataset.domains = ANALYTICS_HOSTNAME;
  s.dataset.beforeSend = BEFORE_SEND_HOOK;
  return s;
};

let installed = false;
/** Load the tracker once, after the page is idle. Safe to call repeatedly. */
export const installAnalytics = () => {
  if (installed || typeof window === "undefined") return;
  installed = true;
  if (
    !shouldLoadAnalytics({
      dev: import.meta.env.DEV,
      webdriver: typeof navigator !== "undefined" && !!navigator.webdriver,
      hostname: window.location.hostname,
      websiteId: UMAMI_WEBSITE_ID,
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    })
  )
    return;
  (window as unknown as Record<string, unknown>)[BEFORE_SEND_HOOK] = beforeSend;
  const load = () =>
    document.head.appendChild(
      buildTrackerScript(document, window.location.origin),
    );
  const w = window as Window & {
    requestIdleCallback?: (
      cb: () => void,
      opts?: { timeout: number },
    ) => number;
  };
  // The deadline is load-bearing: Chrome never runs an idle callback in a HIDDEN tab, so without
  // it a page opened in a background tab was not counted until the reader switched to it (and
  // never if they closed it first). Measured on the live site 2026-09-30.
  if (typeof w.requestIdleCallback === "function")
    w.requestIdleCallback(load, { timeout: 5000 });
  else setTimeout(load, 2000);
};
