import { INK, at, createBrush, svg } from "./brush.js";
import { createHero } from "./heroes.js";
import { HEIGHT, WIDTH, paintedOnce } from "./still.js";
import { CREAM, GOLD, drawWords, wrappedLines } from "./words.js";

export const INTRO_MS = 3200;

const COUNT_MS = 600;
const COUNTS = 3;
const OPENING_MS = 520;
const FOLDS = 8;
const CLOTH = "#b8323c";
const FOLD = "#8d2234";

const drawLeftHalf = paintedOnce(paintCurtainHalf);

export function createCurtain({ title, text, hero, startWord = "GO!" }) {
  const performer = createHero(hero, { place: at(340, 500), scale: 1.35 });
  let shownCount;

  function countAt(leftMs, nowMs) {
    const count = Math.max(0, Math.ceil(leftMs / COUNT_MS));
    if (count <= COUNTS && count !== shownCount) {
      shownCount = count;
      performer.cheer(nowMs);
    }
    return count;
  }

  return {
    draw(ctx, sinceOpenedMs) {
      const leftMs = INTRO_MS - sinceOpenedMs;
      const opening = Math.min(1, Math.max(0, -leftMs / OPENING_MS));
      if (opening >= 1) {
        return;
      }
      const count = countAt(leftMs, sinceOpenedMs);
      const open = 1 - (1 - opening) ** 3;
      drawHalf(ctx, drawLeftHalf, open, 1);
      drawHalf(ctx, drawLeftHalf, open, -1);
      ctx.globalAlpha = 1 - opening;
      performer.advance(sinceOpenedMs);
      performer.draw(ctx, sinceOpenedMs);
      drawTitle(ctx, title, text, Math.min(1, sinceOpenedMs / 380));
      if (count <= COUNTS) {
        const size = 120 + 50 * ((((leftMs % COUNT_MS) + COUNT_MS) % COUNT_MS) / COUNT_MS) ** 3;
        const word = count === 0 ? startWord : `${count}`;
        drawWords(ctx, word, at(640, 380), { size: count === 0 ? 96 : size, color: GOLD });
      }
      ctx.globalAlpha = 1;
    },
  };
}

function drawTitle(ctx, title, text, dropped) {
  const lift = (1 - dropped) ** 2 * -180;
  drawWords(ctx, title, at(480, 92 + lift), { size: 54, color: CREAM });
  wrappedLines(ctx, text, 22, 720).forEach((line, index) => {
    drawWords(ctx, line, at(480, 150 + index * 30 + lift), { size: 22, color: GOLD });
  });
}

function drawHalf(ctx, drawCloth, open, side) {
  ctx.save();
  if (side < 0) {
    ctx.translate(WIDTH, 0);
  }
  ctx.scale(side * (1 - open), 1);
  drawCloth(ctx);
  ctx.restore();
}

function paintCurtainHalf(ctx) {
  const brush = createBrush(ctx);
  const width = WIDTH / 2;
  const fold = width / FOLDS;
  ctx.fillStyle = CLOTH;
  ctx.fillRect(0, 0, width, HEIGHT);
  ctx.fillStyle = FOLD;
  for (let index = 0; index < FOLDS; index++) {
    const x = index * fold;
    ctx.fill(svg(`M${x} 0 H${x + 14} Q${x + 34} 270 ${x + 20} 540 H${x} Q${x + 8} 270 ${x} 0 z`));
  }
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, HEIGHT - 30, width, 14);
  brush.outline(svg(`M0 ${HEIGHT - 31} H${width} M0 ${HEIGHT - 15} H${width}`));
  ctx.fillStyle = INK;
  ctx.fillRect(width - 3, 0, 3, HEIGHT);
}
