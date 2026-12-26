import type { Point } from "../../game/geometry.ts";
import type { ScoringEvent, ScoringTone } from "../../game/minigames/minigame.ts";
import { at, type Canvas } from "./brush.ts";
import { CREAM, GOLD, GREEN, RED } from "./colors.ts";
import { createEffects } from "./effects.ts";

export type Popups = {
  showNew(events: readonly ScoringEvent[], nowMs: number): void;
  announce(text: string, nowMs: number): void;
  draw(ctx: Canvas, nowMs: number): void;
};

export const TONE_COLORS: Record<ScoringTone, string> = {
  gain: GREEN,
  loss: RED,
  neutral: CREAM,
};

const STAGGER_MS = 260;
const STACK_GAP = 38;
const CENTER: Point = at(480, 270);
const TEXT_SIZE = 27;
const ANNOUNCEMENT_SIZE = 90;

export function createPopups(): Popups {
  const effects = createEffects();
  let shownCount = 0;
  let lastStartMs = 0;
  return {
    showNew(events, nowMs) {
      events.slice(shownCount).forEach(({ text, tone, at: place = CENTER }, index) => {
        lastStartMs = nowMs + index * STAGGER_MS;
        const lifted = at(place.x, place.y - index * STACK_GAP);
        effects.say(lifted, lastStartMs, text, TONE_COLORS[tone], TEXT_SIZE);
      });
      shownCount = events.length;
    },
    announce(text, nowMs) {
      const startMs = Math.max(nowMs, lastStartMs + STAGGER_MS);
      effects.say(CENTER, startMs, text, GOLD, ANNOUNCEMENT_SIZE);
    },
    draw: (ctx, nowMs) => effects.draw(ctx, nowMs),
  };
}
