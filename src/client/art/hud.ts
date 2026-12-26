import { clampToUnit } from "../../game/geometry.ts";
import { INK, type Canvas } from "./brush.ts";
import { CREAM, GOLD, RED } from "./colors.ts";
import { drawWords } from "./words.ts";

export type HudReadout = {
  timeLeft: number;
  hint?: string;
  signal?: string;
  efficiency?: number;
};

const BAR = { x: 200, y: 8, width: 560, height: 16 };
const LOW_TIME = 0.25;
const RIM = 3;

export function drawHud(ctx: Canvas, { timeLeft, hint = "", signal = "", efficiency }: HudReadout) {
  const barColor = timeLeft <= LOW_TIME ? RED : GOLD;
  drawPill(ctx, BAR.x, BAR.y, BAR.width, BAR.height, timeLeft, barColor);
  if (hint !== "") {
    drawWords(ctx, hint, { x: 18, y: 42 }, { size: 20, align: "left" });
  }
  if (efficiency !== undefined) {
    drawWords(ctx, `${efficiency}%`, { x: 940, y: 40 }, { size: 28, color: GOLD, align: "right" });
  }
  if (signal !== "") {
    drawWords(ctx, signal, { x: 480, y: 50 }, { size: 34, color: CREAM });
  }
}

export function drawPill(
  ctx: Canvas,
  x: number,
  y: number,
  width: number,
  height: number,
  share: number,
  color: string,
) {
  const inside = height - RIM * 2;
  const filled = (width - RIM * 2) * clampToUnit(share);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, height / 2);
  ctx.fill();
  if (filled > 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + RIM, y + RIM, Math.max(inside, filled), inside, inside / 2);
    ctx.fill();
  }
}
