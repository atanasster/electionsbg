// Municipal capital programmes watcher.
//
// Each of the 26 ingested общини (Sofia, Plovdiv, Burgas, Stara Zagora,
// Ruse, Varna, Pleven, Sliven, Dobrich, Asenovgrad, Shumen, Vidin,
// Veliko Tarnovo, Pernik, Haskovo, Gabrovo, Yambol, Kardzhali, Lovech,
// Dupnitsa, Velingrad, Samokov, Karlovo, Kazanlak, Kyustendil, Montana) publishes an annual "Капиталова
// програма" / "Поименен списък на обектите за капиталови разходи" on
// its own website.
// URLs are opaque and change every year (some include the date, some a
// content hash), so the catalogue is hand-curated below — mirrors the
// SOURCE_URLS map in each município's parser under
// scripts/budget/capital_programs/.
//
// This watcher HEADs each catalogued URL; a re-upload (content-length /
// last-modified / etag change) surfaces as `changed`. Adding a new year
// to the catalogue triggers `added`, prompting the operator to:
//   1. fetch the file into raw_data/budget/capital_programs/
//      (sofia: .xlsx, plovdiv: .pdf, burgas: .xlsx, stara_zagora: .pdf
//       — extracted from the budget docket ZIP, ruse: .xlsx,
//       varna: .pdf — rasterized scan, OCR pre-step required,
//       pleven: .pdf — fragmented layout, OCR pre-step required)
//   2. run the relevant ingest:
//      tsx scripts/budget/capital_programs/sofia.ts --year YYYY
//      tsx scripts/budget/capital_programs/plovdiv.ts --year YYYY
//      tsx scripts/budget/capital_programs/burgas.ts --year YYYY
//      tsx scripts/budget/capital_programs/stara_zagora.ts --year YYYY
//      tsx scripts/budget/capital_programs/ruse.ts --year YYYY
//      # Varna requires OCR first (Gemini Vision):
//      tsx scripts/budget/capital_programs/varna_ocr.ts --year YYYY
//      tsx scripts/budget/capital_programs/varna.ts --year YYYY
//      # Pleven requires OCR first (Gemini Vision); slice capital pages
//      # 13-17 + 35-37 into pleven-YYYY-capital-pages.pdf, then:
//      tsx scripts/budget/capital_programs/pleven_ocr.ts --year YYYY
//      tsx scripts/budget/capital_programs/pleven.ts --year YYYY
//
// Cadence: weekly. Municipal capital programmes publish once per fiscal
// year (March-May of the same year, alongside the council's budget
// adoption decision); weekly probes are cheap.
//
// WAF notes:
//   - sofia.bg, plovdiv.bg, starazagora.bg work fine with a browser UA
//     on HEAD; verified that all three return content-length and/or
//     last-modified.
//   - burgas.bg redirects http→https / non-www→www; `redirect: "follow"`
//     handles this transparently.
//   - vidin.bg is NOT watched: its capital list lives in a session-bound
//     RAR, so the catalogue can only point at the home page, which moves on
//     every news post. See UNWATCHABLE below — Vidin is a manual re-check.

import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import type { WatchSource, Fingerprint, WatchState } from "../types";

const UA =
  "Mozilla/5.0 (compatible; electionsbg-budget-watch/1.0; " +
  "+https://electionsbg.com)";

// Hand-curated catalogue: per-fiscal-year, per-município source URL.
// Keep in sync with the SOURCE_URLS in each parser file under
// scripts/budget/capital_programs/.
type Municipality =
  | "sofia"
  | "plovdiv"
  | "burgas"
  | "stara_zagora"
  | "ruse"
  | "varna"
  | "pleven"
  | "sliven"
  | "dobrich"
  | "asenovgrad"
  | "shumen"
  | "vidin"
  | "veliko_tarnovo"
  | "pernik"
  | "haskovo"
  | "gabrovo"
  | "yambol"
  | "kardzhali"
  | "lovech"
  | "dupnitsa"
  | "velingrad"
  | "samokov"
  | "karlovo"
  | "kazanlak"
  | "kyustendil"
  | "montana";

export const CAPITAL_PROGRAM_URLS: Record<
  number,
  Partial<Record<Municipality, string>>
> = {
  // 2026 — Pernik publishes the named capital list in EUR (post-euro
  // adoption) as a clean single-sheet XLS. Direct curl + xlsx-parse,
  // no JS rendering needed.
  2026: {
    pernik:
      "https://pernik.bg/wp-content/uploads/2026/04/Poimenen-spisak-EURO.xls",
  },
  2025: {
    sofia:
      "https://www.sofia.bg/documents/d/guest/prilozenie-_3-kapitalova-programa-2025",
    plovdiv:
      "https://www.plovdiv.bg/wp-content/uploads/2025/04/RazchetZaFinansiraneNaKapitaloviteRazhodiPrez2025g..pdf",
    burgas:
      "https://burgas.bg/uploads/posts/2025/88b526bffed7c988521911ecb2eb0086.xlsx",
    // Stara Zagora ships the capital programme inside the council's
    // budget-decision ZIP — the ZIP itself is what we fingerprint.
    stara_zagora:
      "https://www.starazagora.bg/uploads/posts/2025/2025_05_29_prilozhenia_byudzhet_2025.zip",
    // Ruse publishes a year-end revised plan in late February of T+1,
    // with quarterly snapshots throughout the year. The year-end file
    // is the canonical artifact for the fiscal-year recap.
    ruse: "https://obshtinaruse.bg/editor/files/Бюджет/Разчет за пап. разходи/2025/Kapitalov_razchet_31.12.2025_publ._27.02.2026.xlsx",
    // Varna ships a 71-page rasterized PDF — the parser pipeline has
    // an OCR pre-step (varna_ocr.ts → Gemini Vision) that the watcher
    // describe-line points the operator to.
    varna:
      "https://varnacouncil.bg/wp-content/uploads/2025/04/7-9.-Приложение-4-капиталови-разходи-.pdf",
    // Pleven publishes a single 63-page budget docket PDF; the capital
    // appendices (№4 + №10А) sit on pages 13-17 and 35-37. Text IS
    // extractable but the layout is heavily fragmented, so the pipeline
    // slices those pages into a focused PDF and OCRs them with Gemini
    // Vision — see scripts/budget/capital_programs/pleven_ocr.ts.
    pleven:
      "https://obs.pleven.bg/uploads/posts/prilozheniya-kam-reshenie-659.pdf",
    // Sliven — Tier-2 oblast capital (SLV20), 23-page rasterized PDF
    // on mun.sliven.bg (opaque hash URL). Same OCR pipeline as Varna.
    sliven: "https://mun.sliven.bg/uploads/95ADBC16C47BD97F571BEB02674C6E2C",
    // Dobrich-grad (DOB28) — Tier-2 oblast capital. Published as an
    // inline HTML table on dobrich.bg (scraped by dobrich.ts — no OCR).
    // The URL points at the latest October-2025 actualisation snapshot.
    dobrich:
      "https://www.dobrich.bg/bg/programa-za-kapitalovi-razhodi-na-obshtina-grad-dobrich/aktualizatsiya-na-programa-za-kapitalovite-razhodi-na-obshtina-grad-dobrich-za-2025-g-prieta-s-reshenie-26-1/28102025-g",
    // Asenovgrad (PDV01) — large second-tier town in Plovdiv oblast, 29
    // settlements. 10-page born-digital PDF; OCR for robustness.
    asenovgrad:
      "https://www.asenovgrad.bg/uploads/MyDocuments//rkr_mv_2025_oc-02052025.pdf",
    // Shumen (SHU30) — Tier-2 oblast capital, 27 settlements. Прил. №6
    // to the council budget — 15-page born-digital PDF on shumen.bg.
    // URL discovered via the Playwright harvest.ts tool (the shumen.bg
    // budget portal is JS-rendered).
    shumen: "https://www.shumen.bg/uploads/deinosti/budjet/25051314.pdf",
    // Габрово (GAB05) — oblast capital, 134 settlements. PDF URL found
    // via Google indexing (gabrovo.bg's portal is JS-rendered). 2025
    // December actualisation; OCR via Gemini Vision.
    gabrovo: "https://gabrovo.bg/files/budjet2025/izmenenia/20.5.pdf",
    // Ямбол (JAM26) — single-settlement oblast capital. Budget archive
    // (RAR for 2024+, ZIP for 2022-23) on yambol.bg/byudzhet contains
    // Прил. 5 (Прил. 4 in earlier years) — capital expenditure list.
    yambol: "https://yambol.bg/uploads/F78A27D981721A6CE39F7EC33D6B09B2",
    // Кърджали (KRZ16) — oblast capital, 118 settlements. PDF URL
    // discovered via Google site:kardjali.bg search; this is the
    // April 2025 project version (not yet actualised). OCR via Gemini.
    kardzhali: "https://kardjali.bg/news_docs/news_docs_20250417-022937.pdf",
    // Ловеч (LOV18) — 35 settlements. Scanned 77-page council bundle;
    // operator slices pages 36-42 (capital section) before OCR.
    // Published recap (49,781,917 BGN) is overridden in the parser
    // because OCR can mis-pick a multi-year column.
    lovech:
      "https://www.lovech.bg/uploads/posts/2025/byudzhet-i-kapitalovi-razhodi-na-obshtina-lovech-za-2025-g.pdf",
    // Дупница (KNL48) — Kyustendil-oblast município, 17 settlements.
    // The capital file is on dupnitsa.bg/section-316-content.html, but
    // downloads route through a PHP service endpoint that needs a
    // Referer header. Watcher tracks the landing page (the PHP UUID
    // changes when a new quarterly snapshot is published).
    dupnitsa: "https://www.dupnitsa.bg/section-316-content.html",
    // Велинград (PAZ08) — Pazardjik-oblast município, 21 settlements.
    // Born-digital PDF on m.velingrad.bg (mobile subdomain), found
    // via Google. OCR via Gemini Vision.
    velingrad:
      "https://m.velingrad.bg/wp-content/uploads/2025/04/ПРОЕКТ-ПКР-2025.pdf",
    // Самоков (SFO39) — Sofia-oblast município, 28 settlements
    // (incl. resort к.к. Боровец). Прил. №5 to the council budget;
    // born-digital Excel-rendered PDF, discovered via Google. OCR.
    samokov: "https://www.samokov.bg/documents/d/samokov/prilozenie-5",
    // Велико Търново (VTR04) — Tier-2 oblast capital, 89 settlements.
    // The 22-appendix master XLSX is a clean structured file with a
    // dedicated "Pril15" sheet (Инвестиционна програма). No OCR needed.
    veliko_tarnovo:
      "https://www.veliko-tarnovo.bg/uploads/posts/2025/2025_05_07_2025_04_30_572-2-prilozheniya1-22.xlsx",
    // Карлово (PDV13) — Plovdiv-oblast município, 27 settlements
    // (4 towns: Карлово, Калофер, Клисура, Баня + 23 villages). The
    // capital file is served via karlovo.bg's service-download-file.php
    // endpoint (Referer header required). XLSX with a "2025" sheet that
    // is the standalone annual plan — no OCR needed.
    karlovo:
      "https://karlovo.bg/inc/service/service-download-file.php?identifier=6d56fbd5-f78b-4a49-a311-a0fff162c643",
    // Казанлък (SZR12) — Stara Zagora-oblast município, 20 settlements
    // (3 towns: Казанлък, Крън, Шипка + 17 villages). kazanlak.bg is
    // Nuxt-rendered; the budget appendices PDF URL was discovered via
    // the /2025-1 page's _payload.json (the file URL contains Cyrillic
    // characters in the path — "Приложения.pdf"). The accompanying
    // Budget_2025_7404.xls is password-protected and unusable, so we
    // parse the PDF's Приложение №4 (pages 9-17) via Gemini Vision OCR.
    kazanlak:
      "https://www.kazanlak.bg/common/images/src/81/file/Приложения.pdf",
    // Кюстендил (KNL29) — Kyustendil-oblast capital, 72 settlements
    // (city + 71 villages — second-largest village count after Gabrovo).
    // Source is Приложение №6 inside the council's "Окончателен годишен
    // план" — a 41-page mixed scan + born-digital PDF in obs.kyustendil.bg's
    // DnevenRed folder. Operator pre-slices pages 30-40 into a focused
    // PDF then runs Gemini Vision OCR.
    kyustendil:
      "https://obs.kyustendil.bg/Documents/DnevenRed/30/ДЗ 61-00-3216.pdf",
    // Монтана (MON29) — Montana-oblast capital, 24 settlements (1 town
    // + 23 villages). Source is the 5-page scanned "Капиталова програма
    // за 2025 г." on montana.bg/свали/бюджет/32. Parser uses page 5
    // (consolidated 9-project summary) only — pages 1-4 are funding-
    // source sub-appendices that would double-count.
    montana: "https://www.montana.bg/свали/бюджет/32",
    // Vidin (VID09) 2025 — PLAN year. RAR contains an XLS (paragraph
    // aggregates) + scanned Resolution PDF whose annex only itemises
    // the ЦС (Targeted Subsidy) portion (2.89M BGN of the 7.47M plan).
    // OCR via vidin_ocr.ts; we DO NOT emit a 2025 vidin.json — see the
    // long comment in scripts/budget/capital_programs/vidin.ts. Watcher
    // tracks the article landing page (RAR URL is session-bound).
    vidin: "https://vidin.bg/",
    // Pernik 2025 — the published "ПРОЕКТ-Поименен-списък..." XLS
    // (operator-confirmed final version). BGN.
    pernik:
      "https://pernik.bg/wp-content/uploads/2025/04/ПРОЕКТ-Поименен-списък-на-капиталовите-разходи.xls",
  },
  // Sofia historical back-years (2022-2024). The Sofia portal occasionally
  // re-uploads corrected versions of older files; tracking these means a
  // re-upload surfaces as `changed`, prompting the operator to re-ingest.
  // Plovdiv/Burgas/etc. haven't been back-filled yet — when they are, add
  // their historical URLs here too.
  2024: {
    sofia:
      "https://www.sofia.bg/documents/d/guest/prilozenie-3_-razcet-za-finansirane-na-kapitalovite-razhodi-2024-g-",
    ruse: "https://obshtinaruse.bg/editor/files/Бюджет/Разчет за пап. разходи/2024/Kapitalov_razchet_31.12.2024.xlsx",
    stara_zagora:
      "https://www.starazagora.bg/uploads/posts/2024/prilozhenia_byudzhet_2024.zip",
    // 2024 Varna — text-extractable PDF (49 pages, January 2024 proposal).
    varna:
      "https://varnacouncil.bg/wp-content/uploads/2024/01/7.-Приложение-№-4.pdf",
    // 2024 Pleven — full budget docket scan (45 MB, 67 pages); OCR
    // pre-step finds Прил. №4 + №10А by in-document anchors.
    pleven: "https://www.pleven.bg/uploads/posts/byudzhet-2024.pdf",
    // 2024 Burgas — 133-page Приложения.pdf council bundle; the OCR
    // path (burgas_ocr.ts → burgas_pdf.ts) extracts Прил. №3.
    burgas:
      "https://www.burgas.bg/uploads/posts/2024/3886aef5966458387457a988d50be8ea.pdf",
    // Велико Търново 2024 — same XLSX shape as 2025 but with the header
    // row at index 4 (vs 6 for 2025). 162 projects, ~28.3M EUR.
    veliko_tarnovo:
      "https://www.veliko-tarnovo.bg/uploads/posts/2024/03_07_97-priloj_1-22.xlsx",
    // Pernik 2024 — same XLS shape as 2026 but in BGN (pre-euro).
    pernik:
      "https://pernik.bg/wp-content/uploads/2024/01/Poimenen-spisak_-2024_Budjet.xls",
    // Haskovo 2024 — 19-page born-digital landscape PDF (MINFIN B3
    // template). Multi-line project names → Gemini Vision OCR.
    haskovo:
      "https://www.haskovo.bg/uploads/posts/2024/e02aef94db43a6123034f1947c9b9479.pdf",
    // Dobrich 2024 — same dobrich.bg HTML-scrape recipe as 2025, original
    // adopted programme (no "aktualizatsiya" slug). 51 projects, ~€22.9M.
    dobrich:
      "https://www.dobrich.bg/bg/programa-za-kapitalovi-razhodi-na-obshtina-grad-dobrich/programa-za-kapitalovite-razhodi-na-obshtina-grad-dobrich-za-2024-g",
    // Asenovgrad 2024 — same OCR pipeline as 2025.
    asenovgrad:
      "https://www.asenovgrad.bg/uploads/MyDocuments//rkr_2024_oc-01032024.pdf",
    // Yambol 2024 — RAR archive of budget on yambol.bg, Прил. 4 inside.
    yambol: "https://yambol.bg/uploads/E2799BB345CA60C59FADC2893CA59B8F",
    // Kardzhali 2024 — third actualisation (Dec 2024 year-end version);
    // file has било/става amendment-pair columns, parser captures СТАВА.
    kardzhali: "https://kardjali.bg/docs/obs_docs/Pril_1_Kapiit_razhodi.pdf",
  },
  2023: {
    sofia:
      "https://www.sofia.bg/documents/d/guest/4-kapitalova-programa-za-2023-g",
    ruse: "https://obshtinaruse.bg/editor/files/Бюджет/Разчет за пап. разходи/2023/Kapitalov razchet 31.12.2023.xlsx",
    stara_zagora:
      "https://starazagora.bg/uploads/posts/2023/prilozhenia_byudzhet2023.zip",
    // 2023 Varna — rasterized scan, OCR pre-step required (same as 2025).
    varna:
      "https://varnacouncil.bg/wp-content/uploads/2023/09/9.-Приложение-№-4.pdf",
    pleven: "https://www.pleven.bg/uploads/posts/byudzhet-2023.pdf",
    burgas:
      "https://www.burgas.bg/uploads/posts/2023/6fb48388025aacb5ea37b9ee33a36030.pdf",
    // Vidin (VID09) — Tier-2 oblast capital, 34 settlements. The 2023
    // capital-expenditure list ships as a .doc inside the year-end RAR
    // published on vidin.bg; the operator fetches the RAR, extracts with
    // `unar`, converts the .doc via `textutil`, then runs vidin.ts.
    // Watcher tracks the article landing page (the RAR URL itself is
    // session-bound and changes each year).
    vidin: "https://vidin.bg/",
    // Asenovgrad 2023 — same OCR pipeline as 2025.
    asenovgrad:
      "https://www.asenovgrad.bg/uploads/MyDocuments//rkr_mv_20092023_oc-21092023.pdf",
    // Yambol 2023 — ZIP archive (Cyrillic filenames need CP866 unzip).
    yambol: "https://yambol.bg/uploads/A70C407EA08879FEF3B5CCE86AD91A62",
  },
  2022: {
    // Asenovgrad 2022 — same OCR pipeline as 2025.
    asenovgrad:
      "https://www.asenovgrad.bg/uploads/MyDocuments//raz_kapitalovi-razhodi26042022-1.pdf",
    // Yambol 2022 — ZIP archive (Cyrillic filenames need CP866 unzip).
    yambol: "https://yambol.bg/uploads/3E82C93B98F495133D0C965CBAAF957C",
    // Vidin 2022 — .doc inside 4-то тримесечие 2022 RAR; same workflow
    // as 2023. NB: source recap has an internal inconsistency (states
    // 7.15M but section totals + bullets sum to 12.6M); see vidin.ts.
    vidin: "https://vidin.bg/",
    // 2022's budget itself adopted late (Aug 2023) due to political
    // instability; this is the year-end "Уточнен план" XLSX.
    sofia:
      "https://www.sofia.bg/documents/d/guest/2023-08-28-razcet-za-finansirane-na-kapitalovite-razhodi-2022g-",
    // Ruse's 2022 file is labelled "Капиталов отчет" (executed-only,
    // no separate refined-plan); same workbook structure.
    ruse: "https://obshtinaruse.bg/editor/files/Бюджет/Разчет за пап. разходи/2022/Капиталов отчет 31.12.2022.xlsx",
    // Burgas 2022 is in the legacy MINFIN-template XLSX format (the
    // same one Sofia used through 2022), parsed by burgas_2022.ts.
    // 2024 and 2023 ship as PDF bundles instead — those years aren't
    // catalogued here yet (need a PDF parser, see commit message).
    burgas:
      "https://www.burgas.bg/uploads/posts/2022/parvonachalen-plan-za-2022g-5202-burgas.xlsx",
    stara_zagora:
      "https://starazagora.bg/uploads/posts/2022/prilozhenia_byudzhet2022.zip",
    // 2022 Varna — rasterized scan, OCR pre-step required.
    varna:
      "https://varnacouncil.bg/wp-content/uploads/2022/04/6-Приложение-№4-1.pdf",
    pleven: "https://www.pleven.bg/uploads/posts/byudzhet-2022.pdf",
  },
};

// (year, município) entries whose catalogued URL is a bare landing page
// rather than the capital-programme artifact itself, so HEADing it says
// nothing about the programme.
//
// Vidin is the only case today: its capital list ships as a .doc inside a
// year-end RAR whose URL is session-bound, so the catalogue points at
// https://vidin.bg/ — the municipality HOME PAGE. Its content-length moves
// on every news post, and because all three Vidin years share that one URL,
// a single unrelated edit flipped 2022 + 2023 + 2025 together and reported
// "3 capital programme(s) re-uploaded" (observed 2026-07-24, a false
// positive: the 2022/2023 data was intact and 2025 is intentionally not
// emitted). A signal that fires on unrelated activity carries no
// information, so these keys are excluded from the fingerprint entirely.
//
// The URLs stay in CAPITAL_PROGRAM_URLS above: they document the operator's
// entry point and keep parity with the parsers' SOURCE_URLS. Vidin is
// therefore MANUAL — re-check it when a fiscal year's programme is due
// (March-May) rather than on a watcher flip.
const UNWATCHABLE: ReadonlySet<string> = new Set([
  "2022/vidin",
  "2023/vidin",
  "2025/vidin",
]);

const isFailure = (sig: string): boolean =>
  sig.startsWith("err:") || sig.startsWith("status:");

/** The signatures this source stored last run — the carry-forward basis for a
 *  URL that does not answer now. Missing or unreadable state reads as none. */
const readPreviousSignatures = (): Record<string, string> => {
  try {
    const raw = fs.readFileSync(
      path.join(process.cwd(), "state", "watch", "capital_programs.json"),
      "utf8",
    );
    const st = JSON.parse(raw) as {
      meta?: { signatures?: Record<string, string> };
    };
    return st.meta?.signatures ?? {};
  } catch {
    return {};
  }
};

const probe = async (url: string): Promise<string> => {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      headers: { "User-Agent": UA, Accept: "*/*" },
      redirect: "follow",
    });
    if (res.status !== 200) return `status:${res.status}`;
    const len = res.headers.get("content-length") ?? "?";
    const mod = res.headers.get("last-modified") ?? "?";
    const etag = res.headers.get("etag") ?? "?";
    return `${len}|${mod}|${etag}`;
  } catch (e) {
    return `err:${(e as Error).message.slice(0, 40)}`;
  }
};

// Build a stable per-(year, município) key for signature dict + diff.
const key = (year: number, m: Municipality): string => `${year}/${m}`;

export const capitalPrograms: WatchSource = {
  id: "capital_programs",
  label: "Общински капиталови програми (per-municipality capital lists)",
  url: "https://www.sofia.bg/", // representative — actual sources vary
  cadence: "weekly",

  async fingerprint(): Promise<Fingerprint> {
    const years = Object.keys(CAPITAL_PROGRAM_URLS)
      .map((y) => parseInt(y, 10))
      .sort((a, b) => a - b);
    const signatures: Record<string, string> = {};
    const skipped: string[] = [];
    const unreachable: string[] = [];
    const previous = readPreviousSignatures();
    for (const year of years) {
      const byMuni = CAPITAL_PROGRAM_URLS[year];
      for (const m of Object.keys(byMuni) as Municipality[]) {
        const url = byMuni[m];
        if (!url) continue;
        const k = key(year, m);
        // Landing-page entries carry no programme signal — see UNWATCHABLE.
        if (UNWATCHABLE.has(k)) {
          skipped.push(k);
          continue;
        }
        const sig = await probe(url);
        // An unreachable host is not a changed programme. Carry the last good
        // signature forward so a WAF 403 or a dropped connection cannot flip
        // the source — measured 2026-12-03, varna.bg began answering 403 to
        // the probe for three unchanged PDFs and queued a needless operator
        // item. A real re-upload still needs a 200 with a new size/mtime.
        const last = previous[k];
        if (isFailure(sig) && last && !isFailure(last)) {
          signatures[k] = last;
          unreachable.push(k);
        } else {
          signatures[k] = sig;
        }
      }
    }
    const sortedKeys = Object.keys(signatures).sort();
    const value = createHash("sha256")
      .update(sortedKeys.map((k) => `${k}=${signatures[k]}`).join("|"))
      .digest("hex")
      .slice(0, 16);
    const latest = years[years.length - 1];
    const muniCount = Object.keys(CAPITAL_PROGRAM_URLS[latest] ?? {}).length;
    const skippedNote =
      skipped.length > 0
        ? ` · ${skipped.length} manual (${skipped.sort().join(", ")})`
        : "";
    const unreachableNote =
      unreachable.length > 0
        ? ` · ${unreachable.length} unreachable, last signature kept (${unreachable.sort().join(", ")})`
        : "";
    return {
      value,
      detail: `${sortedKeys.length} programme(s) tracked across ${years.length} year(s) · latest ${latest} (${muniCount} муни)${skippedNote}${unreachableNote} · hash ${value}`,
      meta: {
        signatures,
        latestYear: latest,
        skipped: skipped.sort(),
        unreachable: unreachable.sort(),
      },
    };
  },

  describe(prev: WatchState | null, curr: Fingerprint): string {
    if (!prev) return curr.detail;
    const prevSigs = (prev.meta?.signatures as Record<string, string>) ?? {};
    const currSigs = (curr.meta?.signatures as Record<string, string>) ?? {};
    const added = Object.keys(currSigs).filter((k) => !(k in prevSigs));
    // A key that moved into UNWATCHABLE is still catalogued — it just
    // stopped being probed. Don't report that as a catalogue removal.
    const removed = Object.keys(prevSigs).filter(
      (k) => !(k in currSigs) && !UNWATCHABLE.has(k),
    );
    const changed: string[] = [];
    for (const [k, sig] of Object.entries(currSigs)) {
      if (prevSigs[k] != null && prevSigs[k] !== sig) changed.push(k);
    }
    if (added.length > 0) {
      return (
        `${added.length} new capital programme(s) added to catalogue: ` +
        `${added.join(", ")} — fetch each file to raw_data/budget/capital_programs/ ` +
        `and run the matching tsx scripts/budget/capital_programs/<muni>.ts --year <yyyy>`
      );
    }
    if (changed.length > 0) {
      return (
        `${changed.length} capital programme(s) re-uploaded: ${changed.join(", ")} ` +
        `— re-fetch and re-run the matching ingest script`
      );
    }
    if (removed.length > 0) {
      return `${removed.length} entry(ies) removed from catalogue: ${removed.join(", ")}`;
    }
    return `${curr.detail} (no change)`;
  },
};
