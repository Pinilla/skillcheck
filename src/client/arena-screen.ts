import { ARENA } from "../game/arena.ts";
import type { Point } from "../game/geometry.ts";
import type { Canvas } from "./art/brush.ts";
import { fitArena, viewToArena, type ArenaFit } from "./arena-layout.ts";
import type { Screen } from "./screen.ts";

export type ScreenFit = (screenWidth: number, screenHeight: number) => ArenaFit;

const CORNER_RADIUS = 14;

export function showInArena(
  screen: Screen,
  draw: (ctx: Canvas, nowMs: number) => void,
  fitScreen: ScreenFit = fitArena,
): () => void {
  return screen.show((ctx, { width, height }, nowMs) => {
    const { x, y, scale } = fitScreen(width, height);
    if (scale <= 0) {
      return;
    }
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.roundRect(0, 0, ARENA.width, ARENA.height, CORNER_RADIUS);
    ctx.clip();
    draw(ctx, nowMs);
  });
}

export function arenaPointOf(screen: Screen, event: PointerEvent): Point {
  const { width, height } = screen.size();
  return viewToArena(fitArena(width, height), screen.pointOf(event));
}
