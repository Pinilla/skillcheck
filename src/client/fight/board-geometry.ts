import { BOARD_SIZE } from "../../game/fight/board.ts";
import type { Point } from "../../game/geometry.ts";

export const TILE = 40;
export const BOARD_ORIGIN = { x: 10, y: 10 };
export const BOARD_PIXELS = BOARD_SIZE * TILE;
export const BOARD_EXTENT = BOARD_ORIGIN.x * 2 + BOARD_PIXELS;

export function tileCenter(tile: Point): Point {
  return {
    x: BOARD_ORIGIN.x + tile.x * TILE + TILE / 2,
    y: BOARD_ORIGIN.y + tile.y * TILE + TILE / 2,
  };
}

export function tileCorner(tile: Point): Point {
  return { x: BOARD_ORIGIN.x + tile.x * TILE, y: BOARD_ORIGIN.y + tile.y * TILE };
}

export function tileAt(point: Point): Point | undefined {
  const tile = {
    x: Math.floor((point.x - BOARD_ORIGIN.x) / TILE),
    y: Math.floor((point.y - BOARD_ORIGIN.y) / TILE),
  };
  const inside = tile.x >= 0 && tile.y >= 0 && tile.x < BOARD_SIZE && tile.y < BOARD_SIZE;
  return inside ? tile : undefined;
}
