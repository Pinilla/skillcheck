import { createActor } from "./art/actor.ts";
import { INK, at, type Canvas } from "./art/brush.ts";
import { CREAM, GOLD } from "./art/colors.ts";
import { sharedCave } from "./art/cave.ts";
import { createDragon } from "./art/dragon.ts";
import { createHero, type Hero } from "./art/heroes.ts";
import { HEIGHT, WIDTH } from "./art/still.ts";
import { drawWords, wrappedLines } from "./art/words.ts";
import { button, element, showScene } from "./dom.ts";
import type { Screen, Size } from "./screen.ts";

export type TitleScreen = { close(): void };

export type TitleChoices = {
  onCreateRoom(): void;
  onPractice(): void;
};

type TitleCast = {
  draw(ctx: Canvas, nowMs: number): void;
};

const TITLE = "SKILL CHECK";
const SUBTITLE = "Make a room and send the link to your friends, or practice alone.";
const CHEER_EVERY_MS = 1700;
const FOOTER_HEIGHT = 170;
const BAR = { width: 320, height: 20, top: 22, periodMs: 1600 };
const SWEET_SPOT = { start: 0.55, end: 0.75, color: "#58b85c" };
const CRIT_SPOT = { start: 0.62, end: 0.68, color: GOLD };
const NEEDLE_WIDTH = 5;

export function showTitleScreen(
  screen: Screen,
  ui: HTMLElement,
  choices: TitleChoices,
): TitleScreen {
  const cast = createTitleCast();
  const hide = screen.show((ctx, size, nowMs) => {
    drawCovering(ctx, size, () => cast.draw(ctx, nowMs));
    drawTitle(ctx, size);
    drawFooter(ctx, size, nowMs);
  });
  ui.replaceChildren(
    element("div", { className: "title-actions" }, [
      button("Create a room", choices.onCreateRoom),
      button("Practice", choices.onPractice, "button secondary"),
    ]),
  );
  showScene("title");
  return {
    close() {
      hide();
      ui.replaceChildren();
    },
  };
}

function createTitleCast(): TitleCast {
  const dragon = createActor({ character: createDragon(), place: at(560, 402), scale: 0.76 });
  const heroes: readonly Hero[] = [
    createHero("gunslinger", { place: at(252, 392), scale: 0.86 }),
    createHero("bard", { place: at(826, 392), scale: 0.86, facing: -1 }),
    createHero("troll", { place: at(140, 420), scale: 0.95 }),
    createHero("carnie", { place: at(362, 424), scale: 0.86 }),
    createHero("surgeon", { place: at(730, 424), scale: 0.86, facing: -1 }),
  ];
  let cheers = 0;

  function cheerInTurn(nowMs: number) {
    const due = Math.floor(nowMs / CHEER_EVERY_MS);
    if (due !== cheers) {
      cheers = due;
      heroes[due % heroes.length]?.cheer(nowMs);
    }
  }

  return {
    draw(ctx, nowMs) {
      cheerInTurn(nowMs);
      sharedCave().drawBehind(ctx, nowMs);
      for (const actor of [dragon, ...heroes]) {
        actor.draw(ctx, nowMs);
      }
    },
  };
}

function drawCovering(ctx: Canvas, { width, height }: Size, draw: () => void) {
  const scale = Math.max(width / WIDTH, height / HEIGHT);
  ctx.save();
  ctx.translate((width - WIDTH * scale) / 2, (height - HEIGHT * scale) / 2);
  ctx.scale(scale, scale);
  draw();
  ctx.restore();
}

function drawTitle(ctx: Canvas, { width }: Size) {
  const size = Math.min(92, width / 7.5);
  drawWords(ctx, TITLE, at(width / 2, 24 + size * 0.6), { size, color: GOLD });
}

function drawFooter(ctx: Canvas, { width, height }: Size, nowMs: number) {
  const top = height - FOOTER_HEIGHT;
  const middle = width / 2;
  ctx.fillStyle = "rgba(28, 18, 38, 0.78)";
  ctx.fillRect(0, top, width, FOOTER_HEIGHT);
  drawSkillCheckBar(ctx, middle - BAR.width / 2, top + BAR.top, nowMs);
  const lines = wrappedLines(ctx, SUBTITLE, 16, width - 40);
  lines.forEach((line, index) => {
    const y = top + 78 + (index - (lines.length - 1) / 2) * 21;
    drawWords(ctx, line, at(middle, y), { size: 16, color: CREAM });
  });
}

function drawSkillCheckBar(ctx: Canvas, left: number, top: number, nowMs: number) {
  ctx.fillStyle = INK;
  ctx.fillRect(left - 4, top - 4, BAR.width + 8, BAR.height + 8);
  ctx.fillStyle = "#4b3670";
  ctx.fillRect(left, top, BAR.width, BAR.height);
  for (const { start, end, color } of [SWEET_SPOT, CRIT_SPOT]) {
    ctx.fillStyle = color;
    ctx.fillRect(left + start * BAR.width, top, (end - start) * BAR.width, BAR.height);
  }
  const needleX = left + sweepShare(nowMs) * (BAR.width - NEEDLE_WIDTH);
  ctx.fillStyle = INK;
  ctx.fillRect(needleX - 3, top - 9, NEEDLE_WIDTH + 6, BAR.height + 18);
  ctx.fillStyle = CREAM;
  ctx.fillRect(needleX, top - 6, NEEDLE_WIDTH, BAR.height + 12);
}

function sweepShare(nowMs: number): number {
  const phase = (nowMs % BAR.periodMs) / BAR.periodMs;
  return phase < 0.5 ? phase * 2 : 2 - phase * 2;
}
