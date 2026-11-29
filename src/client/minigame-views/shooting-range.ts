import { Graphics } from "pixi.js";
import type { Point } from "../../game/geometry.ts";
import { TARGET_RINGS } from "../../game/minigames/targets.ts";
import { PALETTE } from "../palette.ts";
import { traceArenaBelow, traceArenaOutline } from "./arena-shapes.ts";

const HORIZON_Y = 330;
const CROSSHAIR_SIZE = 14;
const BULLET_HOLE_RADIUS = 5;
const BLIND_DARKNESS_ALPHA = 0.8;

export function drawRangeBackdrop(): Graphics {
  const backdrop = traceArenaOutline(new Graphics()).fill(PALETTE.sky);
  traceArenaBelow(backdrop, HORIZON_Y).fill(PALETTE.ground);
  return traceArenaOutline(backdrop).stroke({ width: 3, color: PALETTE.panelEdge });
}

export function drawRangeDarkness(): Graphics {
  return traceArenaOutline(new Graphics()).fill({
    color: PALETTE.darkness,
    alpha: BLIND_DARKNESS_ALPHA,
  });
}

export function drawTarget(center: Point, radius: number): Graphics {
  const target = new Graphics();
  traceTarget(target, center, radius);
  return target;
}

export function traceTarget(graphics: Graphics, center: Point, radius: number): Graphics {
  const outermostFirst = [...TARGET_RINGS].reverse();
  outermostFirst.forEach((ring, index) => {
    const color = index % 2 === 0 ? PALETTE.targetRing : PALETTE.targetCenter;
    graphics.circle(center.x, center.y, radius * ring.radiusFraction).fill(color);
  });
  return graphics;
}

export function drawShotMarks(
  marks: Graphics,
  shots: readonly Point[],
  crosshair: Point | undefined,
) {
  marks.clear();
  for (const shot of shots) {
    marks.circle(shot.x, shot.y, BULLET_HOLE_RADIUS).fill(PALETTE.bulletHole);
  }
  if (crosshair !== undefined) {
    traceCrosshair(marks, crosshair);
  }
}

function traceCrosshair(marks: Graphics, at: Point) {
  marks
    .moveTo(at.x - CROSSHAIR_SIZE, at.y)
    .lineTo(at.x + CROSSHAIR_SIZE, at.y)
    .moveTo(at.x, at.y - CROSSHAIR_SIZE)
    .lineTo(at.x, at.y + CROSSHAIR_SIZE)
    .stroke({ width: 2, color: PALETTE.crosshair })
    .circle(at.x, at.y, CROSSHAIR_SIZE * 0.6)
    .stroke({ width: 2, color: PALETTE.crosshair });
}
