// A bounded worker pool with a per-key cap, for the watcher's source loop.
//
// The watcher fingerprinted ~158 sources one at a time — 7–17 min a night, most
// of it waiting on the network (docs/plans/nightly-speed-v1.md B7). Running them
// concurrently is safe for the runner's own writes (writeState, the poll capture
// and the report entries are all synchronous, so no two sources interleave a
// read-modify-write), but NOT for the upstreams: several sources share a host,
// and politeness toward a site must not change. So the pool caps work per KEY
// (the source's hostname) as well as in total.
//
// Results come back in INPUT order, whatever order the tasks finish in, so the
// report and the state files stay deterministic.
//
// The key is a COARSE filter only. A source that fans out over many hosts is
// still a single key here; the per-REQUEST guarantee is host_gate.ts.

import { normalHost } from "./host_gate";

export interface PoolOptions<T> {
  /** At most this many tasks in flight overall. */
  concurrency: number;
  /** At most `perKey` tasks in flight sharing one key (default 1). */
  key: (item: T) => string;
  perKey?: number;
}

export const runPool = async <T, R>(
  items: readonly T[],
  opts: PoolOptions<T>,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> => {
  const concurrency = Math.max(1, Math.floor(opts.concurrency));
  const perKey = Math.max(1, Math.floor(opts.perKey ?? 1));
  const results = new Array<R>(items.length);
  const pending = items.map((_, i) => i);
  const inFlight = new Map<string, number>();
  let running = 0;
  let failure: { error: unknown } | null = null;

  return new Promise<R[]>((resolve, reject) => {
    const pump = (): void => {
      if (failure) {
        if (running === 0) reject(failure.error);
        return;
      }
      if (!pending.length && running === 0) {
        resolve(results);
        return;
      }
      // Start the earliest pending item whose key has room, until full.
      for (
        let p = 0;
        p < pending.length && running < concurrency && !failure;
      ) {
        const i = pending[p];
        let k: string;
        try {
          k = opts.key(items[i]);
        } catch (e) {
          // A throwing key fails the run the same way a throwing task does —
          // after whatever is in flight settles — never as an unhandled throw
          // out of a .finally() callback.
          pending.splice(p, 1);
          failure ??= { error: e };
          continue;
        }
        if ((inFlight.get(k) ?? 0) >= perKey) {
          p++;
          continue;
        }
        pending.splice(p, 1);
        inFlight.set(k, (inFlight.get(k) ?? 0) + 1);
        running++;
        // Started inside .then() so a SYNCHRONOUS throw in `fn` becomes a
        // rejection like any other rather than escaping pump().
        Promise.resolve()
          .then(() => fn(items[i], i))
          .then(
            (r) => {
              results[i] = r;
            },
            (e) => {
              failure ??= { error: e };
            },
          )
          .finally(() => {
            inFlight.set(k, (inFlight.get(k) ?? 1) - 1);
            running--;
            pump();
          });
      }
      // A key that threw with nothing in flight has no .finally() left to
      // report it, so settle here.
      if (failure && running === 0) reject(failure.error);
    };
    pump();
  });
};

/** The host a source talks to — its pool key. An unparseable url gets a key of
 *  its own, so it never blocks or is blocked by anything else. */
export const hostKey = (url: string, fallback: string): string => {
  try {
    return normalHost(new URL(url).hostname) || `id:${fallback}`;
  } catch {
    return `id:${fallback}`;
  }
};
