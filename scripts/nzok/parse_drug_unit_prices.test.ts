// Unit tests for the Справка 5 parser. The 06.2026 layout prepended a „РЗОК"
// column; positional reads then shifted every field by one and published garbage.

import { test } from "vitest";
import assert from "node:assert/strict";
import * as xlsx from "xlsx";
import { nationalNoByCode, parseSpravka5 } from "./parse_drug_unit_prices";

const HEADER = [
  "РЦЗ",
  "Наименование на леч.заведение",
  "ATC код",
  "Международно непатентно наименование (INN)",
  "Национален №",
  "НЗОК код",
  "Търговско наименование",
  "Лекарствена форма",
  "Колич. на лекарственото в-во",
  "Брой в опаковка",
  "МКБ код",
  "Наименование на заболяването",
  "Брой на ЗОЛ-броени за периода",
  "Опаковки",
  "Реимбурсна сума",
];
const ROW = [
  "0103211015",
  "МБАЛ Пулс АД",
  "B03XA02",
  "DARBEPOETIN ALFA",
  3462,
  "BH057",
  "Aranesp",
  "SOLUTION FOR INJECTION",
  "300 mcg/0,6 ml",
  "1",
  "C50.4",
  "Горен външен квадрант на млечната жлеза",
  2,
  3,
  651.6,
];

const workbook = (header: unknown[], ...rows: unknown[][]): Buffer => {
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(
    wb,
    xlsx.utils.aoa_to_sheet([["РАЗХОДИ И БРОЙ БОЛНИ"], header, ...rows]),
    "06.2026",
  );
  return xlsx.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
};

test("reads the original layout", () => {
  const { period, rows } = parseSpravka5(workbook(HEADER, ROW));
  assert.equal(period, "06.2026");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].regNo, "0103211015");
  assert.equal(rows[0].atc, "B03XA02");
  assert.equal(rows[0].nationalNo, "3462");
  assert.equal(rows[0].packSize, 1);
  assert.equal(rows[0].patients, 2);
  assert.equal(rows[0].packs, 3);
  assert.equal(rows[0].amount, 651.6);
});

test("a prepended РЗОК column does not shift the fields", () => {
  assert.deepEqual(
    parseSpravka5(workbook(["РЗОК", ...HEADER], ["Благоевград", ...ROW])).rows,
    parseSpravka5(workbook(HEADER, ROW)).rows,
  );
});

test("throws, naming the column, when a header is missing", () => {
  const header = HEADER.map((h) => (h === "Опаковки" ? "Брой опак." : h));
  assert.throws(() => parseSpravka5(workbook(header, ROW)), /Опаковки/);
});

test("skips rows with a blank РЦЗ or no amount", () => {
  const total = ["", ...ROW.slice(1)];
  const noAmount = [...ROW.slice(0, 14), "—"];
  assert.equal(
    parseSpravka5(workbook(HEADER, ROW, total, noAmount)).rows.length,
    1,
  );
});

test("accepts an unlabelled Национален № column beside НЗОК код (01.2026)", () => {
  const header = HEADER.map((h) => (h === "Национален №" ? null : h));
  assert.equal(parseSpravka5(workbook(header, ROW)).rows[0].nationalNo, "3462");
});

test("throws when Национален № is absent rather than unlabelled", () => {
  const drop = (r: unknown[]) => r.filter((_, i) => i !== 4);
  assert.throws(
    () => parseSpravka5(workbook(drop(HEADER), drop(ROW))),
    /Национален №/,
  );
});

test("skips a leading lookup sheet (01.2025)", () => {
  const wb = xlsx.read(workbook(HEADER, ROW), { type: "buffer" });
  xlsx.utils.book_append_sheet(
    wb,
    xlsx.utils.aoa_to_sheet([["lookup"], ["МКБ код", "Наименование"]]),
    "Sheet1",
  );
  wb.SheetNames.reverse();
  const buf = xlsx.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const { period, rows } = parseSpravka5(buf);
  assert.equal(period, "06.2026");
  assert.equal(rows.length, 1);
});

test("nationalNoByCode learns a code's number and refuses an ambiguous one", () => {
  const map = nationalNoByCode([
    { nzokCode: "LH619", nationalNo: "" },
    { nzokCode: "LH619", nationalNo: "47299" },
    { nzokCode: "LH001", nationalNo: "1" },
    { nzokCode: "LH001", nationalNo: "2" },
    { nzokCode: "LH001", nationalNo: "1" },
    { nzokCode: "LH002", nationalNo: "" },
    { nzokCode: "", nationalNo: "3" },
  ]);
  assert.deepEqual([...map], [["LH619", "47299"]]);
});
