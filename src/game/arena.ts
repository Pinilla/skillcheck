import type { Effects } from "./effects.ts";
import type { Point } from "./geometry.ts";

export const ARENA = { width: 960, height: 540 } as const;

export function mirroredVertically(point: Point): Point {
  return { x: point.x, y: ARENA.height - point.y };
}

export function aimPoint(position: Point, effects: Effects): Point {
  return effects.has("confused") ? mirroredVertically(position) : position;
}
