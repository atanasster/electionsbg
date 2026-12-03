# Operator-item triage — the nightly's research pass

The pipeline report's **Needs operator** list is meant to hold only things a
human must decide. In practice most entries are not that. On the 2026-12-03
nightly all five were settled by reading sources:

| item | what it actually was | settled by |
| --- | --- | --- |
| `update-polls:polls-accept-inbox` | one real poll (AR 1062), one savings survey (AR 1061) | reading alpharesearch.bg; accept + exclude |
| `update-budget:investment-annex-pdf` | ETag millisecond jitter, same size and date | the watch-state history; ЗДБРБ 2026 has no annex |
| `update-budget:capital-programmes` | three Varna URLs refused one probe | the watch-state history |
| `fiscal_council_bg:fiscal_council_bg-manual` | a monthly-deficit statistic, no lever | reading the note |
| `update-culture:ncf-grant-results-url` | results already on konkursi.ncf.bg | reading the post |

So the unattended nightly (`electionsbg-watch`) runs a research pass after
ingest and before publish. It tries to settle each item from primary and
secondary sources, and it leaves only real judgement calls for the operator.

## Tools

- `pnpm run pipeline:triage` gives the evidence pack for the latest ingest
  run. For each open item it shows:
  - the instruction and the item's own playbook (`OperatorStep.resolve` in
    `scripts/pipeline/registry/handlers/*.ts`);
  - every triggering watch source, now vs. before the flip, with the flip
    classified as one of:
    - **`transient`**: every moved signature was a failed probe
      (`err:`/`status:`) on one side. The upstream did not change.
    - **`validator-noise`**: only an HTTP validator (ETag) moved; size and
      date did not.
    - **`content`**: a signature moved between two good probes, or a key
      appeared or vanished. Something was published.
    - **`unknown`**: the source keeps no per-item signatures, so read the
      detail lines and the upstream.
  - `--json` for scripts, `--session <id>` for an older run.
- `pnpm run pipeline:ack <handler> <id> --by agent --note "<evidence>"`
  closes the item. `--by agent` refuses to run without a note. Every ack, by
  anyone, is appended to `state/pipeline/ack_log.jsonl` as
  `{at, key, by, note}`. Commit it with `acks.json`.

## Protocol

For each item, in the report's order:

1. **Classify the flip.** `transient` or `validator-noise` with no other
   moved signature: ack with a note naming the classification and the moved
   keys. Do not re-run the handler; nothing upstream changed. Watcher code
   that keeps producing this noise should be fixed in the source
   (`capital_programs` carries the last good signature forward;
   `dv_investment_annex` no longer fingerprints the ETag).
2. **Read the primary source** the item names (`url`, the watch detail, the
   agency or ministry page). Decide from the document itself what was
   published, not from the watcher's one-liner.
3. **Confirm with a second, independent source** when the answer is a
   number or a fact that goes into the corpus. Press (mediapool, dnevnik,
   capital, bTV, BTA), the agency's own PDF against its web post, an
   official register, or `parliament.bg` / `dv.parliament.bg` for laws.
   Search with WebSearch. Polls follow the corpus rule: the agency's own
   publication is primary and Wikipedia is only a cross-check.
4. **Act within the playbook:**
   - Nothing for us (wrong race, wrong country, metadata, re-upload, an
     announcement rather than results): ack with the reason.
   - A small, fully-evidenced edit that the playbook allows (a pasted index
     value, a poll accept or exclude, `fiscal-council:triage --resolve`):
     make it. Run the handler (`pnpm run pipeline:ingest --only <handler>`,
     through `pnpm run bg --` when the exit is not BG). Commit by pathspec.
     Add its publish block to the upload manifest. Then ack, citing both
     sources.
   - Anything else stays open. Do not ack it.
5. **Never** guess a value, accept a figure only one source states when the
   playbook asks for two, write parser or code changes to make an item go
   away, or ack an item whose evidence you did not read in this session.

## What stays for the operator

Leave the item open and list it in the summary, with what you found and why
it is ambiguous, when any of these is true:

- the sources disagree on any figure, or the only source is a paraphrase;
- the value lives only in a chart or scan you cannot read reliably;
- the change needs a new parser, a new source URL in code, an OCR pass, a
  browser download behind a WAF, or a methodology decision (genre, base,
  scope, an allowlist ruling);
- the playbook says to leave it;
- the item has no playbook and the generic steps above do not settle it.

The summary's **Needs operator** list then contains only these items, each
with a one-line reason. It is followed by **Resolved by research**: each
acked item with its note.

## Adding a playbook

Add a `resolve:` string to the `OperatorStep` in the handler file. Name the
primary source, the confirming source, what counts as settled, and what must
be left. Manual-source handlers built with `manual()` in `sectors_local.ts`
share one default playbook; override it there if a source needs more.
