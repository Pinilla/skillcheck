import { clampToUnit } from "../../game/geometry.ts";
import { INK, type Canvas } from "./brush.ts";
import { BLUE, CREAM, GOLD, GREEN, RED } from "./colors.ts";
import { drawWords } from "./words.ts";

export type EfficiencyReadout = { percent: number; critAt: number };

export type HudReadout = {
  timeLeft: number;
  hint?: string;
  signal?: string;
  efficiency?: EfficiencyReadout;
};

const ROW_Y = 18;
const LABEL_SIZE = 18;
const TIME = { labelX: 18, x: 68, width: 116, height: 14 };
const EFFICIENCY = { x: 200, width: 560, height: 18, labelX: 772 };
const CRIT_LINE = { overhang: 5, width: 4, rim: 3, labelY: 41, labelSize: 17 };
const EMPTY = "#5a4d78";
const LOW_TIME = 0.25;
const RIM = 3;

export function drawHud(ctx: Canvas, { timeLeft, hint = "", signal = "", efficiency }: HudReadout) {
  drawTime(ctx, timeLeft);
  if (hint !== "") {
    drawWords(ctx, hint, { x: 18, y: 42 }, { size: 20, align: "left" });
  }
  if (signal !== "") {
    drawWords(ctx, signal, { x: 480, y: 50 }, { size: 34, color: CREAM });
  }
  if (efficiency !== undefined) {
    drawEfficiency(ctx, efficiency);
  }
}

function drawTime(ctx: Canvas, timeLeft: number) {
  const { labelX, x, width, height } = TIME;
  const color = timeLeft <= LOW_TIME ? RED : BLUE;
  drawWords(ctx, "Time", { x: labelX, y: ROW_Y }, { size: LABEL_SIZE, align: "left" });
  drawPill(ctx, x, ROW_Y - height / 2, width, height, timeLeft, color);
}

function drawEfficiency(ctx: Canvas, { percent, critAt }: EfficiencyReadout) {
  const { x, width, height, labelX } = EFFICIENCY;
  const color = percent >= critAt ? GOLD : GREEN;
  drawPill(ctx, x, ROW_Y - height / 2, width, height, percent / 100, color);
  drawCritLine(ctx, critAt);
  const label = `Efficiency ${percent}%`;
  drawWords(ctx, label, { x: labelX, y: ROW_Y }, { size: LABEL_SIZE, color, align: "left" });
}

function drawCritLine(ctx: Canvas, critAt: number) {
  const { overhang, width, rim, labelY, labelSize } = CRIT_LINE;
  const x = EFFICIENCY.x + RIM + (EFFICIENCY.width - RIM * 2) * (critAt / 100);
  const height = EFFICIENCY.height + overhang * 2;
  const top = ROW_Y - height / 2;
  ctx.fillStyle = INK;
  ctx.fillRect(x - width / 2 - rim, top - rim, width + rim * 2, height + rim * 2);
  ctx.fillStyle = CREAM;
  ctx.fillRect(x - width / 2, top, width, height);
  drawWords(ctx, `Crit ${critAt}%`, { x, y: labelY }, { size: labelSize, color: GOLD });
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
  const longest = width - RIM * 2;
  const filled = longest * clampToUnit(share);
  fillPill(ctx, x, y, width, height, INK);
  fillPill(ctx, x + RIM, y + RIM, longest, inside, EMPTY);
  if (filled > 0) {
    fillPill(ctx, x + RIM, y + RIM, Math.max(inside, filled), inside, color);
  }
}

function fillPill(ctx: Canvas, x: number, y: number, width: number, height: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, height / 2);
  ctx.fill();
}
