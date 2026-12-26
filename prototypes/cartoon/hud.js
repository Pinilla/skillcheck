import { INK } from "./brush.js";
import { CREAM, GOLD, RED, drawWords } from "./words.js";

const BAR = { x: 200, y: 8, width: 560, height: 16 };
const LOW_TIME = 0.25;
const RIM = 3;

export function drawHud(ctx, { timeLeft, hint = "", signal = "", efficiency }) {
  drawTimer(ctx, timeLeft);
  if (hint !== "") {
    drawWords(ctx, hint, { x: 18, y: 42 }, { size: 20, align: "left" });
  }
  if (efficiency !== undefined) {
    drawWords(ctx, `${efficiency}%`, { x: 940, y: 40 }, { size: 28, color: GOLD, align: "right" });
  }
  if (signal !== "") {
    drawWords(ctx, signal, { x: 480, y: 74 }, { size: 44, color: CREAM });
  }
}

function drawTimer(ctx, share) {
  const left = Math.max(0, Math.min(1, share));
  drawPill(ctx, BAR.x, BAR.y, BAR.width, BAR.height, left, left <= LOW_TIME ? RED : GOLD);
}

export function drawPill(ctx, x, y, width, height, share, color) {
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, height / 2);
  ctx.fill();
  const inside = height - RIM * 2;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x + RIM, y + RIM, Math.max(inside, (width - RIM * 2) * share), inside, inside / 2);
  ctx.fill();
}
