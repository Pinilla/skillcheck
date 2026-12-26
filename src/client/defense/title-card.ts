import type { Attack } from "../../game/defenses/attacks.ts";
import { DEFENSE_INTRO_MS } from "../../game/defenses/defense.ts";
import { clampToUnit } from "../../game/geometry.ts";
import { at, type Canvas } from "../art/brush.ts";
import { GOLD, LILAC } from "../art/colors.ts";
import { createCountdown } from "../art/countdown.ts";
import { drawCard } from "../art/still.ts";
import { drawWords, wrappedLines } from "../art/words.ts";

export type TitleCard = {
  draw(ctx: Canvas, sinceOpenedMs: number): void;
};

const FADE_MS = 600;
const LINE_HEIGHT = 30;

export function createTitleCard(attack: Attack, onCount: () => void): TitleCard {
  const countdown = createCountdown({ at: at(800, 300), startWord: "GO!", onCount });
  return {
    draw(ctx, sinceOpenedMs) {
      const leftMs = DEFENSE_INTRO_MS - sinceOpenedMs;
      const fading = clampToUnit(-leftMs / FADE_MS);
      if (fading >= 1) {
        return;
      }
      ctx.globalAlpha = 1 - fading;
      drawAttackText(ctx, attack);
      countdown.draw(ctx, leftMs);
      ctx.globalAlpha = 1;
    },
  };
}

function drawAttackText(ctx: Canvas, { title, instructions, controls }: Attack) {
  const lines = wrappedLines(ctx, instructions, 22, 660);
  drawCard(ctx, 110, 40, 740, 112 + lines.length * LINE_HEIGHT);
  drawWords(ctx, title, at(480, 82), { size: 46, color: GOLD });
  lines.forEach((line, index) => {
    drawWords(ctx, line, at(480, 126 + index * LINE_HEIGHT), { size: 22 });
  });
  const controlsY = 128 + lines.length * LINE_HEIGHT;
  drawWords(ctx, `Use ${controls}.`, at(480, controlsY), { size: 16, color: LILAC });
}
