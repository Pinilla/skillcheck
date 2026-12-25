import type { Graphics } from "pixi.js";
import type { Point } from "../../game/geometry.ts";
import type { LaneKey } from "../../game/minigames/rhythm.ts";

const ARROW_UP: readonly Point[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0.42, y: 0 },
  { x: 0.42, y: 1 },
  { x: -0.42, y: 1 },
  { x: -0.42, y: 0 },
  { x: -1, y: 0 },
];

const QUARTER_TURNS: Record<LaneKey, number> = {
  ArrowUp: 0,
  ArrowRight: 1,
  ArrowDown: 2,
  ArrowLeft: 3,
};

export function traceArrow(
  graphics: Graphics,
  key: LaneKey,
  center: Point,
  halfSize: number,
): Graphics {
  const corners = ARROW_UP.map((corner) => turned(corner, QUARTER_TURNS[key]));
  return graphics.poly(
    corners.map(({ x, y }) => ({ x: center.x + x * halfSize, y: center.y + y * halfSize })),
  );
}

function turned(point: Point, quarterTurns: number): Point {
  let result = point;
  for (let turn = 0; turn < quarterTurns; turn++) {
    result = { x: -result.y, y: result.x };
  }
  return result;
}
