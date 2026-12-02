# Lock hygiene — Cloud SQL baseline, 2026-12-02

The "before" figures for [postgres-lock-hygiene-v1.md](postgres-lock-hygiene-v1.md). Both
publishes below ran on 2026-12-02 BEFORE any T1–T4 code existed (T1a was committed
15:43Z). The first `db:load:*:cloud` run after that installs the `210_ddl_guards.sql`
helpers on Cloud SQL and applies the guarded schema files; compare that run against this.

Instance: `electionsbg-pg`, tier `db-custom-2-7680` (trial since 2026-11-30),
`temp_file_limit` 4,426,256 kB, `work_mem` 16 MB, `log_lock_waits` **off** during both runs
(turned on 2026-12-02 ~18:46Z, no restart).

## What was counted

Every 5xx served by the Cloud Run `db` service (`/api/db/*`), from Cloud Logging, assigned
to the publish step whose `[startedAt, startedAt + durationMs)` window contains it, using
the step trace in `state/perf/upload-watch-changes.jsonl`.

The **lock** column counts the 5xx with a latency of 1.9–2.5 s. That is the signature of
the readers' 2 s `lock_timeout` (55P03), i.e. a reader that queued behind an
AccessExclusiveLock. The rest are mostly 10 s statement timeouts and fast failures
(a relation missing mid-rebuild).

For comparison, the same 10:00–13:00Z window on 2026-12-01 (no publish) had **0** 5xx.

## Publish 1 — session `20261202T100017Z-6a2c`, 10:00–12:18Z (full chain)

1,129 5xx in 10:00–13:50Z, 1,067 of them inside a step window. Steps with any 5xx:

| step | duration (s) | 5xx | lock (~2 s) |
| ---- | -----------: | --: | ----------: |
| `db:load:pg:cloud` | 892 | 19 | 13 |
| `db:load:tenders:pg:cloud` | 681 | 26 | 26 |
| `db:load:awarder-seats:pg:cloud` | 138 | 1 | 0 |
| `db:load:annexes:pg:cloud` | 38 | 26 | 26 |
| `db:load:rollcall-derived:pg:cloud` | 221 | 1 | 0 |
| `db:load:tr:pg:cloud` | 972 | **648** | 134 |
| `db:load:tr-name-fold-people:pg:cloud` | 10 | 4 | 4 |
| `db:load:declarations:pg:cloud` (phase 1) | 86 | 44 | 43 |
| `db:load:declarations:pg:cloud --resolve` | 379 | 57 | 11 |
| `db:load:company-politicians:pg:cloud` | 149 | 13 | 13 |
| `db:load:persons-browse:pg:cloud` | 97 | **179** | 167 |
| `db:load:agri-hub-stats:pg:cloud` | 118 | 10 | 0 |

## Publish 2 — session `20261202T130338Z-c132`, 13:03–13:47Z (procurement chain)

40 5xx in the session, 38 inside a step window:

| step | duration (s) | 5xx | lock (~2 s) |
| ---- | -----------: | --: | ----------: |
| `db:load:pg:cloud` | 986 | 7 | 6 |
| `db:load:tenders:pg:cloud` | 649 | 2 | 2 |
| `db:load:annexes:pg:cloud` | 43 | 9 | 9 |
| `db:load:ted:pg:cloud` | 25 | 1 | 0 |
| `db:load:persons-browse:pg:cloud` | 74 | 19 | 18 |
| `db:load:person-search:pg:cloud` | 83 | 1 | 0 |

## How to read the comparison

T1–T4 remove the AccessExclusiveLock that a **warm re-apply** of a schema file took when
nothing had changed. They do NOT touch loads that rebuild a relation by design, so do not
expect those rows to move:

- `db:load:tr:pg:cloud` — `replaceTable` TRUNCATEs the four TR tables inside the COPY
  transaction (CLAUDE.md, the 003 CASCADE note). Its 648 is that, not a no-op re-apply.
- `db:load:persons-browse:pg:cloud` — 120 is DROP + CREATE of `person_browse_table`.
- `db:load:declarations:pg:cloud --resolve` — 090's `DROP MATERIALIZED VIEW … CASCADE`.

These rows are where a warm re-apply was a plausible cause, and so where a drop is the
signal that T1–T4 worked (an attribution, not yet verified — `log_lock_waits` was off):
`db:load:pg`, `db:load:tenders`, `db:load:annexes`, `db:load:declarations` phase 1,
`db:load:company-politicians`, `db:load:tr-name-fold-people`. A step's loader still does
its own data writes, so a non-zero count afterwards is not by itself a failure; read the
Cloud SQL `log_lock_waits` lines for that window to see which statement held the lock.

The first run after T1–T4 may also take one-off locks: where a cloud index or constraint
definition differs from the file, the guard rebuilds it once (`db:check-cloud` compares
object names and function bodies, not index or constraint definitions). Judge the second
run, not only the first.

## Reproducing the numbers

```bash
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="db"
  AND httpRequest.status>=500 AND timestamp>="<from>" AND timestamp<"<to>"' \
  --project elections-bg --limit 5000 --format="value(timestamp,httpRequest.latency)" > 5xx.tsv
```

Then bucket each row into the step window from `state/perf/upload-watch-changes.jsonl`
(filter on the run's `session`, use `startedAt` + `durationMs`), counting the rows with a
latency in [1.9, 2.5) s separately.
