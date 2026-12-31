import type { Point } from "../../game/geometry.ts";
import { INK, type Canvas } from "./brush.ts";
import { CREAM, RED } from "./colors.ts";

export type WordStyle = {
  size: number;
  color?: string;
  align?: CanvasTextAlign;
};

export type TypedText = {
  typed: string;
  next: string;
  rest: string;
  msSinceTypo: number | undefined;
};

export type TypedStyle = {
  size: number;
  colors: { typed: string; next: string; rest: string };
  faded?: number;
};

export const FONT = '"Trebuchet MS", "Arial Black", sans-serif';

const TYPO_FLASH_MS = 220;

export function drawWords(
  ctx: Canvas,
  text: string,
  at: Point,
  { size, color = CREAM, align = "center" }: WordStyle,
) {
  setFont(ctx, size, align);
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.24;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, at.x, at.y);
  ctx.fillStyle = color;
  ctx.fillText(text, at.x, at.y);
}

export function drawPlainWords(
  ctx: Canvas,
  text: string,
  at: Point,
  { size, color = INK, align = "center" }: WordStyle,
) {
  setFont(ctx, size, align);
  ctx.fillStyle = color;
  ctx.fillText(text, at.x, at.y);
}

export function widthOf(ctx: Canvas, text: string, size: number): number {
  setFont(ctx, size, "left");
  return ctx.measureText(text).width;
}

export function drawTyped(
  ctx: Canvas,
  { typed, next, rest, msSinceTypo = Infinity }: TypedText,
  at: Point,
  { size, colors, faded = 1 }: TypedStyle,
) {
  const nextX = at.x + widthOf(ctx, typed, size);
  const nextWidth = widthOf(ctx, next, size);
  const drawPart = (text: string, x: number, color: string) =>
    drawPlainWords(ctx, text, { x, y: at.y }, { size, color, align: "left" });
  drawPart(typed, at.x, colors.typed);
  drawPart(next, nextX, msSinceTypo < TYPO_FLASH_MS ? RED : colors.next);
  if (nextWidth > 0) {
    ctx.fillRect(nextX, at.y + size * 0.52, nextWidth, size * 0.12);
  }
  ctx.globalAlpha = faded;
  drawPart(rest, nextX + nextWidth, colors.rest);
  ctx.globalAlpha = 1;
}

export function wrappedLines(ctx: Canvas, text: string, size: number, widest: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line !== "" && widthOf(ctx, `${line} ${word}`, size) > widest) {
      lines.push(`${line} `);
      line = word;
    } else {
      line = line === "" ? word : `${line} ${word}`;
    }
  }
  return [...lines, line];
}

function setFont(ctx: Canvas, size: number, align: CanvasTextAlign) {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
}
