// "Колко плаща НЗОК за профилактика" — prevention set against hospital care.
//
// The budget law has no prevention line, so this reads the itemised ПИМП/СИМП
// payments from the annual execution report (prevention.json). Two things the
// tile must never blur:
//   • prevention (check-ups, immunisations, maternal/child programmes for
//     healthy people) and chronic follow-up (диспансерно наблюдение of people
//     already diagnosed) are shown SEPARATELY — summing them would let either
//     claim the other's money;
//   • the figure is a FLOOR: vaccine purchases (МЗ), tests ordered at a
//     check-up and the specialist exam for risk groups are not separable in
//     the report, and the footnote says so.
// Self-hides until the file exists.

import { FC, useState } from "react";
import { useTranslation } from "react-i18next";
import { ShieldPlus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/ux/Card";
import { formatEurCompact } from "@/lib/currency";
import { useNzokPrevention } from "@/data/budget/useBudget";
import type { NzokPreventionItemId } from "@/data/budget/types";

const ITEM_LABEL: Record<NzokPreventionItemId, { bg: string; en: string }> = {
  adult_checkups: {
    bg: "Годишни профилактични прегледи (над 18 г.)",
    en: "Annual check-ups (adults)",
  },
  child_programme: {
    bg: "Детско здравеопазване — прегледи при личния лекар",
    en: "Child health programme — GP check-ups",
  },
  child_immunisations: {
    bg: "Задължителни имунизации на деца",
    en: "Mandatory child immunisations",
  },
  adult_immunisations: {
    bg: "Имунизации на възрастни",
    en: "Adult immunisations",
  },
  coverage_bonus: {
    bg: "Бонус за личните лекари с над 53% обхват",
    en: "GP bonus for over 53% check-up coverage",
  },
  maternal_gp: {
    bg: "Майчино здравеопазване — при личния лекар",
    en: "Maternal health — GP",
  },
  maternal_specialist: {
    bg: "Майчино здравеопазване — при специалист",
    en: "Maternal health — specialist",
  },
  child_specialist: {
    bg: "Детско здравеопазване — при специалист",
    en: "Child health — specialist",
  },
  dispensary_gp: {
    bg: "Диспансерно наблюдение — при личния лекар",
    en: "Chronic follow-up — GP",
  },
  dispensary_specialist: {
    bg: "Диспансерно наблюдение — при специалист",
    en: "Chronic follow-up — specialist",
  },
};

export const NzokPreventionTile: FC = () => {
  const { i18n } = useTranslation();
  const bg = i18n.language === "bg";
  const locale = bg ? "bg-BG" : "en-US";
  const { data } = useNzokPrevention();
  const [picked, setPicked] = useState<number | null>(null);
  if (!data || data.years.length === 0) return null;

  const years = data.years.map((y) => y.year);
  const latest = years[years.length - 1];
  const year = data.years.find((y) => y.year === (picked ?? latest))!;
  const prev = data.years.find((y) => y.year === year.year - 1) ?? null;

  const eur = (v: number) => formatEurCompact(v, locale);
  const share = (v: number) =>
    ((v / year.totalPaymentsEur) * 100).toLocaleString(locale, {
      maximumFractionDigits: 1,
    }) + "%";
  const perEuro = Math.round(year.hospitalEur / year.preventionEur);
  const growth = prev
    ? Math.round((year.preventionEur / prev.preventionEur - 1) * 100)
    : null;

  const bars = [
    {
      key: "hospital",
      label: bg ? "Болнична помощ" : "Hospital care",
      v: year.hospitalEur,
      cls: "bg-muted-foreground/40",
    },
    {
      key: "prevention",
      label: bg ? "Профилактика" : "Prevention",
      v: year.preventionEur,
      cls: "bg-teal-500",
    },
    {
      key: "dispensary",
      label: bg ? "Наблюдение на хронично болни" : "Chronic-patient follow-up",
      v: year.dispensaryEur,
      cls: "bg-sky-500",
    },
  ];

  const group = (g: "prevention" | "dispensary") =>
    year.items
      .filter((i) => i.group === g)
      .sort((a, b) => b.amountEur - a.amountEur);
  const itemMax = Math.max(...year.items.map((i) => i.amountEur), 1);

  const ItemRows: FC<{ g: "prevention" | "dispensary"; cls: string }> = ({
    g,
    cls,
  }) => (
    <ul className="space-y-1.5">
      {group(g).map((i) => (
        <li key={i.id} className="text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="min-w-0">
              {ITEM_LABEL[i.id][bg ? "bg" : "en"]}
            </span>
            <span className="shrink-0 tabular-nums font-medium">
              {eur(i.amountEur)}
            </span>
          </div>
          <div className="mt-0.5 h-1.5 rounded bg-muted">
            <div
              className={`h-1.5 rounded ${cls}`}
              style={{ width: `${(i.amountEur / itemMax) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <Card id="nzok-prevention" className="scroll-mt-24">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <ShieldPlus className="h-[15px] w-[15px] text-muted-foreground" />
            {bg
              ? "Колко плаща НЗОК за профилактика"
              : "What НЗОК pays for prevention"}
          </span>
          {years.length > 1 && (
            <span
              className="flex gap-1"
              role="group"
              aria-label={bg ? "Година" : "Year"}
            >
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setPicked(y)}
                  aria-pressed={y === year.year}
                  className={`rounded-full border px-2 py-0.5 text-xs tabular-nums ${
                    y === year.year
                      ? "border-primary bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {y}
                </button>
              ))}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 p-3 md:p-4">
        <p className="text-sm">
          {bg ? (
            <>
              През {year.year} г. НЗОК е платила{" "}
              <b className="tabular-nums">{eur(year.preventionEur)}</b> за
              профилактика —{" "}
              <b className="tabular-nums">{share(year.preventionEur)}</b> от
              всички здравноосигурителни плащания. На всяко евро за профилактика
              се падат около <b className="tabular-nums">{perEuro} €</b> за
              болнично лечение.
              {growth != null && (
                <>
                  {" "}
                  Спрямо {prev!.year} г. сумата е{" "}
                  {growth >= 0 ? "нараснала" : "намаляла"} с{" "}
                  <span className="tabular-nums">{Math.abs(growth)}%</span>.
                </>
              )}
            </>
          ) : (
            <>
              In {year.year} НЗОК paid{" "}
              <b className="tabular-nums">{eur(year.preventionEur)}</b> for
              prevention —{" "}
              <b className="tabular-nums">{share(year.preventionEur)}</b> of all
              health-insurance payments. For every euro on prevention it paid
              about <b className="tabular-nums">€{perEuro}</b> for hospital
              care.
              {growth != null && (
                <>
                  {" "}
                  That is {growth >= 0 ? "up" : "down"}{" "}
                  <span className="tabular-nums">{Math.abs(growth)}%</span> on{" "}
                  {prev!.year}.
                </>
              )}
            </>
          )}
        </p>

        <div className="space-y-2">
          {bars.map((b) => (
            <div key={b.key} className="text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span>{b.label}</span>
                <span className="tabular-nums">
                  <b>{eur(b.v)}</b>{" "}
                  <span className="text-muted-foreground">({share(b.v)})</span>
                </span>
              </div>
              <div className="mt-0.5 h-2.5 rounded bg-muted">
                <div
                  className={`h-2.5 rounded ${b.cls}`}
                  style={{
                    width: `${Math.max((b.v / year.hospitalEur) * 100, 0.5)}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <div>
            <div className="mb-1.5 text-xs font-semibold">
              {bg ? "Профилактика" : "Prevention"} ·{" "}
              <span className="tabular-nums">{eur(year.preventionEur)}</span>
            </div>
            <ItemRows g="prevention" cls="bg-teal-500" />
          </div>
          <div>
            <div className="mb-1.5 text-xs font-semibold">
              {bg
                ? "Наблюдение на хронично болни"
                : "Chronic-patient follow-up"}{" "}
              · <span className="tabular-nums">{eur(year.dispensaryEur)}</span>
            </div>
            <ItemRows g="dispensary" cls="bg-sky-500" />
            <p className="mt-2 text-xs text-muted-foreground">
              {bg
                ? "Редовни прегледи на вече диагностицирани пациенти — вторична профилактика, затова е отделно."
                : "Scheduled check-ups of already-diagnosed patients — secondary prevention, so it is kept separate."}
            </p>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          {bg
            ? "Касови плащания по годишния отчет за изпълнението на бюджета на НЗОК. Сумата е долна граница: не включва цената на ваксините (купува ги МЗ — касата плаща само поставянето им), изследванията, назначени при профилактичен преглед, и профилактичните прегледи при специалист на лица с рискови фактори — отчетът не ги отделя. "
            : "Cash payments per НЗОК's annual budget-execution report. The figure is a floor: it excludes the vaccines themselves (bought by the Ministry of Health — НЗОК pays only for administering them), tests ordered at a check-up, and specialist check-ups for people with risk factors, which the report does not separate. "}
          <a
            href={year.reportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-foreground"
          >
            {bg ? `Отчет за ${year.year} г.` : `${year.year} report`}
          </a>
        </p>
      </CardContent>
    </Card>
  );
};
