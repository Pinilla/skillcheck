import { ARENA } from "../game/arena.ts";
import type { Point } from "../game/geometry.ts";

export type ArenaFit = { x: number; y: number; scale: number };

const MARGIN = 24;

export function fitArena(viewWidth: number, viewHeight: number): ArenaFit {
  const scale = Math.min(
    (viewWidth - MARGIN * 2) / ARENA.width,
    (viewHeight - MARGIN * 2) / ARENA.height,
  );
  return {
    x: Math.round((viewWidth - ARENA.width * scale) / 2),
    y: Math.round((viewHeight - ARENA.height * scale) / 2),
    scale,
  };
}

export function viewToArena(fit: ArenaFit, viewPoint: Point): Point {
  return { x: (viewPoint.x - fit.x) / fit.scale, y: (viewPoint.y - fit.y) / fit.scale };
}

export function arenaToView(fit: ArenaFit, arenaPoint: Point): Point {
  return { x: fit.x + arenaPoint.x * fit.scale, y: fit.y + arenaPoint.y * fit.scale };
}
