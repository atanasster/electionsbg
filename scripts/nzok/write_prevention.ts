// НЗОК prevention breakdown → data/budget/nzok/prevention.json.
//
// WHY THIS SOURCE: the НЗОК budget law (budget.json) has no prevention line —
// preventive check-ups, the children's and maternal programmes and adult
// immunisations are all paid INSIDE primary (ПИМП) and specialist (СИМП) care.
// The only public document that itemises them is the annual narrative
// „Годишен отчет за изпълнението на бюджета на НЗОК", published for public
// consultation on strategy.bg (NOT on nhif.bg, whose /financial_report pages
// carry only the scanned cash statements).
//
// WHAT IS NOT IN IT, and every surface must say so:
//   • the vaccines themselves — МЗ buys them; НЗОК pays only for administering;
//   • lab / imaging tests ordered at a check-up (inside медико-диагностична
//     дейност, not separable);
//   • the СИМП preventive exam for adults WITH RISK FACTORS — the report lists
//     it as an activity but publishes no amount for it.
// So the figure is a FLOOR on prevention spend, never the whole of it.
//
// ADDING A YEAR: the report for year N lands on strategy.bg around July N+1.
// Add its download URL to REPORTS and re-run. Parsing refuses (exit 1) when any
// sentence is not found, so a wording change surfaces as an error, not as a
// smaller number. From FY2026 the report will be in euro and the patterns,
// which read „хил. лв.", will refuse until extended.
//
//   pnpm run data:nzok --prevention
//   tsx scripts/nzok/write_prevention.ts [--refresh]   # --refresh re-downloads

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeDocText, parsePreventionReport } from "./prevention_parse";
import type { NzokPreventionFile } from "../../src/data/budget/types";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const CACHE_DIR = path.join(REPO, "raw_data/nzok/execution_reports");
const OUT = path.join(REPO, "data/budget/nzok/prevention.json");
const UA = "Mozilla/5.0 (compatible; naiasno-data/1.0)";

export const REPORTS: Record<number, string> = {
  2023: "https://strategy.bg/download/1283893",
  2024: "https://strategy.bg/download/1296943",
};

const loadReport = async (year: number, refresh: boolean): Promise<Buffer> => {
  const cache = path.join(CACHE_DIR, `${year}.doc`);
  if (!refresh && existsSync(cache)) return readFileSync(cache);
  const url = REPORTS[year];
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`${year}: ${r.status} from ${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  // OLE2 compound document magic — anything else is an error page.
  if (buf.readUInt32LE(0) !== 0xe011cfd0)
    throw new Error(`${year}: ${url} did not return a Word .doc`);
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(cache, buf);
  return buf;
};

const main = async () => {
  const refresh = process.argv.includes("--refresh");
  const years = [];
  for (const year of Object.keys(REPORTS).map(Number).sort()) {
    const text = decodeDocText(await loadReport(year, refresh));
    const y = parsePreventionReport(text, year, REPORTS[year]);
    const pct = (v: number) => ((v / y.totalPaymentsEur) * 100).toFixed(2);
    console.log(
      `  ${year}: prevention €${(y.preventionEur / 1e6).toFixed(1)}M (${pct(y.preventionEur)}%), ` +
        `dispensary €${(y.dispensaryEur / 1e6).toFixed(1)}M (${pct(y.dispensaryEur)}%), ` +
        `hospital €${(y.hospitalEur / 1e6).toFixed(0)}M of €${(y.totalPaymentsEur / 1e6).toFixed(0)}M`,
    );
    years.push(y);
  }
  const file: NzokPreventionFile = {
    generatedAt: new Date().toISOString(),
    source: {
      note: "Годишен отчет за изпълнението на бюджета на НЗОК (strategy.bg), глави ПИМП и СИМП. Касови плащания в хил. лв., превърнати при 1 EUR = 1.95583 BGN. Не включва цената на ваксините (купува ги МЗ), изследванията, назначени при профилактичен преглед, и профилактичните прегледи при специалист на лица с рискови фактори — отчетът не ги отделя.",
    },
    years,
  };
  writeFileSync(OUT, JSON.stringify(file, null, 1) + "\n");
  console.log(`  wrote ${path.relative(REPO, OUT)} (${years.length} years)`);
};

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
