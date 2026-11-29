import type { Point } from "./geometry.ts";

export const ARENA = { width: 960, height: 540 } as const;

export function mirroredHorizontally(point: Point): Point {
  return { x: ARENA.width - point.x, y: point.y };
}

export function mirroredThroughCenter(point: Point): Point {
  return { x: ARENA.width - point.x, y: ARENA.height - point.y };
}
