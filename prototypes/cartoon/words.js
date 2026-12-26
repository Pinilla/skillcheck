import { INK } from "./brush.js";

const FONT = '"Trebuchet MS", "Arial Black", sans-serif';
export const CREAM = "#fff4dc";
export const GOLD = "#f2c14e";
export const RED = "#ff5a4a";
export const GREEN = "#6fe07a";

export function drawWords(ctx, text, at, { size = 24, color = CREAM, align = "center" } = {}) {
  setFont(ctx, size, align);
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.24;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, at.x, at.y);
  ctx.fillStyle = color;
  ctx.fillText(text, at.x, at.y);
}

export function drawPlainWords(ctx, text, at, { size = 24, color = INK, align = "center" } = {}) {
  setFont(ctx, size, align);
  ctx.fillStyle = color;
  ctx.fillText(text, at.x, at.y);
}

export function widthOf(ctx, text, size) {
  setFont(ctx, size, "left");
  return ctx.measureText(text).width;
}

export function drawTyped(ctx, parts, at, { size, colors, faded = 1 }) {
  const pieces = [
    { text: parts.typed, color: colors.typed, alpha: 1 },
    { text: parts.next, color: parts.typo ? RED : colors.next, alpha: 1, underlined: true },
    { text: parts.rest, color: colors.rest, alpha: faded },
  ];
  let x = at.x;
  for (const { text, color, alpha, underlined } of pieces) {
    const width = widthOf(ctx, text, size);
    ctx.globalAlpha = alpha;
    drawPlainWords(ctx, text, { x, y: at.y }, { size, color, align: "left" });
    if (underlined && width > 0) {
      ctx.fillRect(x, at.y + size * 0.52, width, size * 0.12);
    }
    ctx.globalAlpha = 1;
    x += width;
  }
}

export function wrappedLines(ctx, text, size, widest) {
  const lines = [];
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

function setFont(ctx, size, align) {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
}
