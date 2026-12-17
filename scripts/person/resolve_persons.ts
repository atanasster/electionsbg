// The person resolver (plan §3) — reads the PG-resident office-holder sources, parses
// + blocks + clusters them (nameParts.ts + cluster.ts), and rebuilds the person /
// person_role / person_alias tables. Idempotent: a full TRUNCATE+rebuild with
// DETERMINISTIC slugs, so re-running yields the same person_ids (like
// rebuild_ngo_board_links). SLUG PERSISTENCE is implemented (migration 099 +
// slugLock.ts): the name-hash tier reuses each person's locked slug across re-resolves,
// so /person URLs and the watchlist survive cluster drift instead of churning ~a third
// of non-MP slugs each rebuild.
//
// Scope so far: magistrate + officials (executive + municipal) + MPs + candidates (CIK,
// per-election by-slug shards) + donors (ЕРИК campaign finance) + local mayors/councillors
// (mi/chmi elected office holders) + sanctions (OFAC/EU, curated)
// + regulators (curated rosters of independent bodies). The mp id is the
// cross-source GOLD KEY — Tier 0 — carried by MPs and by any candidacy resolved to a seat
// (mpId), and is unioned across blocks so a name variant can't scatter one MP. Cross-source
// merges are the safe ones: same mp id (Tier 0), a name-independent corroborant (Tier 1:
// shared company / birth date / party+place, VETOED by a conflicting patronymic), or a
// globally-unique full name (Tier 2). Donors are 2-part and never auto-merge (privacy:
// public_default=false → internal-only). TR officers are BRIDGED two ways, never materialized
// on their own: Bridge A (shared company) attaches a person's TR footprint on a company they
// already declare/link to (magistrate_company + company_politicians) via the strong shared-uic
// corroborant; Bridge B (unique full name) discovers the footprint of a globally-unique-named
// public person on the one company their exact name appears on (Tier-2, double-gated). Review
// candidates (§3 tier 3) persist to person_review_candidate. Human adjudications
// (person_link_override) apply LAST (Tier 4, scripts/person/overrides.ts): a fold-level
// merge/split, and a ref-level split that ISOLATES one mention — the only key specific enough
// to undo a wrong Tier-0 gold union (a candidacy matchMp()'d onto the wrong same-name MP).
//
//   pnpm exec tsx scripts/person/resolve_persons.ts
//   DATABASE_URL=postgres://postgres@127.0.0.1:5434/electionsbg pnpm exec tsx scripts/person/resolve_persons.ts
//
// A successful run stamps state/ingest/update-persons.json and appends a
// data-changes row. `--no-stamp` suppresses both — the cloud publish passes it,
// and a scratch run should too. The package script forwards it as-is (pnpm
// passes a bare `--` through literally, so do not add one):
//
//   pnpm exec tsx scripts/person/resolve_persons.ts --no-stamp
//   pnpm run db:resolve:persons --no-stamp

import { oblastKeyFor } from "./oblastKey";
import fs, { globSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { allRows, withTx, withClient, end, exec } from "../db/lib/pg";
import {
  contentFingerprint,
  fileTreeFingerprint,
  forceRebuild,
  readMark,
  schemaFileSha,
  sourceClosureSha,
  writeMark,
} from "../db/lib/input_mark";
import { createHash } from "node:crypto";
import { collapseSlugRedirectChainsVerbose } from "./collapse_slug_chains";
import {
  isOfficialSource,
  personSourceForOfficial,
} from "../../src/lib/officialSources";
import { copyRows } from "../db/lib/copy";
import { parseName } from "./nameParts";
import { writeIngestState } from "../lib/ingest-state";
import { appendDataChange } from "../lib/data-changes";
import { clusterBlock, type Mention } from "./cluster";
import { BRIDGE_B_CTE, FOOTPRINT_CAP, NOT_UNLINKED_SQL } from "./bridgeB";
import { TIER_V_SERVED_IDENTITIES_SQL } from "./tierV";
import { PERSON_GUID_SQL_PATTERN } from "../officials/slug_identity";
import { decisionViewUrl } from "../comdos/sources";
import {
  DS_MP_JOIN_SQL,
  dsCategoryLabel,
  dsMpParams,
  type DsMpMatch,
  type RosterMp,
} from "./dsJoin";
import { applyOverrides, parseOverrides, type OverrideRow } from "./overrides";
import {
  loadCompanyUnlinks,
  loadOverrideRegistry,
  mergeOverrideRows,
} from "./overrideRegistry";
import { chooseStableSlug } from "./slugLock";
import { candidacyRegions, pickPrimaryMir } from "./candidateRegions";
import { mirToOblast } from "../../src/data/parliament/nsFolders";
import { canonicalObshtina } from "../../src/lib/obshtinaPlace";
import { foldJudicialName } from "../judiciary/judicialBodies";
import { normPlaceName } from "../parsers_local/oblastNames";
import {
  type LocalMayorMention,
  pickLocalWinner,
  mayorRef,
  councillorRef,
  kmetstvoRef,
  districtRef,
  districtsAreShardedElsewhere,
  councilShardReplicatesSofia,
  localSeatKey,
} from "../parsers_local/localPersonRefs";

import { buildLocalTermIndex, localTermBounds } from "./localTerms";
import { seatsForMp, mandatesForMp } from "./mpSeats";
import { NS_TERM_START } from "../../src/data/parliament/nsFolders";
import {
  UnmappedGroupShortError,
  groupShortToCanonical,
  loadCanonicalIndex,
} from "./partyGroups";

// Re-exported for resolve_persons_sofia_council.test.ts, which imports it from here.
export { councilShardReplicatesSofia };

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

// ── MP party (mp-party-affiliation-v1 T2) ───────────────────────────────────
//
// One row per person, carrying the group they ENTERED their most recent covered
// parliament with. `latestSeatForMp` has already applied the §0f nsFolders
// guard, so a recycled mp id cannot hand this person another member's group.
//
// v1 is deliberately career-SCALAR — the per-NS rows are T3, which needs the
// `ref` widening. For a multi-parliament MP that means the column shows their
// latest group and `party_codes` under-reports the earlier ones; T3 fixes both.
//
// NULL is the honest answer for 1,559 of the 2,122 roles: NS 39-43 predate the
// roll-call corpus entirely, so there is no group to look up rather than a
// group we failed to resolve. An UNMAPPED short is the opposite case and
// THROWS — see partyGroups.ts for why silence there would hide a whole
// parliament among the legitimate blanks.
let canonicalIndexForMp: ReturnType<typeof loadCanonicalIndex> | undefined;
const mpPartyUnmapped: string[] = [];

const canonicalGroup = (
  short: string,
  mpId: number,
  ns: number,
): string | null => {
  canonicalIndexForMp ??= loadCanonicalIndex();
  try {
    return groupShortToCanonical(short, canonicalIndexForMp);
  } catch (e) {
    if (e instanceof UnmappedGroupShortError) {
      // Collected and re-thrown after the loop rather than on first sight, so
      // one run names every unmapped short instead of making the operator
      // rediscover them one re-run at a time.
      mpPartyUnmapped.push(`${short} (mp ${mpId}, NS ${ns})`);
      return null;
    }
    throw e;
  }
};

// ── NS term bounds (T3) ─────────────────────────────────────────────────────
//
// NOT derived from the votes. `min(vote_item.date)` for NS 44 is 2020-10-28,
// but the 44th convened in 2017 — the roll-call corpus starts mid-term — so
// dating a seat from its first sitting would put every NS-44 row three years
// late and make `top_party`'s `start_date DESC` order careers wrongly.
// `NS_TERM_START` is keyed off the ELECTION that seated each parliament, which
// is the only source that tells a short parliament from a partially ingested
// one (the 45th sat 17 days and we hold all of them).
//
// A term ends the day before the next begins. The newest parliament has no
// successor, so its `end_date` is NULL — still sitting, not unknown.
//
// THE `date_basis` THESE ROWS CARRY IS `'term'`, AND THE BOUNDS ARE ELECTION DATES. 081
// defines `'election'` as "the election that produced the mandate … the mandate legally
// starts at the constitutive session, days to weeks later", which is literally what these
// are — the 39th convened 18 days after its election. The label stays `'term'` because it
// is the PARLIAMENT's term that is being named, bounded by the elections that seated it and
// its successor, and because that is the only bound that tells a short parliament from a
// partially-ingested one (the 45th sat 17 days; the 44th sat four years and we hold five
// months). 081's definition of `'term'` was widened to say so. Relabelling these to
// `'election'` would render every MP mandate with the proxy-date phrasing the UI reserves
// for a filing, which is the opposite of the intent.
// Parliaments the site holds no ELECTION for, so `NS_TERM_START` — which is keyed off the
// election that seated each one — cannot reach them. `oldnsList` goes back exactly one
// further than our corpus does (39 appears on 124 profiles; the minimum folder across all
// 2,122 is exactly 39), so this is a one-row table and stays one row.
//
// NOT added to ELECTION_TO_NS: that map is keyed by the election folders the site actually
// serves, and inventing a `2001_06_17` key there would imply a `data/` tree that does not
// exist and put a dead option in the election selector.
//
// SAFE ONLY WHILE HISTORIC ENTRIES EXTEND THE BOTTOM of the range. A term's end is computed
// as the day before its successor's start, so an entry inserted into a GAP would silently
// re-end its predecessor. 39 is the new minimum, so nothing else moves.
const NS_TERM_START_HISTORIC: Record<string, string> = {
  // XXXIX НС. 2001-06-17 is the ELECTION; the chamber convened on 2001-07-05. The election
  // date is used deliberately and consistently with every other entry here — see the
  // `date_basis` note below for why, and do not "correct" it to the constitutive session
  // without moving all thirteen.
  "39": "2001-06-17",
};

const NS_TERM_BOUNDS: Map<number, { start: string; end: string | null }> =
  (() => {
    const starts = Object.entries({
      ...NS_TERM_START_HISTORIC,
      ...NS_TERM_START,
    })
      .map(([ns, d]) => ({ ns: Number(ns), start: d }))
      .filter((x) => Number.isFinite(x.ns))
      .sort((a, b) => a.ns - b.ns);
    const out = new Map<number, { start: string; end: string | null }>();
    starts.forEach((cur, i) => {
      const next = starts[i + 1];
      let end: string | null = null;
      if (next) {
        const d = new Date(`${next.start}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() - 1);
        end = d.toISOString().slice(0, 10);
      }
      out.set(cur.ns, { start: cur.start, end });
    });
    return out;
  })();

type MpRoleRow = {
  ref: string;
  party: string | null;
  startDate: string | null;
  endDate: string | null;
};

/**
 * The person_role rows for ONE mp mention — one per parliament they sat in, keyed
 * `'<mpId>:<ns>'` (T3), each dated with that parliament's term.
 *
 * TWO SOURCES, ASKED DIFFERENT QUESTIONS. `mandatesForMp` says WHICH parliaments (the
 * roster's own list unioned with the roll-call corpus's record of who was in the room,
 * matched by name — see mpSeats.ts for why that join is admissible there and nowhere near
 * an attribution). `seatsForMp` says which GROUP they entered each one with, and keeps its
 * stricter id guard, because a wrong match there hands somebody another member's party
 * while a wrong match here only dates an office.
 *
 * So a mandate with no roll-call seat is still emitted — dated, with a NULL party. That is
 * the whole point of this function: before it, the 1,559 MP roles outside the corpus
 * carried no dates at all, and the profile rendered "Народен представител" with no period
 * while the header knew perfectly well it had been two terms.
 *
 * ONE ROW PER MANDATE rather than one span across the career, because 70 of the 296 datable
 * MPs have a GAP in theirs — a single "2001 – 2013" would assert continuous service for
 * nearly a quarter of them. `foldOffices` already renders several stretches as several.
 *
 * An MP the roster lists no parliaments for keeps the SINGLE bare `'<mpId>'` row, undated:
 * 1,263 profiles carry no `nsFolders`, and parliament.bg publishes nothing else about them,
 * so there is no term to name. That mixed shape is deliberate and safe — every consumer
 * reads the id with `split_part(ref, ':', 1)`, which returns the whole string when there is
 * no colon, and the two matviews that fan out on it already use `DISTINCT ON`. Minting a
 * `'<mpId>:0'` would be worse: it would claim a parliament that does not exist.
 */
export const mpRoleRowsFor = (ref: string): MpRoleRow[] => {
  const bare = [{ ref, party: null, startDate: null, endDate: null }];
  const mpId = Number.parseInt(ref, 10);
  if (!Number.isFinite(mpId)) return bare;

  const mandates = mandatesForMp(mpId);
  if (!mandates.length) return bare;

  // The group per parliament, where the corpus has one. Keyed by NS so a mandate the
  // roll-call does not reach simply finds nothing rather than borrowing a neighbour's.
  const groupByNs = new Map(
    seatsForMp(mpId).map((s) => [s.ns, s.entryGroupShort]),
  );

  return mandates.map((ns) => {
    const bounds = NS_TERM_BOUNDS.get(ns);
    const short = groupByNs.get(ns);
    return {
      ref: `${mpId}:${ns}`,
      party: short ? canonicalGroup(short, mpId, ns) : null,
      startDate: bounds?.start ?? null,
      endDate: bounds?.end ?? null,
    };
  });
};

export type Raw = {
  id: string;
  source: string;
  ref: string;
  role: string;
  hardId: string | null; // cross-source gold key (parliament MP id) — Tier 0
  // The Сметна палата register's OWN per-person id (`cacbg:<GUID>`), recovered from the
  // declaration source_url. A second, independent gold key — see `registerIdByRef`.
  regId: string | null;
  display: string;
  given: string;
  patr: string | null;
  family: string;
  nameParts: 2 | 3;
  ambiguous: boolean;
  // The TYPED place (migration 115): which namespace, and the canonical id in it.
  // `placeKind` is NULL exactly when `placeCode` is (DB CHECK), so a source with no place
  // for a given row writes both as NULL rather than a half-filled state.
  //
  // NO DISPLAY STRING for a place that RESOLVES: 082_person_api.sql joins place_dim (117)
  // for mir/obshtina and judicial_body (116) for judicial, so the resolver records WHICH
  // PLACE, not what it is called.
  //
  // `placeRaw` is the exception, and is not a label: it is the declaration's OWN
  // institution text, kept only when no dictionary can resolve it (43 magistrate rows —
  // source typos, plus "Върховна прокуратура", which could be ВКП or ПРБ). That text
  // exists nowhere else, so dropping it would blank a badge rather than de-duplicate one.
  placeKind: "mir" | "obshtina" | "judicial" | "settlement" | null;
  placeCode: string | null;
  placeRaw: string | null;
  // Matching corroborants (kept SEPARATE from `place` display — a magistrate's court
  // is a display place but not a reliable cross-person corroborant).
  cParty: string | null;
  cPlace: string | null;
  cBirth: string | null;
  // `cParty` comes from a NATIONAL PARTY OFFICE (chair / deputy / statutory
  // representative), which qualifies it as strong-against-an-identical-full-name — see
  // samePartyOffice in cluster.ts.
  cPartyOffice: boolean;
  uics: string[]; // declared/linked company EIKs — the strong shared-company corroborant
  sourceRow: unknown | null; // provenance jsonb for the role (e.g. a sanctions designation)
  // WHEN this posting was taken up / left, where the source dates it. Set only by the
  // officials roster today, from the Сметна палата's встъпителна / при напускане filings —
  // FILING dates, hence `date_basis: 'filing'` downstream and never "took office on".
  // Undefined on every other source, which is how they stay undated.
  term?: { start: string | null; end: string | null };
};

// djb2 → 6 base36 chars. Deterministic disambiguator for magistrate-only slugs.
const hash6 = (s: string): string => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36).slice(0, 6).padStart(6, "0");
};
const kebab = (s: string): string =>
  s.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// `councilShardReplicatesSofia` moved to ../parsers_local/localPersonRefs (shared with the
// personSlug bake) and is re-exported below so its existing unit test keeps its import path.

// A TR role that is board membership of a ЮЛНЦ (association / foundation / читалище) is
// the `ngo` facet, not a company (`tr`) officership — the two carry different meaning on a
// profile (civic board seat vs business interest). These role codes only ever occur on
// NGO entity classes (verified), so the role name is a clean, entity-independent classifier.
const NGO_ROLES = new Set(["ngo_board", "ngo_representative"]);
const trOrNgo = (role: string): "tr" | "ngo" =>
  NGO_ROLES.has(role) ? "ngo" : "tr";

// (election, partyNum) -> canonicalId — a party corroborant that is STABLE across
// elections (partyNum is re-assigned every cycle). Lets a person's candidacies for the
// same party in the same oblast merge across elections (weak-both corroboration, §3
// Tier 1). Degrades to no-party when data/canonical_parties.json is absent.
function buildPartyMap(): Map<string, string> {
  const m = new Map<string, string>();
  const p = path.join(REPO_ROOT, "data/canonical_parties.json");
  if (!fs.existsSync(p)) return m;
  const cp = JSON.parse(fs.readFileSync(p, "utf8")) as {
    parties: {
      id: string;
      history: { election: string; partyNum: number }[];
    }[];
  };
  for (const party of cp.parties)
    for (const h of party.history) {
      const k = `${h.election}#${h.partyNum}`;
      const prior = m.get(k);
      // ⚠️ LOUD, not last-wins. This map is the whole non-name half of `sameCandidacyParty`'s
      // licence (cluster.ts), so a key mapping to two canonical ids would silently decide by
      // FILE ORDER which party two candidacies "share" — and the rule then merges two
      // published /person pages on it. A ballot number belongs to one party per election
      // (ИК чл. 254 ал. 2), so a collision is a data error in canonical_parties.json, not a
      // case to pick a winner for; the resolver runs deliberately and a throw is actionable.
      if (prior && prior !== party.id)
        throw new Error(
          `canonical_parties.json: ${k} maps to both ${prior} and ${party.id} — a ballot ` +
            `number belongs to one party per election, and this map is what lets two ` +
            `candidacies count as the same party.`,
        );
      m.set(k, party.id);
    }
  return m;
}

/**
 * The election a CANDIDACY belongs to, recovered from its ref.
 *
 * A candidate ref is `<election>:<slug>` by construction — minted at exactly ONE place, the
 * by-slug shard loop below — which is the only reason the split is sound. NULL for every
 * other source.
 *
 * ⚠️ ONE SPELLING, TWO CONSUMERS, and they must not drift: `corroborants.candidacyElection`
 * feeds `sameCandidacyParty` (an AUTOMATIC public merge) and `ovMentions.electionDate` feeds
 * `applyOverrides` (a HAND-ADJUDICATED one). If the two ever partitioned candidacies
 * differently, an operator's ref-scoped decision would land on a different election than the
 * resolver's own, quietly and on a surface that publishes people.
 */
const candidateElectionOf = (source: string, ref: string): string | null =>
  source === "candidate" ? ref.split(":")[0] : null;

// Fold a party NAME to a comparison key: uppercase, drop punctuation and quoting (the
// register writes `ПП„Продължаваме промяната"` where the ballot writes `ПП ПРОДЪЛЖАВАМЕ
// ПРОМЯНАТА`), then drop one leading legal-form token so `ПП "X"`, `Политическа партия
// "X"` and a bare `X` all land on `X`.
const partyKey = (s: string): string =>
  s
    .toUpperCase()
    .replace(/[^А-ЯЁA-Z0-9]+/g, " ")
    .trim()
    .replace(
      /^(ПОЛИТИЧЕСКА ПАРТИЯ|ПОЛИТИЧЕСКО ДВИЖЕНИЕ|ПОЛИТИЧЕСКА КОАЛИЦИЯ|КОАЛИЦИЯ|ПАРТИЯ|ПП|ПК|ПД) /,
      "",
    )
    .trim();

// Party NAME -> canonicalId, so the institution a party officer files under
// (`ПП "ИМА ТАКЪВ НАРОД"`) lands in the SAME namespace as a candidacy's party
// corroborant (`p_0`) — otherwise the two could never be compared. Built from every name
// the canonical file carries: the display name, and each cycle's ballot name + nickname.
// First key wins, so a name shared by two canonical parties resolves to one of them
// rather than flapping; a party the file does not know simply gets no key, and the
// officer mention then carries no party corroborant at all.
function buildPartyNameMap(): Map<string, string> {
  const m = new Map<string, string>();
  const p = path.join(REPO_ROOT, "data/canonical_parties.json");
  if (!fs.existsSync(p)) return m;
  const cp = JSON.parse(fs.readFileSync(p, "utf8")) as {
    parties: {
      id: string;
      displayName: string | null;
      history: { name: string | null; nickName: string | null }[];
    }[];
  };
  for (const party of cp.parties)
    for (const raw of [
      party.displayName,
      ...party.history.flatMap((h) => [h.name, h.nickName]),
    ]) {
      const k = raw ? partyKey(raw) : "";
      if (k && !m.has(k)) m.set(k, party.id);
    }
  return m;
}

// The typed place, as one unit — every source either fills kind+code or neither
// (migration 115 enforces kind-iff-code). `placeRaw` is independent of the pair: it is set
// only when a source named a place that no dictionary resolves.
type TypedPlace = Pick<Raw, "placeKind" | "placeCode" | "placeRaw">;

const NO_PLACE: TypedPlace = {
  placeKind: null,
  placeCode: null,
  placeRaw: null,
};

// Build the typed obshtina place for a source-native code. Canonicalises Sofia's
// city-wide synonym (`SOF` → `SFO_CITY`) so the officials roster and the local-election
// shards agree on ONE code for the Столична община — without which the /person offices
// tile lists a Sofia councillor's single seat twice.
//
// Module scope, not a closure inside collect(): T2 adds magistrate places ABOVE the
// point where the closure used to be declared, and a helper only some sources can see is
// a footgun rather than a convenience.
const obshtinaPlaceFor = (raw: string | null | undefined): TypedPlace => {
  const code = canonicalObshtina(raw);
  if (!code) return NO_PLACE;
  return { placeKind: "obshtina", placeCode: code, placeRaw: null };
};

// The кметство → settlement index (migration 117, db:load:place-dim:pg), keyed
// `<obshtina_code>\t<folded settlement name>` because a settlement name is unique only
// within its община.
//
// A value of `null` marks the key AMBIGUOUS — two settlements in one община share a name
// (7 pairs today: SFO17 "Елин Пелин" the town and the village, VID16 "Орешец",
// SHU19 "Каспичан", …). Ambiguous keys resolve to nothing, so the caller falls back to the
// община: a coarse place beats a coin-flip between two villages on a named person's page.
//
// Module scope, like judicialPlaceFor, so the decision is reachable from a unit test without
// a database.
export const buildSettlementIndex = (
  rows: readonly { obshtina_code: string; name_bg: string; code: string }[],
): Map<string, string | null> => {
  const idx = new Map<string, string | null>();
  const put = (key: string, code: string) =>
    idx.set(key, idx.has(key) && idx.get(key) !== code ? null : code);
  for (const s of rows) {
    put(`${s.obshtina_code}\t${normPlaceName(s.name_bg)}`, s.code);
    // Sofia's own settlements are filed under their РАЙОН (Владая → S2317, Бусманци →
    // S2414), while the local-election bundle for the city is the single `SOF` shard, which
    // never names a район. Without a second key all 132 Sofia кметства across the cycles
    // resolve to nothing — the largest single block of misses.
    //
    // Safe because it is a lookup, not a guess: the city's 58 settlement names are unique
    // across all 24 районни (measured), and `put` collapses any future collision to
    // ambiguous rather than picking one.
    if (s.obshtina_code.startsWith("S2"))
      put(`SFO_CITY\t${normPlaceName(s.name_bg)}`, s.code);
  }
  return idx;
};

/** CIK writes a кметство's name either bare ("Церово") or prefixed ("кметство Церово"), and
 *  the two spellings sit in different cycles of the SAME seat. Left alone, one cycle resolves
 *  to the settlement and the other falls back to the община — so `PersonProfileScreen`, which
 *  dedupes offices on (role, placeCode), prints two "Кмет на кметство" rows for one job. It
 *  did so for 69 people. */
const stripKmetstvoPrefix = (name: string): string =>
  name.replace(/^\s*кметство\s+/i, "");

/**
 * The кметство's own settlement, falling back to its община when the name does not resolve.
 *
 * A village mayor's seat is a SETTLEMENT: publishing "Тунджа" on the profile of the кмет на
 * кметство of с. Безмер names a place he does not govern and an office (кмет на община) that
 * belongs to somebody else. All 10,721 village-mayor roles read that way before this.
 *
 * The fallback is deliberate and is today's behaviour, so nothing regresses where the name
 * does not resolve. Coverage measured 2026-08-03: 10,538 of 10,721 village-mayor seats
 * (98.3%). The remaining misses are multiword names the catalogue spells differently
 * ("Гара Бов", "Хаджи Димитрово") and, until §T0 lands, the nine Бяла-Русе villages filed
 * under VAR05 — which correctly fail to resolve rather than landing in обл. Варна.
 */
export const settlementPlaceFor = (
  index: ReadonlyMap<string, string | null>,
  obshtinaCode: string | null | undefined,
  kmetstvoName: string | null | undefined,
): TypedPlace => {
  const obshtina = obshtinaPlaceFor(obshtinaCode);
  if (!kmetstvoName || obshtina.placeKind !== "obshtina") return obshtina;
  const code = index.get(
    `${obshtina.placeCode}\t${normPlaceName(stripKmetstvoPrefix(kmetstvoName))}`,
  );
  return code
    ? { placeKind: "settlement", placeCode: code, placeRaw: null }
    : obshtina;
};

// Build a typed judicial place by folding a free-text court name onto a judicial_body.
//
// Module scope for the same reason as its two siblings — and because this is the only one
// of the three with a real decision in it, so it needs to be reachable from a unit test
// without a database.
export const judicialPlaceFor = (
  byAlias: Map<string, { code: string }>,
  court: string | null,
): TypedPlace => {
  if (!court) return NO_PLACE;
  // The RAW string first, the fold second. The loader keys judicial_body_alias with the
  // vocabulary-ful fold and there is no vocabulary here, so the one construct that needs
  // it — a glued abbreviation, "РПКюстендил" — folds to a DIFFERENT key on this side and
  // misses a body that was resolved perfectly well at load time. judicial_body_source_name
  // holds the un-folded string, which needs no vocabulary to match.
  const body = byAlias.get(court) ?? byAlias.get(foldJudicialName(court));
  // An institution the dictionary cannot classify (~43 magistrates: source typos, and
  // "Върховна прокуратура", which could be ВКП or ПРБ) gets NO code — a guessed court on a
  // named person's profile is a misstatement. But it keeps the declaration's OWN text in
  // place_raw: that is the source speaking, not us inferring, and dropping it would blank a
  // badge rather than de-duplicate a label. kind/code stay NULL, which is what every
  // consumer keys on; 082 falls back to place_raw only because they are.
  if (!body) return { ...NO_PLACE, placeRaw: court.trim() || null };
  // Resolved — 082 joins judicial_body for the name. Those names are Bulgarian-only: there
  // is no official English register of Bulgarian courts to translate against, and inventing
  // one would be worse than showing an English reader the Bulgarian.
  return { placeKind: "judicial", placeCode: body.code, placeRaw: null };
};

// Build a typed МИР place from a site oblast/МИР code (`BLG`, `S23`, `PDV-00`).
const mirPlaceFor = (code: string | null | undefined): TypedPlace => {
  if (!code) return NO_PLACE;
  return { placeKind: "mir", placeCode: code, placeRaw: null };
};

// Build the parse-derived + defaulted fields shared by every source, so each source
// only spells out what differs (id/source/ref/role + any hardId/corroborants).
const fields = (
  p: NonNullable<ReturnType<typeof parseName>>,
  over: Partial<Raw>,
): Omit<Raw, "id" | "source" | "ref" | "role"> => ({
  hardId: null,
  regId: null,
  display: p.displayName,
  given: p.given,
  patr: p.patronymic,
  family: p.family,
  nameParts: p.nameParts,
  ambiguous: p.ambiguous,
  placeKind: null,
  placeCode: null,
  placeRaw: null,
  cParty: null,
  cPlace: null,
  cBirth: null,
  cPartyOffice: false,
  uics: [],
  sourceRow: null,
  ...over,
});

// The Сметна палата register (register.cacbg.bg) stamps every declaration filename with
// its OWN per-person GUID — `<GUID><per-filing sequence>.xml` — so every filing by one
// declarant, across years AND across tiers (exec / muni / mp), carries the same GUID. That
// makes it a second gold key alongside the parliament MP id, and a strictly better one than
// the name: the officials slug is `hash(canonicalDeclarantName(rawName)|institution)`
// (scripts/officials/shared.ts). Canonicalisation levels the cheap drift — the register
// merely re-casing a name between harvests ("Станислав Тодоров Трифонов" → "СТАНИСЛАВ
// ТОДОРОВ ТРИФОНОВ"), or re-spacing a hyphen, or dropping a "д-р" — which used to mint a
// SECOND slug for the same person. It does NOT level a typo ("Руфат" → "Руфад"), and it
// cannot: the two are indistinguishable from two same-named people. The GUID is immune to
// both, which is why it stays the gold key. Also immune to marriage renames
// that change the fold itself (MP 3861 "Галя Стоянова Желязкова" and MP 5334 "Галя Стоянова
// Василева" are one person — different blocks, so no name-based tier could ever see them).
//
// Keyed on declaration.subject_ref, which IS person_role.ref (the officials slug / the MP
// id) — the same join load_declarations_pg's phase 2 uses. A ref carrying MORE than one
// GUID is two register persons collapsed onto one slug (the case
// scripts/officials/_slug_collisions.json exists to split); it is SKIPPED rather than
// guessed at, so an unlisted collision can never union two people through this key.
//
// ONLY the `<GUID><filing-seq>.xml` filename shape carries a person id, which is why the
// pattern is imported from scripts/officials/slug_identity.ts rather than written here.
// In the 2019-2023 folders the register also emitted a BARE guid with no sequence suffix,
// and that one is per-DOCUMENT: read as an identity it makes one declarant look like one
// stranger per extra filing. The officials ingest learned this (66 document ids once sat in
// _slug_collisions.json, splitting real people into orphan profiles); this query had not.
// The HAVING guard means the cost was not a wrong merge but a MISSING key — measured
// 2026-08-11, 70 refs were skipped as "two register persons" and 68 of them were one person
// with a bare-guid filing, so 68 officials/MP refs silently lost the register's own identity
// assertion and fell back to the name tiers. Атанас Зафиров Зафиров was one: his exec slug's
// stray id is `255f6c79-…-77e8b1401ddb`, the very document guid slug_identity.ts cites.
//
// Narrowing the pattern can only ever REMOVE candidate guids, so it cannot invent a union:
// a ref goes 2-guids → 1 (key restored, asserted by the register), or 1 document guid → 0.
// A genuine two-person ref still has two person ids and is still skipped.
//
// That second case drops nothing ONLY while a document guid stays unique to one ref, and
// the alias UNION below is the one thing that could break that premise — it attaches ONE
// source_url to TWO subject_refs by design, so a bare-guid filing reached through an alias
// WOULD have unioned them. Measured 2026-08-11: 0 bare guids are shared by more than one
// ref, so nothing is lost today; `person_register_guid.data.test.ts` asserts it rather than
// leaving it as an assumption, because its violation would be silent in exactly the way the
// original bug was. If it ever fires, this needs a bare-guid fallback for that ref.
/**
 * Every (subject_ref, source_url) the gold key is derived from — `declaration` UNION the
 * dropped duplicates (migration 101).
 *
 * `declaration` holds at most ONE row per source_url, so a slug whose every filing was
 * written under another slug too — an official holding two posts — has no row here at all
 * and would get NO gold key, which is exactly how one man became two person rows with his
 * role on one and his wealth on the other. The alias table is the evidence the loader would
 * otherwise discard. The HAVING guard in `registerIdByRef` is unchanged and still decides
 * everything: a ref that ends up carrying two distinct GUIDs is still SKIPPED, so widening
 * the input can only add a union the register itself asserts, never invent one.
 *
 * Exported so `person_register_guid.data.test.ts` measures the SAME population the resolver
 * reads. The two agree on today's corpus, but nothing structural held them together: an
 * alias contributing a guid its own `declaration` row does not would leave that gate
 * asserting over a set the resolver never sees.
 */
export const REGISTER_GUID_SOURCE_SQL = `
  SELECT subject_ref, source_url FROM declaration
  UNION
  -- FOLD-AGREEMENT GATE. Accept an alias only when the register printed the SAME name on
  -- both listings (compared on translit_bg_latin, so re-casing / re-spacing / a dropped
  -- "д-р" still agree). A shared source_url is the register's own claim that the two
  -- listings are one filing, but this key overrides every namesake veto downstream, so a
  -- bad row must not be able to merge two differently-named people on the strength of a
  -- URL alone. An alias whose name disagrees is simply not used — the ref keeps whatever
  -- key its own filings give it.
  SELECT a.subject_ref, a.source_url
    FROM declaration_subject_alias a
    JOIN declaration d2 ON d2.source_url = a.source_url
   WHERE a.declarant_name IS NULL
      OR translit_bg_latin(a.declarant_name) = translit_bg_latin(d2.declarant_name)`;

async function registerIdByRef(): Promise<Map<string, string>> {
  const present = await allRows<{ reg: string | null }>(
    `SELECT to_regclass('public.declaration')::text AS reg`,
  );
  if (!present[0]?.reg) return new Map(); // cold bootstrap — declarations not loaded yet
  const rows = await allRows<{ subject_ref: string; guid: string }>(
    `SELECT subject_ref, min(guid) AS guid
       FROM (SELECT subject_ref,
                    upper(substring(source_url from $1)) AS guid
               FROM (${REGISTER_GUID_SOURCE_SQL}) u) d
      WHERE guid IS NOT NULL
      GROUP BY subject_ref
     HAVING count(DISTINCT guid) = 1`,
    [PERSON_GUID_SQL_PATTERN],
  );
  return new Map(rows.map((r) => [r.subject_ref, `cacbg:${r.guid}`]));
}

// subject_ref -> the canonical party this official is a NATIONAL OFFICER of, for the
// `party_leader` category only (chair / deputy chair / statutory representative — the
// register bundles the three). The institution on such a filing IS a party, so it maps
// into the canonical party namespace and becomes the party-office corroborant
// (samePartyOffice in cluster.ts). Officers of a party the canonical file does not carry,
// and officers whose filings name two different canonical parties (they moved), are left
// without one rather than guessed at.
async function partyOfficeByRef(
  byName: Map<string, string>,
): Promise<Map<string, string>> {
  const present = await allRows<{ reg: string | null }>(
    `SELECT to_regclass('public.declaration')::text AS reg`,
  );
  if (!present[0]?.reg) return new Map();
  const rows = await allRows<{ subject_ref: string; institution: string }>(
    `SELECT DISTINCT subject_ref, institution FROM declaration
      WHERE category = 'party_leader' AND institution IS NOT NULL`,
  );
  const seen = new Map<string, Set<string>>();
  let unmatched = 0;
  for (const r of rows) {
    const id = byName.get(partyKey(r.institution));
    if (!id) {
      unmatched++;
      continue;
    }
    const s =
      seen.get(r.subject_ref) ??
      seen.set(r.subject_ref, new Set()).get(r.subject_ref)!;
    s.add(id);
  }
  const out = new Map<string, string>();
  for (const [ref, ids] of seen) if (ids.size === 1) out.set(ref, [...ids][0]);
  if (unmatched)
    console.log(
      `  ${unmatched} party-officer filing(s) name a party absent from canonical_parties.json — no party corroborant`,
    );
  return out;
}

async function collect(): Promise<Raw[]> {
  const out: Raw[] = [];
  let skipped = 0;
  const regId = await registerIdByRef();
  const partyOffice = await partyOfficeByRef(buildPartyNameMap());
  const add = (
    name: string,
    r: Omit<Raw, keyof ReturnType<typeof fields>>,
    over: Partial<Raw> = {},
  ) => {
    const p = parseName(name);
    if (!p) {
      skipped++;
      return;
    }
    out.push({ ...r, ...fields(p, over) });
  };

  // Person → linked-company (EIK) maps, for the TR-officer bridge (Bridge A). These are
  // the authoritative person↔company links already in PG: magistrate holdings
  // (ИВСС чл.175а) + the curated company_politicians (MP/official). A TR officer on one
  // of these EIKs whose name matches the linked person is that person's own TR footprint,
  // bridged via the STRONG shared-uic corroborant. eikExpected caps the bridge to the
  // linked person's (given, family) so co-owners of the same company are NOT swept in.
  const push = (m: Map<string, string[]>, k: string, v: string): void => {
    (m.get(k) ?? m.set(k, []).get(k)!).push(v);
  };
  const magEik = new Map<string, string[]>(); // magistrate name -> eik[]
  const refEik = new Map<string, string[]>(); // 'mp:{id}' | 'off:{slug}' -> eik[]
  const eikExpected = new Map<string, Set<string>>(); // eik -> {givenLc\tfamilyLc}
  const expect = (eik: string, name: string): void => {
    const p = parseName(name);
    if (!p) return;
    const k = `${p.given.toLowerCase()}\t${p.family.toLowerCase()}`;
    (eikExpected.get(eik) ?? eikExpected.set(eik, new Set()).get(eik)!).add(k);
  };
  for (const r of await allRows<{ magistrate_name: string; eik: string }>(
    `SELECT magistrate_name, eik FROM magistrate_company
      WHERE eik IS NOT NULL AND NOT eik_ambiguous`,
  )) {
    push(magEik, r.magistrate_name, r.eik);
    expect(r.eik, r.magistrate_name);
  }
  for (const r of await allRows<{
    eik: string;
    politician: string;
    ref: string;
  }>(`SELECT eik, politician, ref FROM company_politicians`)) {
    const mp = /\/candidate\/mp-(\d+)/.exec(r.ref);
    const off = /\/officials\/(.+)$/.exec(r.ref);
    if (mp) push(refEik, `mp:${mp[1]}`, r.eik);
    else if (off) push(refEik, `off:${off[1]}`, r.eik);
    else continue;
    expect(r.eik, r.politician);
  }

  // The canonical judicial institution behind each raw court string (migration 116,
  // db:load:judicial-bodies:pg). Keyed on the SAME fold the loader wrote, so a spelling
  // it could not classify simply misses and the magistrate keeps a NULL place — never a
  // guessed court on a named person's public profile.
  //
  // The schema is APPLIED (in SCHEMA_FILES) rather than the query being wrapped in a
  // catch-all: on a cold bootstrap the tables then exist and are simply empty, which is
  // the same outcome, while a genuinely broken query or a dropped connection still
  // fails loudly instead of silently NULLing all ~2,700 magistrate places.
  const judicialByAlias = new Map<
    string,
    { code: string; name: string; kind: string }
  >();
  for (const b of await allRows<{
    alias_norm: string;
    body_code: string;
    name: string;
    kind: string;
  }>(
    `SELECT a.alias_norm, a.body_code, b.name, b.kind
       FROM judicial_body_alias a JOIN judicial_body b USING (body_code)
     UNION ALL
     SELECT s.source_name, s.body_code, b.name, b.kind
       FROM judicial_body_source_name s JOIN judicial_body b USING (body_code)`,
  ))
    judicialByAlias.set(b.alias_norm, {
      code: b.body_code,
      name: b.name,
      kind: b.kind,
    });

  const judicialPlace = (court: string | null): TypedPlace =>
    judicialPlaceFor(judicialByAlias, court);

  // The кметство → settlement dictionary (migration 117, db:load:place-dim:pg). A village
  // mayor's seat is a SETTLEMENT, not the община it sits in: publishing "Тунджа" on the
  // profile of the кмет на кметство of с. Безмер names a place he does not govern and a job
  // (кмет на община) that belongs to somebody else. All 10,721 village-mayor roles read that
  // way before this.
  //
  // Keyed (obshtina_code, folded name) because a settlement name is unique only within its
  // община. Loaded ONCE for the whole walk — 5,366 rows.
  //
  // Ambiguity is DROPPED, not guessed: 7 (obshtina, name) pairs are genuinely two settlements
  // (SFO17 "Елин Пелин" the town and the village, VID16 "Орешец", SHU19 "Каспичан"…). Those
  // fall back to the obshtina place, which is today's behaviour — a coarse place beats a
  // coin-flip between two villages on a named person's page.
  const settlementByObshtinaName = buildSettlementIndex(
    await allRows<{ obshtina_code: string; name_bg: string; code: string }>(
      `SELECT obshtina_code, name_bg, code FROM place_dim
        WHERE kind = 'settlement' AND obshtina_code IS NOT NULL`,
    ),
  );

  const settlementPlace = (
    obshtinaCode: string | null | undefined,
    kmetstvoName: string | null | undefined,
  ): TypedPlace =>
    settlementPlaceFor(settlementByObshtinaName, obshtinaCode, kmetstvoName);

  const mags = await allRows<{ name: string; court: string | null }>(
    `SELECT name, court FROM magistrate`,
  );
  for (const m of mags)
    add(
      m.name,
      {
        id: `magistrate:${m.name}`,
        source: "magistrate",
        ref: m.name,
        role: "magistrate",
      },
      {
        ...judicialPlace(m.court),
        uics: magEik.get(m.name) ?? [],
      },
    );

  // No label maps here any more: the resolver records WHICH place, and 082_person_api.sql
  // joins place_dim (117) / judicial_body (116) for the name. scripts/person/places.ts
  // still owns those label maps — it is what BUILDS place_dim.

  // WHEN each posting was taken up and left, from the Сметна палата's own встъпителна /
  // при напускане filings (T2 of person-enrichment-v1). These are FILING dates: ЗПКОНПИ
  // allows a month, so each is an upper bound on the real event by up to ~30 days — which
  // is why they publish under date_basis 'filing' and never as a start of office.
  //
  // Keyed on subject_ref, which IS the officials slug, i.e. person_role.ref. The slug folds
  // in the institution, so one slug is one POSTING and min(Entry)/max(Vacate) bound that
  // posting rather than a whole career.
  //
  // Reads the declaration table, which db:refresh fills at step 38 — one step before this
  // resolver. GUARDED with to_regclass, like the other two reads of it in this file: 089 is
  // NOT in the resolver's SCHEMA_FILES, so on a cold bootstrap (or a first standalone cloud
  // resolve) the table does not exist and an unguarded read would 42P01 the entire person
  // layer over a missing date.
  const officialTerms = new Map<
    string,
    { start: string | null; end: string | null }
  >();
  const declPresent = await allRows<{ reg: string | null }>(
    `SELECT to_regclass('public.declaration')::text AS reg`,
  );
  const termRows = declPresent[0]?.reg
    ? await allRows<{
        subject_ref: string;
        entered: string | null;
        last_entered: string | null;
        vacated: string | null;
      }>(
        `SELECT subject_ref,
                to_char(min(filed_at) FILTER (WHERE declaration_type = 'Entry'),  'YYYY-MM-DD') entered,
                to_char(max(filed_at) FILTER (WHERE declaration_type = 'Entry'),  'YYYY-MM-DD') last_entered,
                to_char(max(filed_at) FILTER (WHERE declaration_type = 'Vacate'), 'YYYY-MM-DD') vacated
           FROM declaration
          WHERE tier IN ('exec', 'muni')
            AND declaration_type IN ('Entry', 'Vacate')
            AND filed_at IS NOT NULL
            -- The register carries at least one filed_at of 3023-02-13 — a 2→3 typo of a
            -- same-day 2023 filing. Clamped rather than cleaned upstream, because a typo'd
            -- year is a source fact and dropping the filing would lose a real posting;
            -- unclamped it sorts to the top of every "most recent" ordering on the site.
            AND filed_at BETWEEN DATE '2000-01-01' AND now()::date
          GROUP BY subject_ref`,
      )
    : [];
  for (const d of termRows)
    officialTerms.set(d.subject_ref, {
      start: d.entered,
      // One slug can be entered and vacated MORE THAN ONCE — the same person returning to
      // the same institution — so a Vacate is an end only if no Entry followed it.
      //
      // Compared against the LAST Entry, not the first. Against the first, a Vacate sitting
      // BETWEEN two Entry filings passes and publishes a CLOSED period for somebody
      // currently in post: measured, 19 roles, one of them reading "2019-03-07 – 2022-04-18"
      // for a man whose own latest filing is an Entry in 2024. This predicate strictly
      // subsumes the first-Entry one (it still catches the fully-inverted case) and leaves
      // the posting open — understating what we know rather than stating a period the
      // register itself contradicts.
      end:
        d.vacated && d.last_entered && d.vacated <= d.last_entered
          ? null
          : d.vacated,
    });

  const offs = await allRows<{
    name: string;
    slug: string;
    role: string | null;
    tier: string | null;
    obshtina: string | null;
  }>(`SELECT name, slug, role, tier, obshtina FROM official_roster`);
  // A few executive categories have their own person_source — see
  // src/lib/officialSources.ts for which, and for why the others deliberately
  // stay on the generic one.
  for (const o of offs)
    add(
      o.name,
      {
        id: `official:${o.slug}`,
        source: personSourceForOfficial(o.tier, o.role),
        ref: o.slug,
        role: o.role ?? "official",
      },
      {
        // The obshtina code for a municipal official (NULL elsewhere). Leaving it NULL
        // is what stopped the municipal roster from being servable out of Postgres —
        // the code exists nowhere else in the DB. Set here rather than derived
        // downstream: only the roster knows it.
        ...obshtinaPlaceFor(o.obshtina),
        uics: refEik.get(`off:${o.slug}`) ?? [],
        regId: regId.get(o.slug) ?? null,
        cParty: partyOffice.get(o.slug) ?? null,
        cPartyOffice: partyOffice.has(o.slug),
        term: officialTerms.get(o.slug),
      },
    );

  // MPs (data/parliament/index.json) — the mp id is the cross-source GOLD KEY (Tier 0),
  // and birthDate is a strong name-independent corroborant. Degrades gracefully if the
  // file is absent (fresh clone without the parliament data).
  // mp id → parliament.bg's 2-digit seated-МИР number. Rule 1 of §3a needs it on the
  // CANDIDATE loop below as well as on the mp roles, because a candidacy that seated
  // someone should show the МИР they were seated from rather than the one they happened
  // to poll best in.
  const seatedMirByMpId = new Map<number, string>();
  const mpPath = path.join(REPO_ROOT, "data/parliament/index.json");
  if (fs.existsSync(mpPath)) {
    const idx = JSON.parse(fs.readFileSync(mpPath, "utf8")) as {
      mps: {
        id: number;
        name: string;
        // currentRegion is a bare region NAME on most rows but a {code,name} object on
        // some — normalize to the name string so it never renders as raw JSON.
        currentRegion: string | { code?: string; name?: string } | null;
        // The МИР the MP was SEATED from — present for ALL 2,122 MPs where
        // currentRegion covers only the 240 sitting ones (T3a). This is Rule 1 of
        // §3a, and it is read from index.json rather than mp_profile because
        // db:refresh loads that table TWO STEPS AFTER this resolver runs.
        seatedRegion?: { code?: string; name?: string } | null;
        currentPartyGroupShort: string | null;
        birthDate: string | null;
      }[];
    };
    for (const mp of idx.mps) {
      if (mp.seatedRegion?.code)
        seatedMirByMpId.set(mp.id, mp.seatedRegion.code);
      const region =
        typeof mp.currentRegion === "object" && mp.currentRegion !== null
          ? (mp.currentRegion.name ?? null)
          : (mp.currentRegion ?? null);
      add(
        mp.name,
        { id: `mp:${mp.id}`, source: "mp", ref: String(mp.id), role: "mp" },
        {
          hardId: `mp:${mp.id}`,
          regId: regId.get(String(mp.id)) ?? null,
          // Rule 1 (§3a): the seated МИР, mapped from parliament.bg's own 2-digit
          // number onto the site's МИР code. Takes `mp` fill from 11.3% to 100%.
          ...mirPlaceFor(mirToOblast(mp.seatedRegion?.code)),
          cParty: mp.currentPartyGroupShort,
          cPlace: region,
          cBirth: mp.birthDate,
          uics: refEik.get(`mp:${mp.id}`) ?? [],
        },
      );
    }
  }

  // Sanctions (data/person/sanctions.json) — OFFICIAL OFAC/EU designations of Bulgarian
  // individuals (public record, §5 T1 `sanctions` facet). To never implicate the WRONG
  // same-named person, an entry attaches ONLY via a stable disambiguator (mpId → Tier-0
  // gold key); a name-ambiguous designee (`resolved:false`, no mpId) is documented in the
  // file but NOT emitted, so no ambiguous public accusation is minted.
  const sanctionsPath = path.join(REPO_ROOT, "data/person/sanctions.json");
  if (fs.existsSync(sanctionsPath)) {
    const sx = JSON.parse(fs.readFileSync(sanctionsPath, "utf8")) as {
      designees: {
        name: string;
        mpId?: number;
        resolved?: boolean;
        program: string;
        authority: string;
        date: string;
        url: string;
      }[];
    };
    let heldSanctions = 0;
    for (const d of sx.designees) {
      // Strictest gate on the most defamation-sensitive source: attach ONLY via the mpId
      // gold key, and never if the entry is explicitly held (resolved:false).
      if (d.mpId == null || d.resolved === false) {
        heldSanctions++;
        continue;
      }
      add(
        d.name,
        {
          id: `sanctions:mp:${d.mpId}`,
          source: "sanctions",
          ref: `mp:${d.mpId}`,
          role: "sanctioned",
        },
        {
          hardId: `mp:${d.mpId}`,
          sourceRow: {
            program: d.program,
            authority: d.authority,
            date: d.date,
            url: d.url,
          },
        },
      );
    }
    if (heldSanctions)
      console.log(
        `  held ${heldSanctions} name-ambiguous sanction(s) for manual disambiguation`,
      );
  }

  // ДС / COMDOS — OFFICIAL findings of the Комисия по досиетата (comdos.bg), the
  // §5 T1 `ds` facet. Government verdicts, not our claim — but wrongly naming someone a
  // State Security collaborator is a severe accusation, so the gate is the strictest in
  // this resolver: an announcement attaches
  // ONLY to a parliament MP (the Tier-0 gold key) whose folded name AND EXACT birth date
  // both match the Commission's own document, and only when that (name, birth date) pair
  // names exactly ONE MP. Everyone else in the corpus stays a lead, never a role.
  //
  // The announcements come from `ds_announcement` (migration 203, db:load:ds:pg, which
  // db:refresh runs just before this step). MPs come from index.json rather than
  // mp_profile, for the reason given at the MP block above: that table loads after us.
  // A database without 203 attaches NOTHING and says so — failing closed is the only
  // safe direction for this facet.
  //
  // data/person/ds.json is now only the MANUAL HOLD list: names never attached however
  // the join resolves, until a human clears them.
  // A missing or malformed hold file must not read as „hold nobody": that would
  // release every held person at once. Fail closed — the resolve stops.
  const dsHoldPath = path.join(REPO_ROOT, "data/person/ds.json");
  const dsHold = fs.existsSync(dsHoldPath)
    ? (JSON.parse(fs.readFileSync(dsHoldPath, "utf8")) as {
        held?: { name: string }[];
      })
    : null;
  if (!Array.isArray(dsHold?.held))
    throw new Error(
      `${dsHoldPath} is missing or has no "held" array — refusing to resolve the ДС facet without its hold list`,
    );
  const dsHeld = dsHold.held.map((h) => h.name);
  const [dsTable] = await allRows<{ present: boolean }>(
    `SELECT to_regclass('ds_announcement') IS NOT NULL AS present`,
  );
  if (!dsTable.present)
    console.warn(
      "  ⚠️ ds_announcement absent — no ДС affiliation attached. Run db:load:ds:pg first.",
    );
  else if (fs.existsSync(mpPath)) {
    const mps = (
      JSON.parse(fs.readFileSync(mpPath, "utf8")) as { mps: RosterMp[] }
    ).mps;
    const dsRows = await allRows<DsMpMatch>(
      DS_MP_JOIN_SQL,
      dsMpParams(mps, dsHeld),
    );
    for (const d of dsRows)
      add(
        d.name,
        {
          id: `ds:mp:${d.mp_id}`,
          source: "ds",
          ref: `mp:${d.mp_id}`,
          role: "ds_affiliation",
        },
        {
          hardId: `mp:${d.mp_id}`,
          sourceRow: {
            decisionNo: d.number,
            decisionDate: d.decision_date,
            // the office the decision announced them in; the title only when the
            // decision printed none
            bodyContext: d.office || d.title,
            category: dsCategoryLabel(d.quality_raw),
            pseudonyms: (d.pseudonyms ?? "")
              .split(/[,;]/)
              .map((x) => x.trim())
              .filter(Boolean),
            url: decisionViewUrl(d.decision_id),
          },
        },
      );
    console.log(
      `  ДС: ${dsRows.length} MP(s) attached via exact name + birth date` +
        (dsHeld.length
          ? `; ${dsHeld.length} name(s) on the manual hold list`
          : ""),
    );
  }

  // Regulators (data/person/regulators.json) — curated ROSTERS of the independent /
  // regulatory bodies (Конституционен съд, Сметна палата, КФН, БНБ УС, СЕМ, КЗК,
  // Омбудсман…), the §5 T1 `regulator` "кой решава" facet. Same accuracy discipline as
  // sanctions: an entry attaches ONLY via a stable disambiguator — a parliament `mpId`
  // (Tier-0 gold merge) OR a name the register author has confirmed globally-unique — so
  // a seat is never pinned to the WRONG same-named person. An entry with `resolved:false`
  // (name-ambiguous, no mpId) is documented in the file but NOT emitted. The seat name is
  // the `role`, the body the display `place`, and {body, seat, termStart, url} the
  // provenance jsonb. Most regulators are NOT MPs, so most attach by unique name (the
  // resolver's Tier-2, namesake-gated) or mint their own regulator-only person — either
  // way clustering (cluster.ts) can never false-merge them onto a common namesake.
  const regulatorsPath = path.join(REPO_ROOT, "data/person/regulators.json");
  if (fs.existsSync(regulatorsPath)) {
    const rg = JSON.parse(fs.readFileSync(regulatorsPath, "utf8")) as {
      members: {
        name: string;
        mpId?: number;
        body: string;
        seat: string;
        termStart?: string;
        url: string;
        resolved?: boolean;
      }[];
    };
    let heldReg = 0;
    for (const m of rg.members) {
      // Emit only stable-disambiguator entries: an mpId (gold key) OR resolved:true (a
      // name the author verified unique). Everything else is held for review.
      if (m.mpId == null && m.resolved !== true) {
        heldReg++;
        continue;
      }
      add(
        m.name,
        {
          id:
            m.mpId != null
              ? `regulator:mp:${m.mpId}:${m.seat}`
              : `regulator:${m.seat}:${m.name}`,
          source: "regulator",
          ref:
            m.mpId != null ? `mp:${m.mpId}:${m.seat}` : `${m.seat}:${m.name}`,
          role: m.seat,
        },
        {
          hardId: m.mpId != null ? `mp:${m.mpId}` : null,
          sourceRow: {
            body: m.body,
            seat: m.seat,
            termStart: m.termStart ?? null,
            url: m.url,
          },
        },
      );
    }
    if (heldReg)
      console.log(
        `  held ${heldReg} name-ambiguous regulator seat(s) for manual disambiguation`,
      );
  }

  const partyMap = buildPartyMap();

  // Candidates (data/{election}/candidates/by-slug/*.json). Each file is one candidacy in
  // one election, already resolved to an MP id when the candidate was seated (`mpId`) —
  // the Tier-0 GOLD link into the MP person. Non-MP candidacies (c-*) carry party+oblast,
  // the cross-election corroborant. ~67k files across ~10 elections; skipped on a fresh
  // clone without the candidate shards.
  for (const dir of globSync(
    path.join(REPO_ROOT, "data/2*/candidates/by-slug"),
  )) {
    const election = path.basename(path.dirname(path.dirname(dir)));
    // `data/{election}/candidates` — the per-name folders holding regions.json.
    const candidatesRoot = path.dirname(dir);
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(".json")) continue;
      const c = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as {
        slug: string;
        name: string;
        partyNum: number | null;
        oblasts: string[];
        mpId: number | null;
      };
      const canon =
        c.partyNum != null
          ? (partyMap.get(`${election}#${c.partyNum}`) ?? null)
          : null;
      const oblast = c.oblasts[0] ?? null;
      // The PRIMARY МИР for this candidacy (§3a). `oblasts[0]` is not it: the array is
      // built from preference-vote rows and its order is arbitrary, so on the 15.9% of
      // candidacies that span more than one МИР it picks the seated one just 47% of the
      // time. Rule 1 — the МИР the person was actually seated from — wins when this
      // candidacy put them in parliament; otherwise Rule 2, the МИР where they drew the
      // most preference votes.
      const regions = candidacyRegions(
        candidatesRoot,
        c.name,
        c.partyNum,
      ).regions;
      // Both rules of §3a, in order — see pickPrimaryMir for why Rule 1 may only
      // disambiguate among the МИР this candidacy actually contested.
      const primaryMir = pickPrimaryMir(
        regions,
        c.mpId != null ? mirToOblast(seatedMirByMpId.get(c.mpId)) : null,
        oblast,
      );
      add(
        c.name,
        {
          id: `candidate:${election}:${c.slug}`,
          source: "candidate",
          ref: `${election}:${c.slug}`,
          role: "candidate",
        },
        {
          hardId: c.mpId != null ? `mp:${c.mpId}` : null,
          ...mirPlaceFor(primaryMir),
          cParty: canon,
          cPlace: oblast,
        },
      );
    }
  }

  // Donors (data/{election}/parties/financing/{partyNum}/filing.json → data.fromDonors[]).
  // ЕРИК campaign-finance donors are 2-part names (§2a) with no place, so they never
  // auto-merge (Tier-2 needs a 3-part name; weak-both needs a place) — same-name donors
  // surface only as review candidates, exactly as the plan expects. public_default=false
  // (person_source), so a donor-only person is NOT public. One role per (donor, party,
  // election): a donor giving multiple times folds to one row.
  for (const fin of globSync(
    path.join(REPO_ROOT, "data/2*/parties/financing"),
  )) {
    const election = path.basename(path.dirname(path.dirname(fin)));
    for (const partyNum of fs.readdirSync(fin)) {
      const filing = path.join(fin, partyNum, "filing.json");
      if (!fs.existsSync(filing)) continue;
      const f = JSON.parse(fs.readFileSync(filing, "utf8")) as {
        data?: { fromDonors?: { name: string }[] };
      };
      const canon = partyMap.get(`${election}#${partyNum}`) ?? null;
      const seenDonor = new Set<string>();
      for (const d of f.data?.fromDonors ?? []) {
        const p = parseName(d.name);
        if (!p) {
          skipped++;
          continue;
        }
        if (seenDonor.has(p.displayName)) continue; // one role per distinct donor
        seenDonor.add(p.displayName);
        out.push({
          id: `donor:${election}:${partyNum}:${p.displayName}`,
          source: "donor",
          ref: `${election}:${partyNum}:${p.displayName}`,
          role: "donor",
          ...fields(p, { cParty: canon }),
        });
      }
    }
  }

  // Winner resolution + the `ref` keys shared with the personSlug bake live in
  // ../parsers_local/localPersonRefs so the two walks cannot drift. See LocalMayorMention,
  // pickLocalWinner, mayorRef/councillorRef/kmetstvoRef/districtRef above the imports.
  // Local mayors & councillors (data/<cycle>/municipalities/<code>.json → the ELECTED
  // office holders: `mayor.elected`, each council party's `candidates[isElected]`, each
  // `kmetstva[]`'s elected village mayor (кмет на кметство) and each `districts[]`'s elected
  // район mayor). The canonical party (`primaryCanonicalId`) + obshtina are corroborants — so
  // a councillor re-elected across cycles merges, and a councillor who later became an MP
  // links by name. Only ELECTED winners are materialized (losing candidates get no page).
  // Regular (mi) and partial (chmi) cycles share this structure. `source='local'` is
  // public_default=true (081_person_identity.sql), so these people are servable /person pages.
  for (const file of globSync(
    path.join(REPO_ROOT, "data/*mi*/municipalities/*.json"),
  )) {
    const d = JSON.parse(fs.readFileSync(file, "utf8")) as {
      cycle: string;
      obshtinaCode: string;
      obshtinaName: string | null;
      mayor?: {
        elected?: {
          candidateName?: string;
          primaryCanonicalId?: string | null;
        };
      };
      council?: {
        localPartyNum: number;
        primaryCanonicalId: string | null;
        candidates?: { listPos: number; name: string; isElected?: boolean }[];
      }[];
      // Village-mayor (кмет на кметство) and район-mayor contests. `elected` is the
      // resolved winner (CIK marks both runoff finalists elected in round 1, so prefer it);
      // fall back to the round-1 outright winner. `ekatte`/`districtCode` can be empty.
      kmetstva?: {
        kmetstvoName?: string;
        ekatte?: string;
        candidates?: LocalMayorMention[];
        round2?: LocalMayorMention[];
      }[];
      districts?: {
        districtName?: string;
        districtCode?: string;
        candidates?: LocalMayorMention[];
        round2?: LocalMayorMention[];
      }[];
    };
    const place = d.obshtinaName ?? d.obshtinaCode;
    // The council on a Sofia район shard is a replica of the city-wide СОС —
    // skip it (see councilShardReplicatesSofia). The район's own кмет stands.
    const councilIsReplica = councilShardReplicatesSofia(d.obshtinaCode);
    const mayor = d.mayor?.elected;
    if (mayor?.candidateName) {
      const ref = mayorRef(d.cycle, d.obshtinaCode);
      add(
        mayor.candidateName,
        { id: `local:${ref}`, source: "local", ref, role: "mayor" },
        {
          ...obshtinaPlaceFor(d.obshtinaCode),
          cParty: mayor.primaryCanonicalId ?? null,
          cPlace: place,
        },
      );
    }
    for (const party of councilIsReplica || !Array.isArray(d.council)
      ? []
      : d.council)
      for (const c of party.candidates ?? [])
        if (c.isElected && c.name) {
          const ref = councillorRef(
            d.cycle,
            d.obshtinaCode,
            party.localPartyNum,
            c.listPos,
          );
          add(
            c.name,
            { id: `local:${ref}`, source: "local", ref, role: "councillor" },
            {
              ...obshtinaPlaceFor(d.obshtinaCode),
              cParty: party.primaryCanonicalId ?? null,
              cPlace: place,
            },
          );
        }
    // Elected village mayors (кмет на кметство). `ekatte` is empty on every bundle row today
    // and `kmetstvoName` is NOT unique within a município (older cycles repeat it), so key the
    // mention/lock on the array index — unique within a frozen bundle and recomputed
    // identically by the Phase 2 personSlug decorate walk (same file, same order). Prefer
    // `ekatte` once a future ingest backfills it.
    (d.kmetstva ?? []).forEach((k, i) => {
      const el = pickLocalWinner(k.candidates, k.round2);
      if (!el?.candidateName) return;
      const ref = kmetstvoRef(d.cycle, d.obshtinaCode, k.ekatte, i);
      add(
        el.candidateName,
        { id: `local:${ref}`, source: "local", ref, role: "village_mayor" },
        {
          // The SETTLEMENT, not the община — see settlementPlaceFor. The `ref` deliberately
          // keeps its array index even when the ekatte is now known: changing it would churn
          // all 10,721 mentions and their slug locks for no gain, and the index-vs-name key
          // is what local_person_roles.data.test.ts pins.
          ...settlementPlace(d.obshtinaCode, k.kmetstvoName),
          cParty: el.primaryCanonicalId ?? null,
          cPlace: place,
        },
      );
    });
    // Directly-elected район mayors. SKIP the Sofia parent bundle (`SOF`): its 24 районни are
    // already materialized as role 'mayor' from the per-район `S2***` shards' `mayor.elected`,
    // so re-reading them here would double-count. Plovdiv/Varna районни have no per-район
    // shards, so they legitimately come from this bundle's districts[].
    if (!districtsAreShardedElsewhere(d.obshtinaCode))
      (d.districts ?? []).forEach((dist, i) => {
        const el = pickLocalWinner(dist.candidates, dist.round2);
        if (!el?.candidateName) return;
        const ref = districtRef(d.cycle, d.obshtinaCode, dist.districtCode, i);
        add(
          el.candidateName,
          { id: `local:${ref}`, source: "local", ref, role: "rayon_mayor" },
          {
            ...obshtinaPlaceFor(d.obshtinaCode),
            cParty: el.primaryCanonicalId ?? null,
            cPlace: place,
          },
        );
      });
  }

  // TR-officer BRIDGE (Bridge A, plan §3 "share a company"). For every EIK a person is
  // linked to, pull the TR officer/owner rows on that company and keep only those whose
  // name matches the linked person's (given, family) — that is the person's own
  // authoritative TR footprint. These mentions carry the EIK as a strong `uics`
  // corroborant, so they merge into the linked person (Tier 1 strong), patronymic-guarded.
  // We do NOT materialize a person per TR officer: a TR mention that fails to bridge
  // (patronymic conflict, or an unrelated same-EIK co-owner) forms a tr-only group that is
  // dropped in main(). ~1.5k rows on ~360 linked EIKs — bounded, not the 748k-officer set.
  const linkedEiks = [...eikExpected.keys()];
  if (linkedEiks.length) {
    const trRows = await allRows<{ uic: string; name: string; role: string }>(
      `SELECT uic, name, role FROM tr_person_roles WHERE uic = ANY($1::text[])`,
      [linkedEiks],
    );
    const seenTr = new Set<string>();
    for (const t of trRows) {
      const p = parseName(t.name);
      if (!p) continue;
      const key = `${p.given.toLowerCase()}\t${p.family.toLowerCase()}`;
      if (!eikExpected.get(t.uic)?.has(key)) continue; // only the linked person's name
      const dedup = `${t.uic}\t${key}\t${t.role}`;
      if (seenTr.has(dedup)) continue;
      seenTr.add(dedup);
      const src = trOrNgo(t.role); // NGO board seat → `ngo` facet, else company `tr`
      out.push({
        id: `${src}:${t.uic}:${p.displayName}:${t.role}`,
        source: src,
        ref: t.uic, // the company / ЮЛНЦ EIK
        role: t.role,
        ...fields(p, { uics: [t.uic] }),
      });
    }
  }

  if (skipped) console.log(`  skipped ${skipped} un-parseable name(s)`);
  return out;
}

// Fold the raw name parts and full names with the ONE normalizer (SQL), and look up the
// per-fold scores Tier 2 reads — one round trip each, keyed by the distinct strings.
//
// THREE numbers, and the difference between them is the whole point:
//   • `namesake`      — companies an officer of this name appears on (Tier 2a's proxy);
//   • `registerPeople` — DIFFERENT PEOPLE the Сметна палата knows by this name;
//   • `mpPeople`       — different MPs of this name in the parliament roster.
// The last two are counts of real per-person ids, which is what Tier 2b needs and what
// `namesake` was standing in for badly. See `Mention.registerPeople` in ./cluster.ts.
async function foldAndScore(raw: Raw[]): Promise<{
  fold: Map<string, string>;
  namesake: Map<string, number>;
  registerPeople: Map<string, number>;
  mpPeople: Map<string, number>;
}> {
  const strs = new Set<string>();
  for (const r of raw) {
    strs.add(r.given);
    strs.add(r.family);
    strs.add(r.display);
    if (r.patr) strs.add(r.patr);
  }
  const foldRows = await allRows<{ s: string; f: string }>(
    `SELECT s, translit_bg_latin(s) AS f FROM unnest($1::text[]) AS s`,
    [[...strs]],
  );
  const fold = new Map(foldRows.map((r) => [r.s, r.f]));

  const fullFolds = [...new Set(raw.map((r) => fold.get(r.display)!))];
  const ncRows = await allRows<{ name_fold: string; company_count: string }>(
    `SELECT name_fold, company_count FROM officer_name_counts WHERE name_fold = ANY($1::text[])`,
    [fullFolds],
  );
  const namesake = new Map(
    ncRows.map((r) => [r.name_fold, Number(r.company_count)]),
  );

  // How many distinct declarants the register knows by each full name. Folded with the
  // SAME normalizer as the mention side (translit_bg_latin), so the two keys are
  // comparable by construction rather than by coincidence. A fold absent from this map
  // scores 0 = "the register has never seen this name", which Tier 2b treats as NOT
  // attested — the distinction that keeps it from merging on an absence of evidence.
  //
  // Scoped to the folds actually in play; the register holds ~21k distinct names and the
  // whole point is to answer for the ones this run is clustering.
  const declPresent = await allRows<{ reg: string | null }>(
    `SELECT to_regclass('public.declaration')::text AS reg`,
  );
  // Counted per IDENTITY, not per GUID — a distinct person guid, PLUS one for each
  // subject_ref whose filings carry no person guid at all.
  //
  // Counting guids alone made the number blind exactly where it most needed to see. In the
  // 2019-2023 folders the register emitted bare per-DOCUMENT guids, and a ref whose every
  // filing is one of those contributes NOTHING to a `count(DISTINCT guid)` — so a fold with
  // two declarants, one of them guid-less, scores 1 and reads as unique. That is the same
  // "absence read as evidence" this whole change exists to remove, one level down: measured
  // 2026-08-11, 11 folds are in that state. A guid-less ref is a declarant we cannot name,
  // which is a reason to refuse the merge and not to overlook the person.
  const rpRows = declPresent[0]?.reg
    ? await allRows<{ f: string; n: string }>(
        `WITH scoped AS (
           SELECT translit_bg_latin(d.declarant_name) AS f, d.subject_ref,
                  upper(substring(d.source_url from $1)) AS guid
             FROM declaration d
            WHERE translit_bg_latin(d.declarant_name) = ANY($2::text[]))
         SELECT f,
                ( (SELECT count(DISTINCT s2.guid) FROM scoped s2
                    WHERE s2.f = s.f AND s2.guid IS NOT NULL)
                + (SELECT count(*) FROM (
                     SELECT s3.subject_ref FROM scoped s3
                      WHERE s3.f = s.f
                      GROUP BY s3.subject_ref
                     HAVING count(s3.guid) = 0) g) )::text AS n
           FROM scoped s
          GROUP BY f`,
        [PERSON_GUID_SQL_PATTERN, fullFolds],
      )
    : [];
  const registerPeople = new Map(rpRows.map((r) => [r.f, Number(r.n)]));

  // The parliament side, counted from the mentions themselves rather than re-queried: an
  // `mp` mention's ref IS the mp id, so distinct refs per fold is distinct MPs of that
  // name. Reading it from `raw` also means it cannot disagree with the roster this run
  // actually loaded.
  const mpIdsByFold = new Map<string, Set<string>>();
  for (const r of raw) {
    if (r.source !== "mp") continue;
    const f = fold.get(r.display)!;
    (mpIdsByFold.get(f) ?? mpIdsByFold.set(f, new Set()).get(f)!).add(r.ref);
  }
  const mpPeople = new Map(
    [...mpIdsByFold].map(([f, ids]) => [f, ids.size] as const),
  );

  return { fold, namesake, registerPeople, mpPeople };
}

export type M = Mention & { raw: Raw; nameFold: string };

// The person-layer schema files, applied (idempotent CREATE … IF NOT EXISTS) before every
// resolve so `db:refresh` / a fresh clone can rebuild from an empty DB — nothing else wires
// these in. Order matters: core tables → election tables → serving fns → review queue.
// 085 (candidate_person / person_election_stats) MUST precede 082, because 082's person_search
// reads person_election_stats in a LATERAL and a LANGUAGE-sql body is validated at CREATE time
// — so on a fresh DB (a new clone or the first Cloud SQL deploy) applying 082 before the 085
// table exists fails with `relation "person_election_stats" does not exist`. The
// db:load:person-elections:pg loader re-applies 085 (idempotently) and fills the rows.
const SCHEMA_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../db/schema/pg",
);
const SCHEMA_FILES = [
  "081_person_identity.sql",
  // The typed place columns (115). Sits between 081 (which creates person_role) and
  // 082, whose serving functions WILL read the new columns in plan T4 — a LANGUAGE sql
  // body is validated at CREATE time, so the wrong order would fail loudly then. The
  // ordering is locked in now so that step is a one-line change.
  "115_person_role_place.sql",
  // The judicial dimension (116). Applied — not merely read — so a cold bootstrap finds
  // EMPTY tables rather than missing ones, which lets the magistrate lookup below fail
  // loudly on a real error instead of being wrapped in a catch-all that cannot tell a
  // missing table from a broken query. db:load:judicial-bodies:pg fills them.
  "116_judicial_body.sql",
  // The canonical place dimension (117). Applied for the same reason as 116, and it MUST
  // precede 082, whose roles array now JOINs it for the mir/obshtina labels: a LANGUAGE
  // sql body is validated at CREATE time, so the wrong order fails loudly right here.
  // db:load:place-dim:pg fills it; an empty table only costs blank labels, never an error.
  "117_place_dim.sql",
  "085_person_elections.sql",
  // The Bridge-A view + the fold people-count table (148). MUST precede 082, whose
  // `companies` array reads the view for each company's `linkBasis` — a LANGUAGE sql body
  // is validated at CREATE time, so the wrong order fails the whole file with 42P01. Same
  // rule as 085 → 082 and 117 → 082 above.
  //
  // Its view body needs `company_politicians` (008) and `magistrate_company` (070), and
  // NEITHER is listed here on purpose. This adds no cold-bootstrap exposure: the Bridge-A
  // block below already SELECTs both unguarded, so a database missing them fails this
  // resolve either way — 148 only moves the failure earlier and names it better. Listing
  // 008 would be actively worse, since it DROPs `officer_name_counts`, a matview other
  // migrations read, and this file would then drop it on every resolve.
  "148_person_company_basis.sql",
  "082_person_api.sql",
  "083_person_review.sql",
  "084_person_connections.sql",
  // The MP's registry-roles block (150). Applied here because this is the only chain that
  // rebuilds everything it reads — person_role, person, and 148's bridge view, all above —
  // and because NOTHING else applied it: an unapplied serving function is not a degraded
  // page but `db:refresh` failing at its final test:data step, and no cloud path shipping
  // the route at all. Its 42P01 risk is the ordinary one: 148 precedes it in this list, and
  // the body is LANGUAGE sql so Postgres validates it at CREATE time.
  "150_mp_tr_roles.sql",
  // Persistent slug locks (099) — NOT truncated by the rebuild; keeps /person URLs stable
  // across re-resolves. Applied here so the table exists before the locks are read below.
  "099_person_slug_lock.sql",
  // The dropped-duplicate subject aliases (101) registerIdByRef UNIONs into its gold-key
  // query. load_declarations_pg phase 1 also applies and fills it, but the resolver can
  // run against a DB where that has never happened (cold bootstrap), and the query must
  // not fail on a missing relation. CREATE TABLE IF NOT EXISTS, so applying it twice is
  // a no-op and an empty table simply contributes no aliases.
  "101_declaration_subject_alias.sql",
  // Retired-slug redirects (103). Written below from the PREVIOUS lock, so the table must
  // exist before the write; CREATE TABLE IF NOT EXISTS makes re-applying it a no-op.
  "103_person_slug_retired.sql",
  // The /officials/<slug> -> /person/<slug> lookup (106). Applied AFTER 103 because its
  // body references person_officials_sources() and person_slug_redirect(), and Postgres
  // validates a LANGUAGE sql body at CREATE time — a wrong order fails loudly, which is
  // the good outcome, but there is no reason to court it.
  "106_officials_redirect.sql",
];

// The skill /process-watch-report queues for the person layer. The marker file
// MUST be named for it — the orchestrator looks up state/ingest/<skill>.json,
// so a marker filed under any other name is a marker it never finds.
const INGEST_SKILL = "update-persons";

// Skip the marker and the changelog row. `db:resolve:persons:cloud` passes it:
// that run re-derives the layer on Cloud SQL, and the marker answers "when was
// the LOCAL layer last rebuilt" — letting a cloud-only publish advance it would
// make the orchestrator consider a stale local layer current. Also the escape
// hatch for a scratch run.
const skipStamp = process.argv.includes("--no-stamp");

/**
 * Every mention the resolver clusters, grouped into the (given, family) blocks
 * `clusterBlock` decides. READ-ONLY: it applies no schema and writes nothing, so
 * `measure_national_local.ts` can run the real mention-building path against a live
 * database without touching it — a second copy of this construction is exactly the
 * drift a dry run exists to rule out.
 */
export async function buildMentionBlocks(): Promise<{
  raw: Raw[];
  mentions: M[];
  blocks: Map<string, M[]>;
  regKeyed: number;
  aliased: number;
}> {
  const raw = await collect();
  const { fold, namesake, registerPeople, mpPeople } = await foldAndScore(raw);

  // GOLD-KEY ALIASING. A mention can carry TWO independent gold keys — the parliament MP
  // id and the Сметна палата register person id — and when both sit on the SAME mention
  // they name one identity by construction (that MP filed that declaration). Fold the two
  // key spaces into one canonical key here, so the rest of the resolver keeps its simple
  // single-hardId model: clusterBlock's Tier 0 and main()'s cross-block union then stitch
  // an MP to their declarations, and a register person to every slug the officials ingest
  // minted for them, without either tier learning about the second key space.
  const kp = new Map<string, string>();
  const kfind = (x: string): string => {
    const p = kp.get(x);
    if (p === undefined || p === x) return x;
    const r = kfind(p);
    kp.set(x, r);
    return r;
  };
  const kunion = (a: string, b: string): void => {
    const [ra, rb] = [kfind(a), kfind(b)];
    // Smallest key wins, so the canonical representative is deterministic across runs.
    if (ra !== rb) kp.set(ra > rb ? ra : rb, ra > rb ? rb : ra);
  };
  for (const r of raw) if (r.hardId && r.regId) kunion(r.hardId, r.regId);
  const regKeyed = raw.filter((r) => r.regId).length;
  const aliased = new Set(
    raw.flatMap((r) => (r.hardId && r.regId ? [kfind(r.hardId)] : [])),
  ).size;

  const mentions: M[] = raw.map((r) => ({
    id: r.id,
    source: r.source,
    hardId: ((k) => (k == null ? null : kfind(k)))(r.hardId ?? r.regId),
    givenFold: fold.get(r.given)!,
    familyFold: fold.get(r.family)!,
    patronymicFold: r.patr ? fold.get(r.patr)! : null,
    nameParts: r.nameParts,
    ambiguous: r.ambiguous,
    namesakeRisk: namesake.get(fold.get(r.display)!) ?? 0,
    registerPeople: registerPeople.get(fold.get(r.display)!) ?? 0,
    mpPeople: mpPeople.get(fold.get(r.display)!) ?? 0,
    nameFold: fold.get(r.display)!,
    corroborants: {
      party: r.cParty,
      place: r.cPlace,
      birthDate: r.cBirth,
      uics: r.uics,
      partyOffice: r.cPartyOffice,
      // DERIVED here rather than plumbed through every `add()` call: everything needed is
      // already on the row, so no source can forget to set it and none can set it
      // inconsistently. `localSeatKey` lives beside the ref BUILDERS (localPersonRefs.ts)
      // because which half of the row names the seat is a fact about the ref shapes — and
      // for кметства and райони the ref is NOT the answer. Local refs are
      // `<cycle>:<obshtinaCode>:…` by construction, which is what makes the cycle readable.
      localSeat:
        r.source === "local"
          ? localSeatKey(r.role, r.ref, r.placeKind, r.placeCode)
          : null,
      localCycle: r.source === "local" ? r.ref.split(":")[0] : null,
      // Same derivation, same reason: a candidate ref is `<election>:<slug>` by construction
      // (`candidate:${election}:${c.slug}` at the shard loop), so the election is already on
      // the row and no `add()` call can forget it or spell it differently.
      //
      // ⚠️ IT PAIRS WITH `party` ABOVE, WHICH MUST BE THE CANONICAL ID. `cParty` for a
      // candidacy is `partyMap.get(...)` — the canonical party — and NOT `partyNum`, which is
      // the ballot number and changes every election: in the reported case 28, then 1, then
      // 28. `sameCandidacyParty` compares the two values directly, so a positional id here
      // would refuse the real continuity and occasionally assert one between two unrelated
      // parties that drew the same number twice.
      candidacyElection: candidateElectionOf(r.source, r.ref),
      // `sameMayoralty` (cluster.ts): a община's mayor on the elected and the roster side,
      // keyed on the canonical place code both sides get from `obshtinaPlaceFor`.
      mayoralty:
        r.role === "mayor" &&
        (r.source === "local" || r.source === "official_muni") &&
        r.placeKind === "obshtina" &&
        r.placeCode
          ? `mayor\t${r.placeCode}`
          : null,
      // `unionNationalLocal` (cluster.ts): the oblast at the one grain a МИР and an община
      // compare at. Only the three sources that rule reads carry it, so no other source can
      // inherit a licence nobody argued for it.
      oblastKey:
        r.source === "mp" || r.source === "candidate" || r.source === "local"
          ? oblastKeyFor(r.placeKind, r.placeCode)
          : null,
    },
    raw: r,
  }));

  // Block on (given_fold, family_fold); cluster each block.
  const blocks = new Map<string, M[]>();
  for (const m of mentions) {
    const k = `${m.givenFold}\t${m.familyFold}`;
    const arr = blocks.get(k) ?? blocks.set(k, []).get(k)!;
    arr.push(m);
  }
  return { raw, mentions, blocks, regKeyed, aliased };
}

const RESOLVE_MARK = "resolve-persons";

/** Every relation the rebuild reads (FROM/JOIN here and in bridgeB, tierV, dsJoin and
 *  collapse_slug_chains),
 *  content-hashed. resolve_persons_inputs.test.ts derives the set from the SQL, so a
 *  new read that is missing here fails the test rather than being skipped past. */
/** Every money row Tier V counts (the `money_eik` CTE below). The resolver reads the
 *  money tables ONLY through this, and only for which EIKs have money, so the input
 *  gate hashes that EIK set rather than the tables — contracts move nightly. */
export const MONEY_ROWS_SQL = `
  SELECT contractor_eik AS eik, amount_eur AS eur FROM contracts
   WHERE contractor_eik <> '' AND tag='contract' AND consortium_role IS DISTINCT FROM 'member'
  UNION ALL SELECT eik, total_eur FROM agri_subsidies     WHERE eik IS NOT NULL
  UNION ALL SELECT eik, paid_eur  FROM fund_beneficiaries WHERE eik IS NOT NULL`;
export const RESOLVE_MONEY_INPUTS = [
  "agri_subsidies",
  "contracts",
  "fund_beneficiaries",
] as const;

export const RESOLVE_INPUTS = [
  // person_id here is written AFTER the resolve (by the repair chain) and the resolver
  // never reads it; hashing it would make every real resolve trigger a second one.
  { table: "company_politicians", exclude: ["person_id"] },
  { table: "declaration", exclude: ["person_id"] },
  "declaration_asset",
  "declaration_stake",
  "declaration_subject_alias",
  "ds_announcement",
  "ds_decision",
  "judicial_body",
  "judicial_body_alias",
  "judicial_body_source_name",
  "magistrate",
  "magistrate_company",
  "officer_name_counts",
  "official_roster",
  "person_link_override",
  "person_source",
  "place_dim",
  "tr_companies",
  "tr_name_fold_people",
  "tr_officers",
  "tr_person_roles",
] as const;

/** What the rebuild writes — read back by it too, but as its own state, never as an
 *  input (person_slug_lock is the one it reuses, and it reuses it identically). */
export const RESOLVE_OUTPUTS = [
  "person",
  "person_role",
  "person_alias",
  "person_slug_lock",
  "person_slug_retired",
  "person_review_candidate",
  "tmp_person_alias",
  "tmp_tierv",
] as const;

/** The data files the resolver and its helpers read, as stat fingerprints. */
const RESOLVE_FILE_ROOTS = [
  "data/canonical_parties.json",
  "data/parliament/index.json",
  "data/parliament/votes/sessions",
  // Not the whole data/person tree: person:slugs rewrites prerender_slugs.json after
  // every resolve, which would force the next one.
  "data/person/ds.json",
  "data/person/link_overrides.json",
  "data/person/regulators.json",
  "data/person/sanctions.json",
  "data/2*/candidates/by-slug",
  "data/2*/parties/financing",
  "data/*mi*/municipalities",
  "src/data/json/elections.json",
];

const resolveFingerprint = async (raw: readonly Raw[]): Promise<string> => {
  const h = createHash("sha256");
  h.update(`code=${sourceClosureSha(fileURLToPath(import.meta.url))}\n`);
  // 000 is not applied here but supplies translit_bg_latin(), which the rebuild calls.
  for (const f of ["000_search_fns.sql", ...SCHEMA_FILES])
    h.update(`${f}=${schemaFileSha(f)}\n`);
  // The mentions as gathered — every file- and table-sourced mention the clustering
  // sees. Sorted, because collect() reads some sources in no particular order.
  const lines = raw.map((r) => JSON.stringify(r)).sort();
  h.update(
    `mentions=${createHash("sha256").update(lines.join("\n")).digest("hex")}\n`,
  );
  h.update(`files=${fileTreeFingerprint(REPO_ROOT, RESOLVE_FILE_ROOTS)}\n`);
  await withClient(async (c) => {
    h.update(`tables=${await contentFingerprint(c, RESOLVE_INPUTS)}\n`);
    const money = await c.query<{ n: string; s: string }>(
      `SELECT count(*)::text AS n,
              coalesce(sum(hashtextextended(eik, 0)::numeric), 0)::text AS s
         FROM (SELECT DISTINCT eik FROM (${MONEY_ROWS_SQL}) x WHERE eur IS NOT NULL) e`,
    );
    h.update(`money-eiks=${money.rows[0].n}:${money.rows[0].s}\n`);
    // The one read that depends on the calendar: filings dated in the future are
    // excluded until their day arrives (`filed_at … AND now()::date`).
    const { rows } = await c.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM declaration
        WHERE filed_at BETWEEN DATE '2000-01-01' AND now()::date`,
    );
    h.update(`filed-through-today=${rows[0].n}\n`);
  });
  return h.digest("hex");
};

async function main(): Promise<void> {
  console.log(
    "resolving persons (magistrate + officials + MPs + candidates + donors + local + tr-bridge)…",
  );
  for (const f of SCHEMA_FILES)
    await exec(fs.readFileSync(path.join(SCHEMA_DIR, f), "utf8"));
  const { raw, mentions, blocks, regKeyed, aliased } =
    await buildMentionBlocks();

  // INPUT GATE (docs/plans/nightly-speed-v1.md B6). The person layer is re-derived on
  // every night any of its ~15 sources ran, and every run DELETEs and re-COPYs
  // person/person_role — so even an identical rebuild reassigns no ids but rewrites
  // everything. Skip when the mentions gathered above, every relation the rebuild
  // reads below, the data files it reads, its own code and its schema are all
  // unchanged since the last completed resolve against THIS database.
  const fingerprint = await resolveFingerprint(raw);
  if (!forceRebuild()) {
    const skip = await withClient(
      async (c) =>
        (await readMark(c, RESOLVE_MARK)) === fingerprint &&
        Number(
          (
            await c.query<{ n: string }>(
              "SELECT count(*)::text AS n FROM person",
            )
          ).rows[0].n,
        ) > 0,
    );
    if (skip) {
      console.log(
        "  inputs unchanged since the last resolve — person layer left as it is " +
          "(--force rebuilds anyway).",
      );
      if (!skipStamp)
        writeIngestState(INGEST_SKILL, {
          summary:
            "db:resolve:persons: inputs unchanged since the last resolve — skipped.",
        });
      await end();
      return;
    }
  }

  // §6 privacy gate: a person is public only if some source they hold defaults public
  // (person_source.public_default). All current sources are public, but tr/donor/ngo
  // (public_default=false) must NOT mint a public page for a private individual.
  const publicDefault = new Map(
    (
      await allRows<{ key: string; public_default: boolean }>(
        `SELECT key, public_default FROM person_source`,
      )
    ).map((r) => [r.key, r.public_default]),
  );

  // Human adjudication (plan §3 tier 4) — the audited person_link_override rows, applied as
  // the LAST tier below so a hand-decided merge/split always wins over the automatic result.
  // The schema is already applied above (SCHEMA_FILES), so the ref columns exist.
  const dbOverrides = await allRows<OverrideRow>(
    `SELECT override_id, kind, fold_a, fold_b, ref_a, ref_b FROM person_link_override`,
  );
  const committedOverrides = loadOverrideRegistry();
  const overrides = parseOverrides(
    mergeOverrideRows(committedOverrides, dbOverrides),
  );
  console.log(
    `person overrides: ${committedOverrides.length} committed + ${dbOverrides.length} DB hotfix(es)`,
  );

  type Group = { ids: string[]; confidence: "exact_id" | "high" | "manual" };
  const groups: Group[] = [];
  type Review = {
    blockKey: string;
    memberIds: string[];
    reason: "twopart_block" | "identical_fullname";
  };
  const reviews: Review[] = [];
  for (const [blockKey, block] of blocks) {
    const res = clusterBlock(block);
    const merged = new Set<string>();
    for (const mg of res.merges) {
      groups.push({ ids: mg.memberIds, confidence: mg.confidence });
      mg.memberIds.forEach((id) => merged.add(id));
    }
    for (const m of block)
      if (!merged.has(m.id)) groups.push({ ids: [m.id], confidence: "high" });
    for (const rc of res.reviewCandidates)
      reviews.push({ blockKey, memberIds: rc.memberIds, reason: rc.reason });
  }

  const byId = new Map(mentions.map((m) => [m.id, m]));

  // Global GOLD-KEY union (Tier 0, cross-block). A parliament MP id is the same person
  // under ANY name spelling, but blocking is on (given_fold, family_fold) — so a name
  // variant (marriage, transliteration) can scatter one MP's candidacies across blocks.
  // Merge any groups that share a hardId, regardless of block; a shared gold key ⇒
  // exact_id. (Within-block same-hardId mentions already merged in clusterBlock; this
  // only stitches the cross-block remainder.)
  const gp = groups.map((_, i) => i);
  const gfind = (x: number): number =>
    gp[x] === x ? x : (gp[x] = gfind(gp[x]));
  const firstByHard = new Map<string, number>();
  groups.forEach((g, i) => {
    const hard = new Set<string>();
    for (const id of g.ids) {
      const h = byId.get(id)!.hardId;
      if (h) hard.add(h);
    }
    for (const h of hard) {
      const seen = firstByHard.get(h);
      if (seen === undefined) firstByHard.set(h, i);
      else {
        const a = gfind(seen);
        const b = gfind(i);
        if (a !== b) gp[a] = b;
      }
    }
  });
  const unionComps = new Map<number, string[]>();
  groups.forEach((g, i) => {
    const r = gfind(i);
    (unionComps.get(r) ?? unionComps.set(r, []).get(r)!).push(...g.ids);
  });
  const mergedGroups: Group[] = [...unionComps.values()].map((ids) => {
    // exact_id iff a gold key is shared by >=2 members of the final group.
    const hs = ids
      .map((id) => byId.get(id)!.hardId)
      .filter((h): h is string => h != null);
    return {
      ids,
      confidence: new Set(hs).size < hs.length ? "exact_id" : "high",
    };
  });

  // TIER 4 — human overrides (plan §3), applied LAST so a hand-decided merge/split always
  // wins. Fold merges bridge name variants; ref merges join exact verified mentions without
  // absorbing their namesakes; fold/ref splits undo either class (a ref split can veto even
  // a Tier-0 gold union). A no-override corpus returns mergedGroups untouched.
  const ovMentions = mentions.map((m) => ({
    id: m.id,
    source: m.source,
    ref: m.raw.ref,
    hardId: m.hardId ?? null,
    nameFold: m.nameFold,
    // Was a second, independently-spelled copy of this rule until 2026-09-04. Both feed a
    // decision that fuses two published /person pages — this one by hand, the corroborant
    // above automatically — so they must partition candidacies identically. See
    // `candidateElectionOf`.
    electionDate: candidateElectionOf(m.source, m.raw.ref),
    party: m.raw.cParty,
  }));
  const overriddenGroups = applyOverrides(mergedGroups, ovMentions, overrides);

  // Persisted slug locks (099): mention id -> the slug last assigned to the person that
  // mention belonged to. Lets a name-hash person keep their /person URL across re-resolves
  // even as their cluster drifts. Empty on the first run — then every slug is the derived
  // one and the lock is simply seeded, so nothing changes.
  let retiredSlugCount = 0;
  const slugLocks = new Map<string, { slug: string; firstSeen: number }>();
  for (const r of await allRows<{
    mention_id: string;
    slug: string;
    first_seen: string;
  }>("SELECT mention_id, slug, first_seen FROM person_slug_lock")) {
    slugLocks.set(r.mention_id, {
      slug: r.slug,
      firstSeen: new Date(r.first_seen).getTime(),
    });
  }

  // Build person rows with deterministic slugs, then sort by slug and assign ids so a
  // rebuild is stable.
  type Built = {
    slug: string;
    display: string;
    given: string;
    patr: string | null;
    family: string;
    nameParts: number;
    namesake: number;
    confidence: "exact_id" | "high" | "manual";
    isPublic: boolean;
    members: M[];
  };
  const built: Built[] = overriddenGroups
    // Drop bridge-only groups: a TR/NGO officer that failed to bridge to a real person (a
    // same-EIK co-owner, or a patronymic conflict) is NOT materialized (plan §3 bounded
    // universe). Both `tr` and `ngo` are bridge sources — never a standalone person.
    .filter((g) =>
      g.ids.some((id) => {
        const s = byId.get(id)!.source;
        return s !== "tr" && s !== "ngo";
      }),
    )
    .map((g) => {
      const members = g.ids.map((id) => byId.get(id)!);
      // Slug priority: the mp id gold key (stable, /candidate/mp-{id} lineage) > an
      // official's existing slug > a derived name+hash. Deterministic across runs.
      const mpMember = members
        .filter((m) => m.source === "mp")
        .sort((a, b) => Number(a.raw.ref) - Number(b.raw.ref))[0];
      const officialMember = members
        .filter((m) => isOfficialSource(m.source))
        .sort((a, b) => a.raw.ref.localeCompare(b.raw.ref))[0];
      const key = members[0];
      const best = members
        .map((m) => m.raw)
        .sort(
          (a, b) =>
            b.nameParts - a.nameParts || b.display.length - a.display.length,
        )[0];
      // MP / official slugs are stable by construction. The name-hash tier is not: its hash
      // is over the exact member set, so any cluster drift reassigns it. Anchor it to a
      // persisted lock instead — reuse the slug of the person's OLDEST previously-seen member
      // (the "founding" anchor), so the URL survives cluster drift; the derived hash is only
      // the fallback for a wholly new person. chooseStableSlug (unit-tested in slugLock.ts)
      // holds the rule, incl. the first_seen-tie tiebreak that keeps the choice deterministic.
      const naturalSlug = mpMember
        ? `mp-${mpMember.raw.ref}`
        : officialMember
          ? officialMember.raw.ref
          : `${kebab(`${key.givenFold}-${key.familyFold}`)}-${hash6(
              g.ids.slice().sort().join("|"),
            )}`;
      const slug = chooseStableSlug(
        naturalSlug,
        Boolean(mpMember || officialMember),
        g.ids,
        slugLocks,
      );
      return {
        slug,
        display: best.display,
        given: key.givenFold,
        patr: members.find((m) => m.patronymicFold)?.patronymicFold ?? null,
        family: key.familyFold,
        nameParts: members.some((m) => m.nameParts === 3) ? 3 : 2,
        namesake: Math.max(...members.map((m) => m.namesakeRisk)),
        confidence: g.confidence,
        isPublic: members.some((m) => publicDefault.get(m.source) ?? false),
        members,
      };
    });

  // Guarantee slug uniqueness (belt-and-suspenders — a magistrate slug could in theory
  // collide with an official slug).
  const seen = new Set<string>();
  for (const b of built) {
    let s = b.slug;
    let i = 2;
    while (seen.has(s)) s = `${b.slug}-${i++}`;
    b.slug = s;
    seen.add(s);
  }
  built.sort((a, b) => a.slug.localeCompare(b.slug));

  // Persist the slug locks so the NEXT re-resolve keeps every person's slug. Upsert each
  // member mention -> its person's final slug; first_seen is kept on conflict (never moved
  // forward), so the anchor a person is pinned to stays the oldest. person_slug_lock is not
  // truncated, so this accumulates. On a first run this simply records the current slugs.
  const lockIds: string[] = [];
  const lockSlugs: string[] = [];
  for (const b of built)
    for (const m of b.members) {
      lockIds.push(m.id);
      lockSlugs.push(b.slug);
    }
  // Retired slugs (103), computed BEFORE the upsert below overwrites the lock. `slugLocks`
  // still holds each mention's PREVIOUS slug, and `built` has its new one, so a slug that
  // some mention used to serve and that no live person now carries is retired — and the
  // person those mentions belong to today is where it should redirect.
  //
  // Recomputed in full from the whole lock every run, not just for mentions that moved this
  // time.
  //
  // ⚠️ That is NOT by itself enough to keep a chain (A merged into B, later B into C)
  // pointing at C. The lock is destructively overwritten each run, so this diff only ever
  // knows the pairs it just computed — an older row still saying A→B is never revisited, and
  // becomes a 301 into a 404 the moment B is retired. collapseSlugRedirectChainsVerbose(),
  // called after the person rebuild further down, is what flattens those.
  //
  // Only mentions still present in `built` are considered, so a slug whose members have ALL
  // left the person universe (an official dropped from the roster entirely) is not retired
  // here — there is no person left to redirect it to, and inventing one would be worse than
  // the 404. The lock keeps such rows indefinitely, so they are visible if that ever needs
  // handling.
  const liveSlugs = new Set(built.map((b) => b.slug));
  const retired = new Map<string, string>();
  for (const b of built)
    for (const m of b.members) {
      const prev = slugLocks.get(m.id)?.slug;
      if (prev && prev !== b.slug && !liveSlugs.has(prev))
        retired.set(prev, b.slug);
    }

  // ORPHANED LOCK ROWS — the gap this diff structurally cannot see, reported rather than
  // ignored. The loop above only visits mentions present in `built`, and an officials
  // mention id IS `official:<slug>`: when the officials ingest re-slugs a declarant, the
  // OLD lock row is not diffed, it is orphaned — a new row appears under the new mention
  // id and the old one is never revisited again. That silently stranded 20,057 dead
  // /person slugs with no redirect until a review found them (T1.4a).
  //
  // The pairing cannot be recovered here: at this point the old mention does not exist,
  // and nothing in declaration / declaration_subject_alias / person_role remembers the old
  // ref (measured: 0 of 20,057). The thing that knows both sides is whatever renamed the
  // shards — migrate_slug_normalisation.ts --redirects — and
  // scripts/person/load_slug_redirects.ts loads that map. So: count them, name the fix,
  // and never let the number sit at "unknown" again. The probe itself sits AFTER the write
  // below — see the comment there for why its position is load-bearing.
  //
  // The `live` CTE is not cosmetic either: `l.slug <> ALL($1)` over a 58k array rescans
  // that array for each of the 132k lock rows (measured 10.3 s, on every resolve, purely
  // to emit a warning). As a hash anti-join it is 55 ms.
  await withTx(async (c) => {
    await c.query(
      `INSERT INTO person_slug_lock (mention_id, slug)
         SELECT * FROM unnest($1::text[], $2::text[])
       ON CONFLICT (mention_id) DO UPDATE SET slug = EXCLUDED.slug`,
      [lockIds, lockSlugs],
    );
    if (retired.size)
      await c.query(
        `INSERT INTO person_slug_retired (slug, target_slug)
           SELECT * FROM unnest($1::text[], $2::text[])
         ON CONFLICT (slug) DO UPDATE SET target_slug = EXCLUDED.target_slug`,
        [[...retired.keys()], [...retired.values()]],
      );
    // A slug that came BACK (a merge undone by a split override) must stop redirecting,
    // or a live person 301s to whoever absorbed them.
    await c.query(
      `DELETE FROM person_slug_retired r
        WHERE EXISTS (SELECT 1 FROM unnest($1::text[]) s WHERE s = r.slug)`,
      [[...liveSlugs]],
    );
  });
  if (retired.size) retiredSlugCount = retired.size;

  // RUN THE PROBE AFTER THE WRITE ABOVE, NOT BEFORE IT. Both clauses depend on it:
  //
  //   - `person_slug_retired` must already hold THIS run's retirements, or every slug the
  //     run just redirected is reported as having no redirect. That is not a small skew —
  //     on the §A3 continuity merge it made the two counters read "624 slug(s) retired to a
  //     redirect; 624 dead slug(s) with no redirect" off one set of 624, when the true
  //     orphan count was 0, and pointed the operator at a --redirects rebuild that is both
  //     unnecessary and wrong for those slugs. A loud false alarm on the exact runs that
  //     retire the most slugs is worse than no alarm: it trains the reader to skip the line.
  //   - `person_slug_lock` must already be upserted, which is what makes the remaining rows
  //     EXACTLY the orphans. Every mention in `built` has just had its row rewritten to a
  //     live slug; a row still naming a dead one is therefore a mention that no longer
  //     exists — precisely the population this warning is about, rather than a superset of
  //     it that happens to include the healthy ones.
  //
  // Liveness still comes from `liveSlugs`, NOT from `person`: the person table is not
  // rebuilt until the transaction ~150 lines below, so it would still answer from the
  // PREVIOUS run's rows and mask a fresh orphan behind its own stale row, reporting it a
  // run late — i.e. never on the run an operator is watching.
  // `person_slug_retired.data.test.ts` asks the same question against `person`, correctly:
  // by the time it runs, the rebuild has happened.
  const orphanedDeadSlugs = await allRows<{ slug: string }>(
    `WITH live(slug) AS (SELECT unnest($1::text[]))
     SELECT DISTINCT l.slug
       FROM person_slug_lock l
      WHERE NOT EXISTS (SELECT 1 FROM live s WHERE s.slug = l.slug)
        AND NOT EXISTS (SELECT 1 FROM person_slug_retired r WHERE r.slug = l.slug)`,
    [[...liveSlugs]],
  );
  if (orphanedDeadSlugs.length) {
    console.warn(
      `  ⚠ ${orphanedDeadSlugs.length} /person slug(s) are dead with no redirect — their ` +
        `mention id no longer exists, so the lock diff cannot pair them ` +
        `(e.g. ${orphanedDeadSlugs
          .slice(0, 3)
          .map((r) => r.slug)
          .join(
            ", ",
          )}). If an officials re-slug caused this, rebuild the map with ` +
        `migrate_slug_normalisation.ts --redirects and load it with ` +
        `\`pnpm run person:slug-redirects <map.json>\` BEFORE /person is prerendered.`,
    );
  }

  const personRows: unknown[][] = [];
  const roleRows: unknown[][] = [];
  const aliasRows: unknown[][] = [];
  const aliasSeen = new Set<string>();
  const mentionToPid = new Map<string, number>(); // mention id -> its person's pid

  // WHICH local elections happened, and which seats each by-election contested — built once
  // from every local mention in the run, because a mandate's end is a fact about the NEXT
  // election rather than about the row itself. Whole-corpus by construction: a person whose
  // own rows stop in 2019 is still ended by the 2023 general election somebody else's row
  // records.
  const localTermIndex = buildLocalTermIndex(
    built.flatMap((b) =>
      b.members
        .filter((m) => m.source === "local" && m.corroborants.localCycle)
        .map((m) => ({
          cycle: m.corroborants.localCycle!,
          seat: m.corroborants.localSeat ?? null,
        })),
    ),
  );

  built.forEach((b, idx) => {
    const pid = idx + 1;
    for (const m of b.members) mentionToPid.set(m.id, pid);
    personRows.push([
      pid,
      b.display,
      b.given,
      b.patr,
      b.family,
      b.nameParts,
      b.slug,
      b.isPublic, // §6 privacy gate — derived from person_source.public_default
      b.namesake,
      "active",
    ]);
    for (const m of b.members) {
      // T3: an `mp` mention expands to ONE ROW PER PARLIAMENT they sat in
      // (`ref = '<mpId>:<ns>'`), every other source stays 1:1. The place is
      // REPLICATED across an MP's rows — index.json carries a single
      // `seatedRegion` per person with no per-NS variant, so a member who
      // changed МИР between parliaments gets their latest one on every row.
      // That is a known inaccuracy, chosen over leaving historical rows
      // place-less because it keeps `person_role_place`'s 100%-fill invariant
      // and every `?oblast=` consumer working; `person_role_place.data.test.ts`
      // states it so the gate cannot be read as proving more than it does.
      //
      // A `local` mention is dated from the cycle already in its own ref (T1 of
      // person-enrichment-v1): start = that election, end = the next regular cycle or the
      // next by-election for the SAME seat, whichever is sooner. No new source — see
      // localTerms.ts for why a partial must not end anything but its own seat.
      const localBounds =
        m.source === "local"
          ? localTermBounds(
              m.corroborants.localCycle ?? "",
              m.corroborants.localSeat ?? null,
              localTermIndex,
            )
          : null;
      // An officials posting is dated by its own встъпителна / при напускане filings (T2),
      // carried on the raw from the roster ingest.
      const bounds = localBounds ?? m.raw.term ?? null;
      const expanded: MpRoleRow[] =
        m.source === "mp"
          ? mpRoleRowsFor(m.raw.ref)
          : [
              {
                ref: m.raw.ref,
                party: m.raw.cParty,
                startDate: bounds?.start ?? null,
                endDate: bounds?.end ?? null,
              },
            ];
      for (const row of expanded) {
        roleRows.push([
          pid,
          m.source,
          row.ref,
          m.raw.role,
          // The CANONICAL party id behind this role. Candidacies, local mandates,
          // donations and a party officer's institution all speak that namespace
          // already, so they pass `cParty` straight through.
          //
          // `mp` is the exception, and the reason it USED to be NULL: its
          // corroborant (`cParty` at the mention, from index.json's
          // `currentPartyGroupShort`) is a parliamentary-GROUP short name, not a
          // party id, and mixing the two vocabularies in one column would make
          // them look comparable. mp-party-affiliation-v1 removes that objection
          // by translating instead of dropping — `mpPartyForRef` folds the group
          // to a canonical id through the same table the browser uses.
          //
          // TRANSLATED HERE, AT THE WRITE — never where the MP mention sets
          // `cParty: mp.currentPartyGroupShort` (§8c). `cParty` feeds
          // `corroborants.party`, which `cluster.ts` uses for the weak (party AND
          // place) merge signal. Today an MP's raw Cyrillic short can never equal
          // a candidacy's canonical id, so that corroborant is inert between the
          // two sources; folding it to a canonical id at the MENTION would
          // silently switch it ON and start merging PEOPLE as a side effect of a
          // display fix. Gate 5.9 (`person_identity_stability.data.test.ts`)
          // proves the active-person count and the name-fold fragmentation are
          // unmoved. (Referred to by what the code DOES, not by line number —
          // the MP `cParty` assignment has already moved once.)
          row.party,
          m.raw.placeKind,
          m.raw.placeCode,
          m.raw.placeRaw,
          row.startDate,
          row.endDate,
          // WHAT the two dates above measure (081 person_role.date_basis). Written HERE,
          // by the writer that produces the dates, and not left to 081's backfill: this
          // rebuild DELETEs person_role and re-COPYs it, so a basis that only ever came
          // from the backfill would be dropped on every resolve — and because the renderer
          // shows nothing without a basis, the dates would silently stop appearing rather
          // than fail. The 081 backfill stays, for warm databases between resolves.
          //
          // 'term' only where an mp mandate actually filled the columns. A later source
          // that fills a date without declaring what it measures stays visibly NULL rather
          // than being relabelled a mandate.
          // Keyed off WHERE the dates came from, not off the source — a `: "filing"`
          // fallthrough would silently label any future dated source as a declaration
          // filing, which is the one mislabelling this column exists to prevent.
          !row.startDate && !row.endDate
            ? null
            : m.source === "mp"
              ? "term" // the mandate itself, from the parliament register
              : localBounds
                ? "election" // the vote that produced the mandate (T1)
                : m.raw.term
                  ? "filing" // a declaration's filing date, up to ~30 days late (T2)
                  : null,
          b.confidence,
          // WHICH LICENCE this attribution rests on (081 person_role.bridge). Written HERE,
          // by the writer that makes the attachment, for the reason date_basis above is:
          // this rebuild DELETEs person_role and re-COPYs it, so a value that came from
          // anywhere else would be dropped on every resolve — and because 081 ships no
          // backfill (the corpus vintage is unrecoverable), it would come back NULL for the
          // whole corpus with nothing failing.
          //
          // A tr/ngo mention reaches this COPY only through `linkedEiks` — the curated
          // magistrate_company ∪ company_politicians set — so it is Bridge A by
          // construction. Every other source is a person's own record (an mp seat, a
          // candidacy, a filing) and is not a company attribution at all, so it carries no
          // licence rather than a weaker one.
          //
          // ⚠️ THE ORDER OF THE THREE WRITERS IS THE PRECEDENCE. This COPY runs first, and
          // the Bridge-B and Tier-V INSERTs below both carry ON CONFLICT DO NOTHING — so a
          // (person, company, role) a curated register already licensed keeps 'A' rather
          // than being relabelled by the name-based bridge that also happens to match it.
          // That is the right way round: A is the only one of the three that does not rest
          // on a name.
          m.source === "tr" || m.source === "ngo" ? "A" : null,
          // Bridge A is not capped on a footprint — a curated link is licensed by the
          // register that made it, however many companies the person's name matches — so it
          // records none. 081's CHECK enforces that a footprint may only sit on B or V.
          null,
          m.raw.sourceRow == null ? null : JSON.stringify(m.raw.sourceRow),
        ]);
      }
      const ak = `${pid}\t${m.raw.display}\t${m.source}`;
      if (!aliasSeen.has(ak)) {
        aliasSeen.add(ak);
        aliasRows.push([pid, m.raw.display, m.source]);
      }
    }
  });

  // ── Registry people-count preflight (tr-attribution-basis-v1 §2.5) ────────
  // Bridge B now requires POSITIVE evidence that a fold belongs to one registry person, so an
  // absent or empty tr_name_fold_people does not degrade the bridge — it switches it off, and
  // ~13k public figures lose every company on their page. That is the safe direction and a
  // terrible thing to do silently, so refuse and name the loader. Before the transaction, like
  // the MP-party check below: a bad build must not publish at all.
  const [foldCount] = await allRows<{ n: string; shared: string }>(
    `SELECT count(*) n, count(*) FILTER (WHERE people_n > 1) shared
       FROM tr_name_fold_people`,
  ).catch(() => [{ n: "0", shared: "0" }]);
  if (Number(foldCount.n) === 0)
    throw new Error(
      `tr_name_fold_people is empty or absent. Bridge B requires positive evidence that a ` +
        `name belongs to ONE registry person, so with this table unloaded it mints nothing ` +
        `and every public figure's company list goes empty. Run ` +
        `\`pnpm run db:load:tr-name-fold-people:pg\` (or the :cloud twin) first — the input is ` +
        `the committed data/person/tr_name_fold_people.tsv.`,
    );
  // Print what the guard WITHHOLDS, not just what it holds. Both refusals are invisible
  // otherwise: a public figure whose fold the registry says is shared, or has never seen,
  // simply has no companies, and an empty section looks identical to a person who owns
  // nothing. The unmeasured arm especially — those are real people losing a real footprint
  // to an absence of evidence, which is the right call and still a cost worth reading.
  const [gate] = await allRows<{
    minted: string;
    shared: string;
    unmeasured: string;
  }>(
    `WITH cand AS (
       SELECT p.name_fold FROM person p
        WHERE p.name_parts = 3 AND p.is_public_figure
          AND NOT EXISTS (SELECT 1 FROM person p2
                           WHERE p2.name_fold = p.name_fold
                             AND p2.person_id <> p.person_id)
          AND EXISTS (SELECT 1 FROM tr_person_roles t
                       WHERE t.name_fold = p.name_fold)
     )
     SELECT count(*) FILTER (WHERE f.people_n = 1)     AS minted,
            count(*) FILTER (WHERE f.people_n > 1)     AS shared,
            count(*) FILTER (WHERE f.name_fold IS NULL) AS unmeasured
       FROM cand LEFT JOIN tr_name_fold_people f USING (name_fold)`,
  );
  console.log(
    `registry people-count: ${Number(foldCount.n).toLocaleString()} folds, ` +
      `${Number(foldCount.shared).toLocaleString()} shared by 2+ people`,
  );
  console.log(
    `  bridge-B gate: ${Number(gate.minted).toLocaleString()} folds admitted, ` +
      `${Number(gate.shared).toLocaleString()} refused (registry says several people), ` +
      `${Number(gate.unmeasured).toLocaleString()} refused (fold never observed in the feed)`,
  );

  // ── MP party preflight (T2) ───────────────────────────────────────────────
  // Both checks run BEFORE the transaction, so a bad build refuses rather than
  // publishing a degraded column.
  if (mpPartyUnmapped.length) {
    throw new Error(
      `mp party: ${mpPartyUnmapped.length} unmapped parliamentary group short(s) — ` +
        `add them to PARLIAMENT_GROUP_ALIASES or PARLIAMENT_GROUP_SENTINELS ` +
        `(src/data/parties/parliamentGroupAliases.ts). Writing NULL instead would be ` +
        `indistinguishable from the 1,559 roles that legitimately have no group:\n  ` +
        [...new Set(mpPartyUnmapped)].join("\n  "),
    );
  }
  const mpRolesWithParty = roleRows.filter(
    (r) => r[1] === "mp" && r[4] != null,
  ).length;
  // Floor, not equality — a new session file legitimately raises it. Measured
  // 1,522 after T3 (one row per seat; it was 563 while the shape was still
  // career-scalar). A collapse to zero is the shape a missing data/parliament
  // corpus takes, and mpSeats.ts only warns about that.
  //
  // RE-BASELINE THIS WITH THE SHAPE. Leaving it at T2's 563 would have tolerated
  // losing 63% of the party corpus — the exact partial collapse the next
  // paragraph argues a preflight exists to stop. It is deliberately the same
  // number as gate 5.1: a preflight below its own gate lets bad data publish and
  // leaves the gate to find it afterwards.
  const MP_PARTY_FLOOR = 1_400;
  if (
    roleRows.some((r) => r[1] === "mp") &&
    mpRolesWithParty < MP_PARTY_FLOOR
  ) {
    throw new Error(
      `mp party: only ${mpRolesWithParty} mp role(s) resolved a group, expected >= ${MP_PARTY_FLOOR} ` +
        `— check data/parliament/index.json (nsFolders) and data/parliament/votes/sessions/`,
    );
  }
  console.log(
    `  mp party: ${mpRolesWithParty} of ${roleRows.filter((r) => r[1] === "mp").length} mp role(s) carry a parliamentary group`,
  );

  // Persist the review queue (plan §3 tier 3, aggressive-merge holding area). Map each
  // ambiguous group's mentions to the persons they landed in; a group is real only if it
  // spans >=2 DISTINCT persons (mentions that actually merged, or dropped tr mentions,
  // aren't ambiguous). group_key is a deterministic hash of the sorted member slugs, so a
  // re-run addresses the same group. NOTHING is merged here — each person stays active.
  const reviewRows: unknown[][] = [];
  const reviewSeen = new Set<string>();
  const reviewGroups = new Set<string>();
  for (const rc of reviews) {
    const pids = [
      ...new Set(
        rc.memberIds
          .map((id) => mentionToPid.get(id))
          .filter((p): p is number => p !== undefined),
      ),
    ];
    if (pids.length < 2) continue;
    const slugs = pids.map((p) => built[p - 1].slug).sort();
    const groupKey = `${kebab(rc.blockKey.replace("\t", "-"))}-${hash6(slugs.join("|"))}`;
    const namesake = Math.max(...pids.map((p) => built[p - 1].namesake));
    reviewGroups.add(groupKey);
    for (const p of pids) {
      const rk = `${groupKey}\t${p}`;
      if (reviewSeen.has(rk)) continue;
      reviewSeen.add(rk);
      reviewRows.push([groupKey, p, rc.blockKey, namesake, rc.reason]);
    }
  }

  let bridgeBRoles = 0;
  let tierVPersons = 0;
  let aliasesInserted = 0;
  await withTx(async (c) => {
    // Rebuild only the derived tables. DELETE, not TRUNCATE … CASCADE: five tables carry
    // an FK to person and they do NOT want the same treatment. person_role / person_alias
    // / person_review_candidate / person_link_evidence are ON DELETE CASCADE — derived,
    // rebuilt below. But `declaration` is ON DELETE SET NULL on purpose: the filings are
    // an INGESTED corpus that outlives any one resolve, and phase 2 of
    // load_declarations_pg re-attaches person_id afterwards. TRUNCATE ignores per-FK
    // delete actions and truncates every referencing table outright, so it wiped the whole
    // declaration tree (declaration + its four ON DELETE CASCADE children) on every run —
    // silently, because phase 2 then reports "filled 0; 0/0 still NULL" and the wealth
    // matview refreshes to 0 rows, both of which read like success. DELETE honours SET
    // NULL. person_link_override is human-authored (fold-keyed, no FK) and survives either
    // way. The person_id sequence is re-set by the setval at the end of this tx.
    await c.query(`DELETE FROM person`);
    await copyRows(
      c,
      "person",
      [
        "person_id",
        "display_name",
        "given_fold",
        "patronymic_fold",
        "family_fold",
        "name_parts",
        "slug",
        "is_public_figure",
        "namesake_risk",
        "status",
      ],
      personRows,
    );
    await copyRows(
      c,
      "person_role",
      [
        "person_id",
        "source",
        "ref",
        "role",
        "party",
        "place_kind",
        "place_code",
        "place_raw",
        "start_date",
        "end_date",
        "date_basis",
        "confidence",
        // ⚠️ BOTH MUST STAY IN THIS LIST. person_role is DELETEd and re-COPYd every run, so a
        // column dropped from here comes back NULL for every row with nothing failing — the
        // date_basis failure class 081 documents. Worse here, because `date_basis` at least
        // has 081's backfill to carry a warm database across the gap and this has none by
        // design (the corpus vintage is unrecoverable), so the value would simply be gone.
        // `resolve_persons_bridge_columns.test.ts` asserts this list statically — no
        // Postgres, so it is the one gate in this family that runs in CI.
        "bridge",
        "bridge_footprint",
        "source_row",
      ],
      roleRows,
    );
    // person_alias is keyed on (person_id, alias_fold, source) where alias_fold
    // is GENERATED from translit_bg_latin(alias_raw). One person can hold
    // several officials slugs — slugify() folds in the institution, so a
    // minister who moves ministries gets one slug per posting — and the
    // ten-year officials backfill made that ordinary rather than rare. Those
    // rows carry the same name for the same person and source, so they collide
    // on the fold. Dedupe through a staging table using the same PG function
    // rather than approximating the transliteration in JS.
    await c.query(
      `CREATE TEMP TABLE tmp_person_alias (
         person_id bigint NOT NULL,
         alias_raw text   NOT NULL,
         source    text   NOT NULL
       ) ON COMMIT DROP`,
    );
    await copyRows(
      c,
      "tmp_person_alias",
      ["person_id", "alias_raw", "source"],
      aliasRows,
    );
    const aliasIns = await c.query(
      `INSERT INTO person_alias (person_id, alias_raw, source)
       SELECT DISTINCT ON (person_id, translit_bg_latin(alias_raw), source)
              person_id, alias_raw, source
         FROM tmp_person_alias
        ORDER BY person_id, translit_bg_latin(alias_raw), source, alias_raw`,
    );
    aliasesInserted = aliasIns.rowCount ?? 0;
    await copyRows(
      c,
      "person_review_candidate",
      ["group_key", "person_id", "block_key", "namesake_risk", "reason"],
      reviewRows,
    );

    // Bridge B (name-based TR discovery). A public person with a globally-unique 3-part
    // name whose full-name fold matches a TR officer/owner is unambiguously that person —
    // Tier-2 (unique fold), name-independent of any block co-collision. Discovers the TR
    // footprint BEYOND Bridge A's curated links. Attaches the person's WHOLE small footprint
    // (all companies under the fold), not just a single-company name:
    //   • the fold maps to exactly ONE known person (NOT EXISTS a second person on it) — a
    //     direct people-uniqueness guard that supersedes the old namesake_risk<=1 proxy
    //     (officer_name_counts.company_count), which conflated one person's multiple companies
    //     with distinct namesakes and so capped a real footprint at a single company; and
    //   • that footprint is ≤ FOOTPRINT_CAP companies — small enough that a globally-unique
    //     3-part name across a handful of firms is that one person, not colliding owners.
    // The residual risk (a 3-part name shared with an unrelated private owner) is now bounded
    // by THREE things, and the third replaced a claim that was never true: this comment used to
    // say the risk was "carried by the name-match caveat shown on the person page", but that
    // caveat is gated on `isPublicFigure === false` while this bridge only ever fires for
    // public figures — the two populations are disjoint by construction, so it had never
    // rendered on a single Bridge-B page and could not.
    //
    // What actually bounds it: the FOOTPRINT_CAP; the registry-uniqueness guard in
    // BRIDGE_B_CTE, which refuses a fold the Commerce Registry says is several people (or has
    // never seen); and the per-company `linkBasis` 082 now emits, which marks every one of
    // these companies as name-matched on the page itself.
    //
    // Runs in SQL (the folds live in PG); ON CONFLICT dedups against Bridge-A rows on the same
    // (person, company, role).
    // The eligibility + footprint CTEs live in ./bridgeB.ts — shared with the data test
    // that asserts both guards still exclude somebody, so the rule cannot be enforced in
    // one place and measured in another.
    //
    // ⚠️ SET-BASED, AND MATERIALIZED. The obvious spelling of this — a correlated
    // `(SELECT count(DISTINCT uic) … WHERE name_fold = e.name_fold) BETWEEN 1 AND $1`
    // per eligible person — ran for 19-20 MINUTES and dominated the whole resolve. The
    // aggregate was never the problem; the PLAN was. Postgres inlined both CTEs, split
    // `BETWEEN` into two independent SubPlans (so the footprint was counted TWICE per
    // person), hoisted the uniqueness anti-join ABOVE them (so it counted folds it was
    // about to discard), and — the actual cost — estimated ONE surviving row where there
    // are 17,415, then picked a Nested Loop whose INNER side was a full 1.34M-row Seq
    // Scan of tr_person_roles, re-executed once per capped person.
    //
    // Joining once into `hits` and aggregating that set instead makes the whole thing
    // index- and hash-driven. Measured 2026-08-11 on the local corpus (131,677 person /
    // 1,340,793 tr_person_roles): 53,743 eligible, 17,415 within the cap, 44,087 rows
    // emitted, 0.35 s and 221k buffers.
    //
    // MATERIALIZED is what KEEPS it. The row estimate is still wrong — the anti-join
    // reports rows=1 — so without the optimisation barrier the planner is free to
    // re-inline and rediscover exactly the plan above. The barrier is what makes the bad
    // estimate harmless rather than catastrophic.
    const unlinks = loadCompanyUnlinks();
    const unlinkRefs = unlinks.map((u) => u.ref);
    // A ref that names nobody is a typo or a re-keyed mention, and ignoring it would
    // republish the very link an operator refused. Fatal, like an unmatched ref-merge.
    const { rows: deadUnlinks } = await c.query<{ ref: string }>(
      `SELECT u.ref FROM unnest($1::text[]) AS u(ref)
        WHERE NOT EXISTS (SELECT 1 FROM person_role r WHERE r.ref = u.ref)`,
      [unlinkRefs],
    );
    if (deadUnlinks.length)
      throw new Error(
        `companyUnlinks ref(s) match no person: ${deadUnlinks.map((r) => r.ref).join(", ")}`,
      );
    const bridgeB = await c.query(
      `WITH ${BRIDGE_B_CTE}
       INSERT INTO person_role (person_id, source, ref, role, confidence,
                                bridge, bridge_footprint)
       SELECT DISTINCT h.person_id,
              CASE WHEN h.role IN ('ngo_board','ngo_representative') THEN 'ngo' ELSE 'tr' END,
              h.uic, h.role, 'high',
              -- The licence, recorded WITH the row it licenses. f.n_uic is the number the
              -- cap was actually compared against in THIS run — over tr_person_roles, which
              -- is the table the hits CTE joins; Tier V's is over tr_officers. Storing it is
              -- what turns "has this decayed?" into a subtraction against the current count
              -- instead of a re-derivation over seven independently-reloaded tables.
              'B', f.n_uic
         FROM hits h
         JOIN footprint f ON f.person_id = h.person_id
        WHERE f.n_uic <= $1
          AND ${NOT_UNLINKED_SQL}
       ON CONFLICT (person_id, source, ref, role) DO NOTHING`,
      [FOOTPRINT_CAP, unlinkRefs, unlinks.map((u) => u.eik)],
    );
    bridgeBRoles = bridgeB.rowCount ?? 0;

    await c.query(
      `SELECT setval(pg_get_serial_sequence('person','person_id'), (SELECT COALESCE(max(person_id),1) FROM person))`,
    );

    // ── TIER-V: money-linked private owners (S4) ────────────────────────────────────────────
    // Mint a person for each VERIFIED name-fold private owner — a person-shaped (exactly 3
    // all-letter folded tokens, no company legal-form word), ≤5-firm, money-linked (contracts ∪
    // subsidies ∪ funds) Commerce-Registry owner whose fold is NOT already a person. These are
    // ADDITIVE and PRIVATE: is_public_figure stays FALSE (never a public /person page by default)
    // and identity_confidence='verified' (a strong but NAME-only identity). Runs AFTER the public
    // COPY + setval, so the sequence assigns fresh ids and the public set is byte-identical — the
    // reconciliation summary below still counts only the public personRows. The 3-token/no-suffix
    // gate is the SAME one 120's name-fold browse arm uses; the ≤5-firm cap is Bridge B's
    // FOOTPRINT_CAP (a fold shared by several owners sums past 5 and is excluded, so this is a
    // one-owner-per-fold proxy). Consumers: 120 places them in the tier-V частен-сектор slice via
    // is_public_figure=false; 082 serves them on /person via the identity_confidence='verified'
    // gate; person_search folds them into its V (money) tier by real slug.
    await c.query(
      // `n_uic` is the fold's distinct-company count over tr_officers — the number the
      // HAVING below compares against FOOTPRINT_CAP. Carried through to person_role.bridge_
      // footprint so the licence records what was measured rather than leaving a later
      // reader to re-measure it against a corpus that has since moved.
      // n_uic is NOT NULL because 081's CHECK cannot catch its absence: the footprint
      // constraint is `bridge_footprint IS NULL OR (…)`, so ('V', NULL) — a licence with no
      // measurement — is accepted (verified by insert). The column that can refuse it is
      // this one, at the point the number is produced.
      `CREATE TEMP TABLE tmp_tierv (name_fold text PRIMARY KEY, name text,
                                    n_uic int NOT NULL)
         ON COMMIT DROP`,
    );
    await c.query(
      `INSERT INTO tmp_tierv (name_fold, name, n_uic)
       WITH money_eik AS (
         SELECT eik, sum(eur) AS eur FROM (${MONEY_ROWS_SQL}) x
          WHERE eur IS NOT NULL GROUP BY eik
       )
       -- LEFT JOIN + bool_or(money): the fold must be money-linked, but the ≤5 cap is on TOTAL
       -- firms (matching 120's browse companies_n ≤ 5 = the verified subset), NOT just the
       -- money-linked ones — a person with 3 money firms and 20 dormant ones is not "verified".
       SELECT o.name_fold, min(o.name), count(DISTINCT o.uic)
         FROM tr_officers o
         LEFT JOIN money_eik m ON m.eik = o.uic
        WHERE o.name_fold NOT IN (SELECT name_fold FROM person WHERE name_fold IS NOT NULL)
          AND o.name_fold ~ '^[a-z]+ [a-z]+ [a-z]+$'
          AND o.name_fold !~ '(^| )(eood|ood|ad|ead|et|dzzd|kd|sd|zad|ndp|zzd)( |$)'
        GROUP BY o.name_fold
       HAVING bool_or(m.eik IS NOT NULL) AND count(DISTINCT o.uic) <= 5`,
    );
    const tierVIns = await c.query(
      `INSERT INTO person (display_name, given_fold, patronymic_fold, family_fold,
                           name_parts, slug, is_public_figure, namesake_risk, status,
                           identity_confidence, fold_people_n)
       SELECT v.name,
              split_part(v.name_fold,' ',1), split_part(v.name_fold,' ',2),
              split_part(v.name_fold,' ',3),
              3,
              replace(v.name_fold,' ','-') || '-' || substr(md5(v.name_fold),1,6),
              false, 0, 'active',
              -- 'shared_name' when the REGISTRY itself records several people under this fold
              -- (tr-attribution-basis-v1 §2.6). These people are KEPT and labelled rather than
              -- excluded: this table is rebuilt from scratch every resolve, so dropping them
              -- would delete ~4.5k person rows and orphan their /person URLs with no valid
              -- redirect target — the magistrate-roster 404 class. A NULL count is UNMEASURED,
              -- not "one person", so it stays 'verified' and the page says only that the
              -- identity is a name match.
              CASE WHEN f.people_n > 1 THEN 'shared_name' ELSE 'verified' END,
              f.people_n
         FROM tmp_tierv v
         LEFT JOIN tr_name_fold_people f ON f.name_fold = v.name_fold
       -- DEFEND THE SLUG. The slug shape (kebab(fold)+'-'+md5[:6]) is the SAME family as
       -- officialSlug()/the public name-hash path, and NOT IN person guards the FOLD, not the
       -- SLUG — a Tier-V fold genuinely absent from person can still land on an existing public/
       -- official slug (different transliterator + a 6-hex coincidence, birthday-style over ~53k
       -- mints). person.slug is UNIQUE, so without this ONE collision aborts the whole multi-hour
       -- rebuild. DO NOTHING skips just that fold (it stays a name-fold browse row); the role
       -- INSERT below joins on name_fold + identity_confidence='verified', so a skipped fold gets
       -- no person and therefore no orphan role.
       ON CONFLICT (slug) DO NOTHING`,
    );
    tierVPersons = tierVIns.rowCount ?? 0;

    // Carry the registry's people-count onto EVERY person, not just the Tier-V mint above.
    //
    // Set-based rather than threaded through the COPY: personRows is built in JS long before
    // this transaction, so the alternative is holding all 456k folds in memory to decorate it.
    //
    // ⚠️ THIS IS THE COLUMN THAT GOES SILENTLY NULL. `person` is DELETEd and rebuilt every
    // run, so if this statement is ever dropped the column comes back NULL for everybody, the
    // profile card and the /persons chip both fall back to the weaker "not verified" wording,
    // and NOTHING errors — the `date_basis` failure class 081 documents at length.
    // tr_name_fold_people.data.test.ts asserts the population directly for that reason, and it
    // asserts it BEFORE the shared_name check, which would otherwise pass over an empty set.
    const stamped = await c.query(
      `UPDATE person p SET fold_people_n = f.people_n
         FROM tr_name_fold_people f
        WHERE f.name_fold = p.name_fold
          AND p.fold_people_n IS DISTINCT FROM f.people_n`,
    );
    console.log(
      `  fold_people_n stamped on ${(stamped.rowCount ?? 0).toLocaleString()} persons`,
    );
    // Attach every company of each minted owner. Joined back through the shared fold; confidence
    // 'high' so 120's roles CTE (confidence IN exact_id/high/manual) surfaces them. tr_person_roles
    // is the full-history officer/owner table (same fold as tr_officers).
    await c.query(
      `INSERT INTO person_role (person_id, source, ref, role, confidence,
                                bridge, bridge_footprint)
       SELECT DISTINCT p.person_id, 'tr', t.uic, t.role, 'high',
              -- ⚠️ v.n_uic IS OVER tr_officers, NOT over the tr_person_roles this INSERT
              -- joins — because the tr_officers count is what the mint's HAVING actually
              -- capped. Storing the join's own count instead would record a number no cap
              -- was ever compared against. The two tables agree on all 68,662 Tier-V folds
              -- today, which is exactly why getting it wrong would be invisible.
              --
              -- The ON CONFLICT precedence that protects 'A' from Bridge B is STRUCTURALLY
              -- VACUOUS here and should not be read as doing work: Tier-V people are minted
              -- AFTER the public COPY, so their person_ids cannot collide with it. What DOES
              -- happen — 1,090 of them hold a role at an EIK that is in the curated set — is
              -- correct as 'V': that register linked the company to a DIFFERENT person, so
              -- this attachment rests on the fold and must say so.
              'V', v.n_uic
         FROM person p
         JOIN tmp_tierv v ON v.name_fold = p.name_fold
         JOIN tr_person_roles t ON t.name_fold = v.name_fold
        -- BOTH Tier-V identities. This predicate is an ON-CONFLICT orphan guard (it pairs
        -- with the slug-collision DO NOTHING above, so a fold that failed to mint a person
        -- gets no roles), and introducing 'shared_name' quietly gave it a second job it was
        -- never meant to have: left at = 'verified' it withheld every company from the 4,407
        -- people the label is FOR — 20,479 roles, 12,576 companies and €12.90bn, published at
        -- zero. Worse than a wrong number, it is the decision inverted: §2.6 chose to KEEP
        -- these people and label them, and an empty profile is a deletion with extra steps.
        -- The list is imported rather than spelled here because the licensing GATE
        -- (person_resolve.data.test.ts) reads the same one: its hand-written copy stayed at
        -- 'verified' and turned 20,399 deliberate attachments into "unlicensed roles".
        WHERE p.identity_confidence IN (${TIER_V_SERVED_IDENTITIES_SQL})
       ON CONFLICT (person_id, source, ref, role) DO NOTHING`,
    );
    // Re-anchor the sequence past the just-minted ids.
    await c.query(
      `SELECT setval(pg_get_serial_sequence('person','person_id'), (SELECT COALESCE(max(person_id),1) FROM person))`,
    );
  });

  // Refresh planner statistics on the just-rebuilt tables. A TRUNCATE+COPY leaves stats
  // stale until autovacuum's autoanalyze catches up (minutes to hours later on Cloud SQL),
  // and in that window person-serving queries pick bad plans — person_connections ran at
  // ~2.5s instead of ~0.25s on a freshly re-resolved prod DB. ANALYZE here so the layer is
  // fast the moment the rebuild finishes.
  // The licence mix, because "the resolve ran" and "the resolve recorded a licence" are
  // different facts and only the second is checkable later. A run that stamped nothing is
  // otherwise indistinguishable from a healthy one until the next gate.
  const mix = await allRows<{ bridge: string | null; n: string }>(
    `SELECT bridge, count(*)::text n FROM person_role
      WHERE source IN ('tr', 'ngo') GROUP BY bridge ORDER BY bridge NULLS LAST`,
  );
  console.log(
    `  tr/ngo licences: ${mix
      .map((r) => `${r.bridge ?? "UNLICENSED"}=${Number(r.n).toLocaleString()}`)
      .join(", ")}`,
  );

  await exec("ANALYZE person");
  await exec("ANALYZE person_role");
  await exec("ANALYZE person_alias");

  // Collapse redirect chains — AFTER the rebuild above, never before it.
  //
  // A retirement this run produced can land on a slug an EARLIER run already
  // pointed somebody at (A→B written then, B→C now), leaving that older row as a
  // 301 into a 404. The lock diff cannot see it: it only knows the pairs it just
  // computed. So the sweep has to run against the whole table.
  //
  // ⚠️ Placement is load-bearing. This reads `person` to decide what is live, and
  // `person` is not rebuilt until the transaction above commits — the same trap
  // this file documents for the orphaned-dead-slug warning. Called any earlier it
  // sees the PREVIOUS run's people and reports "0 re-pointed" while the gate
  // fails; measured exactly that way before it was moved here.
  await collapseSlugRedirectChainsVerbose();

  // NB: do NOT refresh declaration_stake_company (096) or person_cohort_wealth (097) here.
  // This run's `DELETE FROM person` nulls declaration.person_id table-wide (ON DELETE SET
  // NULL), and both matviews depend on that column (096 directly, 097 via person_wealth_year)
  // — so a refresh at THIS point rebuilds them from all-NULL joins to EMPTY. They are
  // correctly (re)built by the separate `load_declarations_pg --resolve` step, the only one
  // that re-attaches declaration.person_id. See docs/plans/persons-audit-gaps-v1.md (B1/B2).

  const ovCount =
    overrides.merges.length +
    overrides.refMerges.length +
    overrides.foldSplits.length +
    overrides.refSplits.size;
  const summary =
    `${personRows.length} persons, ${roleRows.length} roles (+${bridgeBRoles} tr bridge-B), ` +
    `+${tierVPersons} tier-V private owners minted; ` +
    `${regKeyed} mention(s) keyed by the register person id (${aliased} aliased to an MP id); ` +
    `${aliasesInserted} aliases (${aliasRows.length - aliasesInserted} dup folds collapsed); ` +
    `${reviewGroups.size} review group(s) over ${reviewRows.length} person(s); ` +
    `${retiredSlugCount} slug(s) retired to a redirect; ` +
    // Always printed, including the healthy 0 — the number this guard exists to surface
    // must not be indistinguishable from "not measured" when it is fine.
    `${orphanedDeadSlugs.length} dead slug(s) with no redirect; ` +
    `${ovCount} human override(s) applied ` +
    `(${overrides.merges.length} fold-merge, ${overrides.refMerges.length} ref-merge, ` +
    `${overrides.foldSplits.length} fold-split, ${overrides.refSplits.size} ref-split)`;
  console.log(`  ${summary}`);

  // Stamp the marker /process-watch-report compares against, from the run
  // itself rather than from a step an operator has to remember. The person
  // layer is a pure re-derivation downstream of every people source, so
  // whenever one of those changes the orchestrator queues `update-persons` —
  // and with no marker under that name it queued it forever, on every run.
  //
  // Guarded on a non-empty result: the rebuild TRUNCATEs first, so a run
  // against upstreams that were never loaded (fresh clone, wrong DATABASE_URL)
  // resolves zero rows. Stamping that would tell the orchestrator the layer is
  // current and make it skip the layer SILENTLY — the mirror of the bug this
  // marker exists to fix, and the harder one to notice.
  //
  // The marker records THIS re-derivation. The skill also runs
  // `db:load:person-elections:pg` afterwards; that loader is a separate step
  // and the summary says so rather than implying it ran.
  if (skipStamp) {
    // nothing to record — cloud publish or scratch run
  } else if (personRows.length === 0) {
    console.warn(
      "  0 persons resolved — marker NOT stamped; the upstream tables look empty",
    );
  } else {
    writeIngestState(INGEST_SKILL, {
      summary: `db:resolve:persons: ${summary}. person-elections load runs separately.`,
    });
    // The person_* tables are Postgres-only and write nothing under data/, so
    // the orchestrator's `git diff --stat data/` gate never sees this layer.
    // Self-report, the way every other PG-migrated dataset does.
    //
    // `dedupeSameDay` rather than `dedupeKey` because a full re-derivation of the
    // person layer has no data day to key on — it legitimately recurs on every
    // run. That is safe HERE only because the `:cloud` twin passes `--no-stamp`,
    // so the publish never reaches this branch; appendDataChange now refuses a
    // serving-database append too, which is the belt to that brace. Keep
    // `--no-stamp`: it also suppresses writeIngestState above, which the central
    // guard does not cover.
    appendDataChange({
      skill: INGEST_SKILL,
      summary: `Профилите на публичните лица преизчислени — ${personRows.length.toLocaleString("bg-BG")} лица, ${roleRows.length.toLocaleString("bg-BG")} длъжности`,
      source: "Регистър на лицата (обединена самоличност)",
      dedupeSameDay: true,
    });
  }
  // Last, after every write above committed: a failed run leaves the previous mark,
  // which no longer matches, so the next run resolves again. An empty result is not
  // recorded (see the stamp guard above for why that state must not look current).
  if (personRows.length > 0)
    await withClient((c) => writeMark(c, RESOLVE_MARK, fingerprint));
  await end();
}

// Direct-run entry point. Guarded so importing this module (e.g. from a unit
// test, for the exported pure helpers) does not kick off the full resolve.
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
