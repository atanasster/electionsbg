/**
 * OG image (1200×630) for the article `2026-12-01-snow-clearing-sofia`.
 *
 *   pnpm exec tsx scripts/brand/generate_og_snow_sofia.ts
 *
 * The card leads with the per-winter total rather than with the 46% gap on the
 * 2023–2025 contract: a share image is seen far more often than it is clicked,
 * and a big "+46%" beside a named contractor reads as an accusation the article
 * itself declines to make. The two bars keep the two bases apart — one is money
 * PAID (completion notices), the other a FORECAST (the municipality's own price
 * table) — because summing them without saying so is the one way this card
 * could mislead.
 *
 * Output: public/og/snow-clearing-sofia.png, referenced by the article's entry
 * in public/articles/index.json.
 */
import { createCanvas, type SKRSContext2D } from "@napi-rs/canvas";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drawWordmark, FONT, THEME } from "../posts/cardKit";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "public/og/snow-clearing-sofia.png");

type Ctx = SKRSContext2D;
const pal = THEME.dark;

// Figures stated in the article, in millions of euro per winter.
const OUTER_ROADS_PAID = 4.83; // €9.66m paid over the two winters of 00087-2023-0081
const CITY_STREETS_FORECAST = 2.65; // €13.24m winter share of 00087-2025-0113 ÷ 5 years

const fmt = (m: number) => m.toFixed(1).replace(".", ",");

const roundRect = (
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

const main = () => {
  const W = 1200;
  const H = 630;
  const total = OUTER_ROADS_PAID + CITY_STREETS_FORECAST;

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d") as unknown as Ctx;

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, pal.bg);
  g.addColorStop(1, pal.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(170, 90, 0, 170, 90, 520);
  glow.addColorStop(0, "rgba(223,107,67,0.10)");
  glow.addColorStop(1, "rgba(223,107,67,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const PAD = 80;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  drawWordmark(ctx, PAD, 110, 50, pal);

  ctx.font = `600 27px ${FONT}`;
  ctx.fillStyle = pal.muted;
  ctx.fillText("Столична община · снегопочистване", PAD, 168);

  ctx.font = `800 130px ${FONT}`;
  ctx.fillStyle = pal.accent;
  ctx.fillText(`≈ ${fmt(total)} млн. €`, PAD - 4, 310);

  ctx.font = `600 42px ${FONT}`;
  ctx.fillStyle = pal.text;
  ctx.fillText("плаща София за снега", PAD, 380);
  ctx.fillText("на една зима", PAD, 430);

  const panelX = 700;
  ctx.font = `500 25px ${FONT}`;
  const rows: [string, number, string][] = [
    ["пътища извън града", OUTER_ROADS_PAID, "изплатено"],
    ["улици в града", CITY_STREETS_FORECAST, "прогноза"],
  ];
  const barMax = 300;
  let y = 480;
  for (const [label, v, basis] of rows) {
    ctx.font = `500 25px ${FONT}`;
    ctx.fillStyle = pal.muted;
    ctx.fillText(`${label} · ${basis}`, PAD, y);
    const w = Math.round((v / OUTER_ROADS_PAID) * barMax);
    ctx.fillStyle =
      basis === "прогноза" ? "rgba(154,167,189,0.55)" : pal.accent;
    roundRect(ctx, panelX - 160, y - 22, w, 26, 8);
    ctx.fill();
    ctx.font = `600 25px ${FONT}`;
    ctx.fillStyle = pal.text;
    ctx.fillText(`${fmt(v)} млн. €`, panelX - 160 + w + 14, y);
    y += 48;
  }

  ctx.font = `500 24px ${FONT}`;
  ctx.fillStyle = pal.muted;
  ctx.fillText("naiasno.bg/articles", PAD, 590);

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, canvas.toBuffer("image/png"));
  console.log(`wrote ${OUT}`);
};

main();
