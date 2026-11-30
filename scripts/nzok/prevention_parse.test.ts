import { describe, expect, it } from "vitest";
import {
  decodeDocText,
  parseBgNumber,
  parsePreventionReport,
} from "./prevention_parse";

// Sentences copied from the 2024 report (strategy.bg/download/1296943), already
// in decodeDocText's normalised form. Order and filler mirror the document.
const REPORT_2024 = [
  "Към 31.12.2024 г. са изплатени 8 020 567,2 хил. лв. (в т.ч. 191 160,3 хил. лв. трансфер към ведомствени болници) или 99,9% от годишния план за 2024 г.",
  "Към 31.12.2024 г. за ПИМП са изплатени 560 264 хил. лв., което представлява 7% от всички извършени през 2024 г. здравноосигурителни плащания.",
  "Заплатените средства по програма Детско здравеопазване възлизат на 61 430,8 хил. лв. и съставляват 11% от изразходваните средства за ПИМП.",
  "Като дейност по програма Детско здравеопазване за задължителни имунизации и реимунизации през 2024 г. са заплатени 10 791,6 хил. лв. за 703,9 хиляди поставени имунизации.",
  "Профилактично наблюдение по програма Майчино здравеопазване През отчетния период заплатените средства по програмата възлизат на 47,8 хил. лв.",
  "През отчетния период за диспансерно наблюдение са заплатени общо 145 044,9 хил. лв. или 25,9% от средствата за ПИМП.",
  "Профилактични прегледи на лица над 18 години През отчетния период са заплатени общо 96 985,8 хил. лв. или 25,9% от разходваните средства за ПИМП.",
  "През 2024 г. за 175,4 хиляди имунизации на лица над 18-годишна възраст съгласно Имунизационният календар на Република България, са заплатени 2 672,4 хил. лв.",
  "Заплатените средства по чл. 182а е 8 344 хил. лв.",
  "Извършените през 2024 г. здравноосигурителни плащания за профилактични прегледи на ЗОЛ до 18 г. по програма Детско здравеопазване възлизат на 1 329,2 хил. лв. за 43,7 хил. прегледа.",
  "Извършените през 2024 г. здравноосигурителни плащания за профилактични прегледи по програма Майчино здравеопазване възлизат общо на 6 343 хил. лв.",
  "Извършените през 2024 г. здравноосигурителни плащания за специализираните прегледи по диспансерно наблюдение на ЗОЛ с едно и повече заболявания възлизат общо на 15 715 хил. лв.",
  "Към 31.12.2024 г. за БМП са изплатени 3 912 994,8 хил. лв. (в т.ч. 152 456,5 хил. лв. трансфер за ведомствени болници)",
].join(" ");

const URL = "https://strategy.bg/download/1296943";

describe("parseBgNumber", () => {
  it("reads space-grouped thousands with comma decimals", () => {
    expect(parseBgNumber("8 020 567,2")).toBe(8020567.2);
    expect(parseBgNumber("47,8")).toBe(47.8);
    expect(parseBgNumber("8 344")).toBe(8344);
  });
});

describe("decodeDocText", () => {
  it("decodes UTF-16LE, drops quotes and folds NBSP", () => {
    const buf = Buffer.from("„Детско здравеопазване“\u0001 560 264", "utf16le");
    expect(decodeDocText(buf)).toBe("Детско здравеопазване 560 264");
  });
});

describe("parsePreventionReport", () => {
  const y = parsePreventionReport(REPORT_2024, 2024, URL);

  it("reproduces the 2024 totals worked by hand from the report", () => {
    expect(Math.round(y.preventionEur / 1e5) / 10).toBe(90.6);
    expect(Math.round(y.dispensaryEur / 1e5) / 10).toBe(82.2);
    expect(Math.round(y.totalPaymentsEur / 1e6)).toBe(4101);
    expect(Math.round(y.hospitalEur / 1e6)).toBe(2001);
  });

  it("splits the child immunisations out of the children's programme", () => {
    const by = Object.fromEntries(
      y.items.map((i) => [i.id, i.sourceBgnThousand]),
    );
    expect(by.child_immunisations).toBe(10791.6);
    expect(by.child_programme).toBe(50639.2);
    expect(by.child_programme + by.child_immunisations).toBeCloseTo(61430.8, 5);
  });

  it("keeps chronic follow-up out of the prevention total", () => {
    const prevention = y.items.filter((i) => i.group === "prevention");
    expect(prevention.map((i) => i.id)).not.toContain("dispensary_gp");
    expect(prevention.reduce((s, i) => s + i.amountEur, 0)).toBe(
      y.preventionEur,
    );
  });

  it("treats the coverage bonus as optional (it starts in 2024)", () => {
    const y2023 = parsePreventionReport(
      REPORT_2024.replace(
        "Заплатените средства по чл. 182а е 8 344 хил. лв.",
        "",
      ),
      2023,
      URL,
    );
    expect(y2023.items.map((i) => i.id)).not.toContain("coverage_bonus");
  });

  it("refuses a report missing a required sentence instead of under-counting", () => {
    const broken = REPORT_2024.replace(
      "Профилактични прегледи на лица над 18 години",
      "",
    );
    expect(() => parsePreventionReport(broken, 2024, URL)).toThrow(
      /adultCheckups/,
    );
  });

  it("refuses when the total is not the figure the ПИМП share implies", () => {
    const wrongTotal = REPORT_2024.replace("8 020 567,2", "6 020 567,2");
    expect(() => parsePreventionReport(wrongTotal, 2024, URL)).toThrow(
      /wrong sentence/,
    );
  });
});
