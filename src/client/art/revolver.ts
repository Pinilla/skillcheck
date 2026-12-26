import type { Point } from "../../game/geometry.ts";
import { INK, at, createBrush, oval, svg, type Canvas } from "./brush.ts";

const SCALE = 1.45;
const KICK_MS = 260;
const STEEL = "#aab4c8";
const COAT = "#e07a2c";
const SKIN = "#f2b88c";
const GRIP = "#4a2a1c";

export function muzzlePoint(aim: Point): Point {
  return at(520 + (aim.x - 480) * 0.42, 400 + (aim.y - 270) * 0.16);
}

export function drawRevolver(ctx: Canvas, aim: Point, msSinceShot: number) {
  const kick = Math.max(0, 1 - msSinceShot / KICK_MS);
  const muzzle = muzzlePoint(aim);
  const brush = createBrush(ctx);
  ctx.save();
  ctx.translate(muzzle.x, muzzle.y + 12 - kick * 34);
  ctx.rotate((aim.x - 480) / 2600 + kick * 0.16);
  ctx.scale(SCALE, SCALE);
  brush.solid(svg("M22 118 Q70 108 96 140 L150 230 L20 230 z"), COAT);
  brush.solid(svg("M-20 86 h48 q12 40 20 80 h-60 q-12 -36 -8 -80 z"), GRIP);
  brush.solid(svg("M-15 8 h30 l6 66 h-42 z"), STEEL);
  brush.solid(svg("M-28 58 q28 -14 56 0 v38 q-28 12 -56 0 z"), STEEL);
  brush.outline(svg("M-10 54 v44 M10 54 v44"), 3);
  brush.solid(svg("M-4 -6 h8 v16 h-8 z"), GRIP);
  brush.solid(oval(0, 14, 11, 8), INK);
  brush.solid(svg("M-30 106 q4 -16 22 -12 q34 -8 52 14 q16 26 2 46 h-62 q-24 -20 -14 -48 z"), SKIN);
  brush.outline(svg("M-24 124 q22 -8 40 2 M-22 140 q20 -6 36 2"), 3);
  ctx.restore();
}

export function drawCrosshair(ctx: Canvas, { x, y }: Point) {
  for (const [color, width] of [
    [INK, 6],
    ["#ffffff", 2.5],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      ctx.moveTo(x + dx * 9, y + dy * 9);
      ctx.lineTo(x + dx * 21, y + dy * 21);
    }
    ctx.stroke();
  }
}
