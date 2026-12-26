import { ARENA } from "../../game/arena.ts";
import type { Canvas } from "./brush.ts";

export const WIDTH = ARENA.width;
export const HEIGHT = ARENA.height;

const DENSITY = 2;

export function paintedOnce(paint: (ctx: Canvas) => void): (target: Canvas) => void {
  let painted: HTMLCanvasElement | undefined;
  return (target) => {
    painted ??= paintedCanvas(paint);
    target.drawImage(painted, 0, 0, WIDTH, HEIGHT);
  };
}

function paintedCanvas(paint: (ctx: Canvas) => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * DENSITY;
  canvas.height = HEIGHT * DENSITY;
  const ctx = contextOf(canvas);
  ctx.scale(DENSITY, DENSITY);
  paint(ctx);
  return canvas;
}

export function contextOf(canvas: HTMLCanvasElement): Canvas {
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("This browser can't draw on a canvas.");
  }
  return ctx;
}

export function vertical(
  ctx: Canvas,
  top: number,
  bottom: number,
  colors: readonly string[],
): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
  return gradient;
}

export function dim(ctx: Canvas, strength: number) {
  ctx.fillStyle = `rgba(8, 3, 16, ${strength})`;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

export function drawCard(ctx: Canvas, x: number, y: number, width: number, height: number) {
  ctx.fillStyle = "#33234c";
  ctx.strokeStyle = "#1c1226";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 26);
  ctx.fill();
  ctx.stroke();
}
