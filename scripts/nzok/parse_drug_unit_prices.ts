// Parser for НЗОК's "Справка 5" monthly antineoplastic/coagulopathy drug files
// (nhif.bg/bg/nzok/medicine/5). Each file is a legacy cp1251 .xls with one data sheet
// named for the period ("05.2026"): row 0 is the title, row 1 the header, data
// from row 2. ~18.8k rows for a recent month.
//
// The parser is intentionally currency-agnostic: it returns the NATIVE reimbursed
// amount (BGN through 2025, EUR from 2026) and leaves the EUR conversion to the
// writer, which knows the period year. This keeps the parser pure + unit-testable.
//
// xls MUST be read via `XLSX.read(buf, {type:"buffer", codepage:1251})` —
// `xlsx.readFile` is disabled in the bundled xlsx and these files are cp1251.

import * as xlsx from "xlsx";

/** One source row (facility × pack × МКБ code) with the native reimbursed sum. */
export interface DrugUnitPriceRow {
  /** РЦЗ — the 10-digit Рег.№ ЛЗ; joins hospital_eik.json 1:1. */
  regNo: string;
  facility: string;
  atc: string;
  inn: string;
  /** Национален № as a string ("" when the source leaves it blank/0). */
  nationalNo: string;
  nzokCode: string;
  tradeName: string;
  form: string;
  /** Колич. на лекарственото в-во (dose text, e.g. "300 mcg/0,6 ml"). */
  strength: string;
  /** Брой в опаковка — units per pack. */
  packSize: number;
  /** МКБ код — the case-mix denominator, present on every row. */
  icd: string;
  diagnosis: string;
  /** Брой на ЗОЛ-броени за периода — distinct insured persons. */
  patients: number;
  /** Опаковки — packs dispensed (can be fractional, e.g. 0.7). */
  packs: number;
  /** Реимбурсна сума — NATIVE currency (BGN ≤2025, EUR ≥2026). */
  amount: number;
}

/**
 * НЗОК код → Национален №, learned from every row that carries both. Until 05.2026
 * НЗОК left the national number blank on about half the packs and from 06.2026 it
 * fills it everywhere, so without this one pack splits into two identities. A code
 * seen with two different national numbers is omitted — never guessed.
 */
export const nationalNoByCode = (
  rows: Iterable<Pick<DrugUnitPriceRow, "nationalNo" | "nzokCode">>,
): Map<string, string> => {
  const byCode = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const { nationalNo, nzokCode } of rows) {
    if (!nationalNo || !nzokCode) continue;
    const prev = byCode.get(nzokCode);
    if (prev === undefined) byCode.set(nzokCode, nationalNo);
    else if (prev !== nationalNo) ambiguous.add(nzokCode);
  }
  for (const code of ambiguous) byCode.delete(code);
  return byCode;
};

// Columns are located by HEADER NAME, never by position: from 06.2026 НЗОК
// prepends a „РЗОК" column, and fixed indices then read every field one cell to the
// left — no error, just a hospital name in the ATC column and a pack count as the
// euro amount. A header we cannot find throws, so a renamed column stops the ingest.
const HEADERS = {
  regNo: "РЦЗ",
  facility: "Наименование на леч.заведение",
  atc: "ATC код",
  inn: "Международно непатентно наименование (INN)",
  nationalNo: "Национален №",
  nzokCode: "НЗОК код",
  tradeName: "Търговско наименование",
  form: "Лекарствена форма",
  strength: "Колич. на лекарственото в-во",
  packSize: "Брой в опаковка",
  icd: "МКБ код",
  diagnosis: "Наименование на заболяването",
  patients: "Брой на ЗОЛ-броени за периода",
  packs: "Опаковки",
  amount: "Реимбурсна сума",
} as const;

type Columns = Record<keyof typeof HEADERS, number>;

const normHeader = (v: unknown): string =>
  str(v).replace(/\s+/g, " ").toLowerCase();

const resolveColumns = (
  headerRow: unknown[] | undefined,
  sheetName: string,
): Columns => {
  const found = Array.from(headerRow ?? [], normHeader);
  const missing: string[] = [];
  const col = {} as Columns;
  for (const key of Object.keys(HEADERS) as (keyof typeof HEADERS)[]) {
    col[key] = found.indexOf(normHeader(HEADERS[key]));
  }
  // 01.2026 left the „Национален №" heading blank over a filled column. Accept that
  // only as an UNLABELLED cell immediately before „НЗОК код" — never as a guess.
  if (col.nationalNo < 0 && col.nzokCode > 0 && found[col.nzokCode - 1] === "")
    col.nationalNo = col.nzokCode - 1;
  for (const key of Object.keys(HEADERS) as (keyof typeof HEADERS)[])
    if (col[key] < 0) missing.push(HEADERS[key]);
  if (missing.length)
    throw new Error(
      `Справка 5 "${sheetName}": header column(s) not found: ${missing.join(", ")} — layout changed?`,
    );
  return col;
};

const str = (v: unknown): string => (v == null ? "" : String(v).trim());
// Cp1251 numbers usually parse via Number(); a stray decimal comma ("0,7") from a
// text-typed cell would otherwise NaN, so swallow the comma too.
const num = (v: unknown): number => {
  if (typeof v === "number") return v;
  const n = Number(str(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

/** Derive the file's period from the sheet name ("05.2026" monthly | "2025"
 *  annual), falling back to the "за периода … --DD.MM.YYYYг." span in the title
 *  row when the sheet is named something else. Returns "" if neither resolves. */
const derivePeriod = (
  sheetName: string,
  titleRow: unknown[] | undefined,
): string => {
  const s = sheetName.trim();
  if (/^\d{2}\.\d{4}$/.test(s) || /^\d{4}$/.test(s)) return s;
  const title = str(titleRow?.[0]);
  // "... --31.05.2026г." → the end date carries the month + year.
  const m = title.match(/--\s*\d{2}\.(\d{2})\.(\d{4})/);
  if (m) return `${m[1]}.${m[2]}`;
  return s;
};

/**
 * Parse a Справка 5 .xls buffer into its period + native-currency rows.
 * Rows with a non-finite reimbursed amount are dropped (the writer applies the
 * economic guards — non-positive packs / packSize / amount — where it computes
 * unit prices, so they stay visible there).
 */
export const parseSpravka5 = (
  buf: Buffer,
): { period: string; rows: DrugUnitPriceRow[] } => {
  const wb = xlsx.read(buf, { type: "buffer", codepage: 1251 });
  // 01.2025 opens with a diagnosis-lookup sheet, so take the sheet that carries the
  // „РЦЗ" header; with none, fall back to the first and let resolveColumns throw.
  const sheets = wb.SheetNames.map((name) => ({
    name,
    raw: xlsx.utils.sheet_to_json(wb.Sheets[name], {
      header: 1,
      defval: null,
    }) as unknown[][],
  }));
  const { name, raw } =
    sheets.find((s) =>
      s.raw[1]?.some((h) => normHeader(h) === normHeader(HEADERS.regNo)),
    ) ?? sheets[0];
  const period = derivePeriod(name, raw[0]);
  const COL = resolveColumns(raw[1], name);

  const rows: DrugUnitPriceRow[] = [];
  // Data starts at row 2 (0 title, 1 header).
  for (let i = 2; i < raw.length; i++) {
    const r = raw[i];
    if (!r) continue;
    const regNo = str(r[COL.regNo]);
    const amount = num(r[COL.amount]);
    // A blank РЦЗ or an unparseable amount is a footnote / stray total row, not a
    // dispensing record — skip it.
    if (!regNo || !Number.isFinite(amount)) continue;
    const natRaw = str(r[COL.nationalNo]);
    rows.push({
      regNo,
      facility: str(r[COL.facility]),
      atc: str(r[COL.atc]),
      inn: str(r[COL.inn]),
      // The source stores a blank Национален № as "" or 0 — normalize both to ""
      // so the writer's НЗОК-код fallback fires.
      nationalNo: natRaw === "0" ? "" : natRaw,
      nzokCode: str(r[COL.nzokCode]),
      tradeName: str(r[COL.tradeName]),
      form: str(r[COL.form]),
      strength: str(r[COL.strength]),
      packSize: num(r[COL.packSize]),
      icd: str(r[COL.icd]),
      diagnosis: str(r[COL.diagnosis]),
      patients: num(r[COL.patients]),
      packs: num(r[COL.packs]),
      amount,
    });
  }
  return { period, rows };
};
