import type { Point } from "../../game/geometry.ts";
import { playSound } from "../sound/effects.ts";
import type { Canvas } from "./brush.ts";
import { GOLD } from "./colors.ts";
import { drawWords } from "./words.ts";

export type Countdown = {
  draw(ctx: Canvas, leftMs: number): void;
};

export type CountdownOptions = {
  at: Point;
  startWord: string;
  onCount(): void;
};

const COUNTS = 3;
const COUNT_MS = 600;
const NUMBER_SIZE = 120;
const WORD_SIZE = 96;
const PULSE = 50;

export function createCountdown({ at, startWord, onCount }: CountdownOptions): Countdown {
  let shownCount: number | undefined;

  function announce(count: number) {
    if (count !== shownCount) {
      shownCount = count;
      playSound(count === 0 ? "go" : "tick");
      onCount();
    }
  }

  return {
    draw(ctx, leftMs) {
      if (leftMs > COUNTS * COUNT_MS) {
        return;
      }
      const count = Math.max(0, Math.ceil(leftMs / COUNT_MS));
      announce(count);
      if (count === 0) {
        drawWords(ctx, startWord, at, { size: WORD_SIZE, color: GOLD });
        return;
      }
      const size = NUMBER_SIZE + PULSE * ((leftMs / COUNT_MS) % 1) ** 3;
      drawWords(ctx, `${count}`, at, { size, color: GOLD });
    },
  };
}
