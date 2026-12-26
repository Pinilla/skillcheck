import type { ClassId } from "../../game/abilities.ts";
import { clampToUnit } from "../../game/geometry.ts";
import { INK, at, createBrush, svg, type Canvas } from "./brush.ts";
import { CREAM, GOLD } from "./colors.ts";
import { createCountdown } from "./countdown.ts";
import { createHero } from "./heroes.ts";
import { HEIGHT, WIDTH, paintedOnce } from "./still.ts";
import { drawWords, wrappedLines } from "./words.ts";

export type Curtain = {
  draw(ctx: Canvas, sinceOpenedMs: number): void;
};

export type CurtainOptions = {
  title: string;
  text: string;
  introMs: number;
  startWord: string;
  hero: ClassId;
};

const OPENING_MS = 520;
const DROP_IN_MS = 380;
const DROP_HEIGHT = 180;
const FOLDS = 8;
const CLOTH = "#b8323c";
const FOLD = "#8d2234";

const drawLeftHalf = paintedOnce(paintLeftHalf);

export function createCurtain(options: CurtainOptions): Curtain {
  const { title, text, introMs, startWord } = options;
  const hero = createHero(options.hero, { place: at(340, 500), scale: 1.15 });
  let latestMs = 0;
  const countdown = createCountdown({
    at: at(640, 380),
    startWord,
    onCount: () => hero.cheer(latestMs),
  });
  return {
    draw(ctx, sinceOpenedMs) {
      const leftMs = introMs - sinceOpenedMs;
      const opening = clampToUnit(-leftMs / OPENING_MS);
      if (opening >= 1) {
        return;
      }
      latestMs = sinceOpenedMs;
      drawCloth(ctx, 1 - (1 - opening) ** 3);
      ctx.globalAlpha = 1 - opening;
      hero.draw(ctx, sinceOpenedMs);
      drawTitle(ctx, title, text, clampToUnit(sinceOpenedMs / DROP_IN_MS));
      countdown.draw(ctx, leftMs);
      ctx.globalAlpha = 1;
    },
  };
}

function drawTitle(ctx: Canvas, title: string, text: string, dropped: number) {
  const lift = (1 - dropped) ** 2 * -DROP_HEIGHT;
  drawWords(ctx, title, at(480, 92 + lift), { size: 54, color: CREAM });
  wrappedLines(ctx, text, 22, 720).forEach((line, index) => {
    drawWords(ctx, line, at(480, 150 + index * 30 + lift), { size: 22, color: GOLD });
  });
}

function drawCloth(ctx: Canvas, open: number) {
  ctx.save();
  ctx.scale(1 - open, 1);
  drawLeftHalf(ctx);
  ctx.restore();
  ctx.save();
  ctx.translate(WIDTH, 0);
  ctx.scale(open - 1, 1);
  drawLeftHalf(ctx);
  ctx.restore();
}

function paintLeftHalf(ctx: Canvas) {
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
