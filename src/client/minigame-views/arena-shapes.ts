import { Graphics } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import { PALETTE } from "../palette.ts";

export const ARENA_CORNER_RADIUS = 12;

export function drawArenaPanel(): Graphics {
  return traceArenaOutline(new Graphics())
    .fill(PALETTE.panel)
    .stroke({ width: 3, color: PALETTE.panelEdge });
}

export function traceArenaOutline(graphics: Graphics): Graphics {
  return graphics.roundRect(0, 0, ARENA.width, ARENA.height, ARENA_CORNER_RADIUS);
}

export function traceArenaBelow(graphics: Graphics, top: number): Graphics {
  const height = ARENA.height - top;
  return graphics
    .roundRect(0, top, ARENA.width, height, ARENA_CORNER_RADIUS)
    .rect(0, top, ARENA.width, Math.min(height, ARENA_CORNER_RADIUS));
}
