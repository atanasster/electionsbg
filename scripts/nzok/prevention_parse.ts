// Pure parser for the НЗОК prevention breakdown — see write_prevention.ts for
// the source, the caching and why the budget LAW cannot answer this question.
//
// The input is the annual narrative report „Годишен отчет за изпълнението на
// бюджета на НЗОК" — a Word 97 .doc whose Cyrillic text is stored as UTF-16LE.
// The figures are read from fixed SENTENCES in the ПИМП / СИМП chapters (the
// report's own wording, stable across 2023 and 2024), never from the latest or
// largest number on the page. Every pattern must match or the year is refused:
// a missing line would silently shrink the prevention total, which reads as
// „касата харчи по-малко за профилактика" — a false finding.

import { toEur } from "../../src/lib/currency";
import type {
  NzokPreventionItem,
  NzokPreventionItemId,
  NzokPreventionYear,
} from "../../src/data/budget/types";

// Built from escaped strings so no literal NBSP / typographic quote sits in the
// source (no-irregular-whitespace, and invisible in review).
const QUOTES = new RegExp('[\\u201c\\u201d\\u201e"\\u00ab\\u00bb]', "g");
const NON_TEXT = new RegExp(
  "[^\\u0400-\\u04FF0-9A-Za-z.,;:()%\\-\\u2013/\\u2116 \\u00a0]",
  "g",
);
const NBSP = new RegExp("\\u00a0", "g");

/** Decode a Word 97 binary into one normalised line of text: UTF-16LE, every
 *  quote dropped (the report mixes „ “ ” and plain "), non-text bytes to
 *  spaces, NBSP folded, whitespace collapsed. */
export const decodeDocText = (buf: Buffer): string =>
  buf
    .toString("utf16le")
    .replace(QUOTES, "")
    .replace(NON_TEXT, " ")
    .replace(NBSP, " ")
    .replace(/\s+/g, " ");

// A Bulgarian-formatted figure: space-grouped thousands, comma decimals.
const N = String.raw`(\d{1,3}(?: \d{3})*(?:,\d+)?)`;

/** "8 020 567,2" → 8020567.2 */
export const parseBgNumber = (s: string): number => {
  const v = Number(s.replace(/ /g, "").replace(",", "."));
  if (!Number.isFinite(v)) throw new Error(`not a number: ${s}`);
  return v;
};

interface Field {
  re: RegExp;
  /** Absent before the year it was introduced (the coverage bonus, 2024). */
  optional?: boolean;
}

const FIELDS = {
  // The FIRST „Към 31.12 … трансфер към ведомствени болници … от годишния
  // план" is the health-insurance-payments total; later ones are sub-lines.
  total: {
    re: new RegExp(
      String.raw`Към 31\.12\.\d{4} г\. са изплатени ${N} хил\. лв\. \(в т\.ч\. [\d ,]+ хил\. лв\. трансфер към ведомствени болници\) или [\d,]+ ?% от годишния план`,
    ),
  },
  primaryCare: {
    re: new RegExp(String.raw`за ПИМП са изплатени ${N} хил\. лв`),
  },
  primaryCareSharePct: {
    re: /за ПИМП са изплатени [\d ,]+ хил\. лв\.,? (?:което представлява |или )([\d,]+) ?% от всички/,
  },
  hospital: {
    re: new RegExp(String.raw`[Зз]а БМП са изплатени ${N} хил\. лв`),
  },
  child: {
    re: new RegExp(
      String.raw`Заплатените средства по програма Детско здравеопазване ?възлизат на ${N} хил`,
    ),
  },
  childImmunisations: {
    re: new RegExp(
      String.raw`задължителни имунизации и реимунизации през \d{4} г\. са заплатени ${N} хил`,
    ),
  },
  maternalGp: {
    re: new RegExp(
      String.raw`Майчино здравеопазване ?През отчетния период заплатените средства по програмата възлизат на ${N} хил`,
    ),
  },
  adultCheckups: {
    re: new RegExp(
      String.raw`Профилактични прегледи на лица над 18 години ?През отчетния период са заплатени общо ${N} хил`,
    ),
  },
  adultImmunisations: {
    re: new RegExp(
      String.raw`имунизации на лица над 18-годишна възраст[^.]{0,120}?са заплатени ${N} хил`,
    ),
  },
  coverageBonus: {
    re: new RegExp(String.raw`Заплатените средства по чл\. ?182а е ${N} хил`),
    optional: true,
  },
  dispensaryGp: {
    re: new RegExp(
      String.raw`за диспансерно наблюдение са заплатени общо ${N} хил`,
    ),
  },
  childSpecialist: {
    re: new RegExp(
      String.raw`профилактични прегледи на ЗОЛ до 18 г\. по програма Детско здравеопазване ?възлизат на ${N} хил`,
    ),
  },
  maternalSpecialist: {
    re: new RegExp(
      String.raw`профилактични прегледи по програма Майчино здравеопазване ?възлизат общо на ${N} хил`,
    ),
  },
  dispensarySpecialist: {
    re: new RegExp(
      String.raw`специализираните прегледи по диспансерно наблюдение на ЗОЛ с едно и повече заболявания възлизат общо на ${N} хил`,
    ),
  },
} satisfies Record<string, Field>;

type FieldKey = keyof typeof FIELDS;

/** thousand BGN → whole euros */
const kBgnToEur = (k: number): number => Math.round(toEur(k * 1000, "BGN")!);

export const parsePreventionReport = (
  text: string,
  year: number,
  reportUrl: string,
): NzokPreventionYear => {
  const got = {} as Record<FieldKey, number | null>;
  const missing: string[] = [];
  for (const [key, f] of Object.entries(FIELDS) as [FieldKey, Field][]) {
    const m = f.re.exec(text);
    if (m) got[key] = parseBgNumber(m[1]);
    else {
      got[key] = null;
      if (!f.optional) missing.push(key);
    }
  }
  if (missing.length)
    throw new Error(
      `${year}: report sentences not found for ${missing.join(", ")} — the wording changed; extend the patterns in prevention_parse.ts rather than dropping a line`,
    );
  const v = (k: FieldKey) => got[k] as number;

  // The denominator is the one figure every share on the tile hangs off, so it
  // is cross-checked against the report's own „X% от всички … плащания".
  const statedShare = v("primaryCareSharePct");
  const computedShare = (v("primaryCare") / v("total")) * 100;
  if (Math.abs(computedShare - statedShare) > 0.15)
    throw new Error(
      `${year}: ПИМП is ${computedShare.toFixed(2)}% of the parsed total but the report states ${statedShare}% — the total matched the wrong sentence`,
    );
  if (v("childImmunisations") >= v("child"))
    throw new Error(`${year}: child immunisations exceed the programme total`);
  if (v("hospital") >= v("total"))
    throw new Error(`${year}: hospital payments exceed the total`);

  const items: NzokPreventionItem[] = [];
  const push = (
    id: NzokPreventionItemId,
    group: NzokPreventionItem["group"],
    provider: NzokPreventionItem["provider"],
    k: number | null,
  ) => {
    if (k == null) return;
    items.push({
      id,
      group,
      provider,
      amountEur: kBgnToEur(k),
      sourceBgnThousand: k,
    });
  };
  push("adult_checkups", "prevention", "gp", v("adultCheckups"));
  // The children's programme total INCLUDES the mandatory immunisations; they
  // are split out so the vaccinations line can be read on its own.
  push(
    "child_programme",
    "prevention",
    "gp",
    Math.round((v("child") - v("childImmunisations")) * 10) / 10,
  );
  push("child_immunisations", "prevention", "gp", v("childImmunisations"));
  push("adult_immunisations", "prevention", "gp", v("adultImmunisations"));
  push("coverage_bonus", "prevention", "gp", got.coverageBonus);
  push("maternal_gp", "prevention", "gp", v("maternalGp"));
  push(
    "maternal_specialist",
    "prevention",
    "specialist",
    v("maternalSpecialist"),
  );
  push("child_specialist", "prevention", "specialist", v("childSpecialist"));
  push("dispensary_gp", "dispensary", "gp", v("dispensaryGp"));
  push(
    "dispensary_specialist",
    "dispensary",
    "specialist",
    v("dispensarySpecialist"),
  );

  const gpSum = items
    .filter((i) => i.provider === "gp")
    .reduce((s, i) => s + i.sourceBgnThousand, 0);
  if (gpSum >= v("primaryCare"))
    throw new Error(`${year}: GP prevention lines exceed all of ПИМП`);

  const sumEur = (g: NzokPreventionItem["group"]) =>
    items.filter((i) => i.group === g).reduce((s, i) => s + i.amountEur, 0);

  return {
    year,
    reportUrl,
    totalPaymentsEur: kBgnToEur(v("total")),
    hospitalEur: kBgnToEur(v("hospital")),
    primaryCareEur: kBgnToEur(v("primaryCare")),
    preventionEur: sumEur("prevention"),
    dispensaryEur: sumEur("dispensary"),
    items,
  };
};
