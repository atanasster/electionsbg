// One request at a time per upstream host, for the whole watcher process.
//
// The watcher runs sources concurrently (run_pool.ts), and its pool is keyed on
// each source's declared `url`. That key cannot see the sources that fan out:
// `ministry_execution_reports` probes seven ministries' hosts, `capital_programs`
// ~30 municipal sites, `council_minutes` every wired council, `polls_gallup`'s
// press arm news.google.com. Keying the POOL on every host they touch would mean
// a hand-kept host list per source that drifts the day a URL changes. So the
// guarantee lives here instead, on the REQUEST: every fetch the watcher makes
// waits for its host's slot, so a site never sees two of our requests at once,
// whichever sources they come from. That is the politeness the serial watcher
// gave, at the granularity that matters to the site.
//
// The slot is held until the response HEADERS arrive (or the request fails);
// reading the body afterwards does not hold it. Requests made from a CHILD
// process (the BG-proxy retry in bg_fallback.ts) are outside this process and
// are not gated — they are one per failed source, and rare.

/** `www.nhif.bg` and `nhif.bg` are one site. */
export const normalHost = (host: string): string =>
  host.toLowerCase().replace(/^www\./, "");

const urlOf = (input: unknown): string | null => {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  if (input && typeof input === "object" && "url" in input)
    return String((input as { url: unknown }).url);
  return null;
};

const hostOf = (input: unknown): string | null => {
  const u = urlOf(input);
  if (!u) return null;
  try {
    return normalHost(new URL(u).hostname) || null;
  } catch {
    return null;
  }
};

const tails = new Map<string, Promise<void>>();

/** Run `fn` once `url`'s host has no other gated request in flight. A url with
 *  no parseable host is not gated. */
export const withHostSlot = async <T>(
  url: unknown,
  fn: () => Promise<T>,
): Promise<T> => {
  const host = hostOf(url);
  if (!host) return fn();
  const prev = tails.get(host) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => (release = r));
  const tail = prev.then(() => mine);
  tails.set(host, tail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    // Drop the entry once nobody queued behind us, so the map stays small.
    if (tails.get(host) === tail) tails.delete(host);
  }
};

let installed = false;

/** Route `globalThis.fetch` through the gate. Idempotent; the watcher calls it
 *  once before starting the pool. */
export const installFetchGate = (): void => {
  if (installed) return;
  installed = true;
  const raw = globalThis.fetch.bind(globalThis);
  globalThis.fetch = ((
    input: Parameters<typeof fetch>[0],
    init?: RequestInit,
  ) => withHostSlot(input, () => raw(input, init))) as typeof fetch;
};
