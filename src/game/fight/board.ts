import type { Point } from "../geometry.ts";

export type Facing = "north" | "east" | "south" | "west";

export const BOARD_SIZE = 12;
export const DRAGON_SIZE = 3;

const STEPS: Record<Facing, Point> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
};

const OPPOSITE: Record<Facing, Facing> = {
  north: "south",
  east: "west",
  south: "north",
  west: "east",
};

export const ALL_FACINGS: readonly Facing[] = ["north", "east", "south", "west"];

export function step(from: Point, facing: Facing): Point {
  return { x: from.x + STEPS[facing].x, y: from.y + STEPS[facing].y };
}

export function opposite(facing: Facing): Facing {
  return OPPOSITE[facing];
}

export function isOnBoard(tile: Point): boolean {
  return tile.x >= 0 && tile.y >= 0 && tile.x < BOARD_SIZE && tile.y < BOARD_SIZE;
}

export function sameTile(first: Point, second: Point): boolean {
  return first.x === second.x && first.y === second.y;
}

export function tileKey(tile: Point): string {
  return `${tile.x},${tile.y}`;
}

export function dragonTiles(corner: Point): Point[] {
  const tiles: Point[] = [];
  for (let y = 0; y < DRAGON_SIZE; y++) {
    for (let x = 0; x < DRAGON_SIZE; x++) {
      tiles.push({ x: corner.x + x, y: corner.y + y });
    }
  }
  return tiles;
}

export function dragonFits(corner: Point): boolean {
  return (
    corner.x >= 0 &&
    corner.y >= 0 &&
    corner.x + DRAGON_SIZE <= BOARD_SIZE &&
    corner.y + DRAGON_SIZE <= BOARD_SIZE
  );
}

export function isUnderDragon(corner: Point, tile: Point): boolean {
  return (
    tile.x >= corner.x &&
    tile.y >= corner.y &&
    tile.x < corner.x + DRAGON_SIZE &&
    tile.y < corner.y + DRAGON_SIZE
  );
}

export function biteReach(corner: Point, facing: Facing): Point[] {
  return tilesBeyondSide(corner, facing, 2, 1);
}

export function tailZone(corner: Point, facing: Facing): Point[] {
  return tilesBeyondSide(corner, opposite(facing), 2, 0);
}

export function tileDistance(first: Point, second: Point): number {
  return Math.max(Math.abs(first.x - second.x), Math.abs(first.y - second.y));
}

export function distanceToDragon(corner: Point, tile: Point): number {
  return Math.min(...dragonTiles(corner).map((part) => tileDistance(part, tile)));
}

export function distanceToTiles(tiles: readonly Point[], tile: Point): number {
  return Math.min(Infinity, ...tiles.map((part) => tileDistance(part, tile)));
}

export function facingToward(corner: Point, target: Point, current: Facing): Facing {
  const dx = target.x - (corner.x + 1);
  const dy = target.y - (corner.y + 1);
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx > 0 ? "east" : "west";
  }
  if (Math.abs(dy) > Math.abs(dx)) {
    return dy > 0 ? "south" : "north";
  }
  const horizontal: Facing = dx > 0 ? "east" : "west";
  return current === horizontal ? horizontal : dy > 0 ? "south" : "north";
}

export function walkingCosts(
  from: Point,
  maxCost: number,
  isBlocked: (tile: Point) => boolean,
): Map<string, number> {
  const costs = new Map<string, number>([[tileKey(from), 0]]);
  let frontier = [from];
  for (let cost = 1; cost <= maxCost && frontier.length > 0; cost++) {
    const next: Point[] = [];
    for (const tile of frontier) {
      for (const facing of ALL_FACINGS) {
        const neighbor = step(tile, facing);
        if (isOnBoard(neighbor) && !costs.has(tileKey(neighbor)) && !isBlocked(neighbor)) {
          costs.set(tileKey(neighbor), cost);
          next.push(neighbor);
        }
      }
    }
    frontier = next;
  }
  return costs;
}

function tilesBeyondSide(corner: Point, side: Facing, depth: number, spread: number): Point[] {
  const tiles: Point[] = [];
  for (let row = 1; row <= depth; row++) {
    for (let across = -spread; across < DRAGON_SIZE + spread; across++) {
      tiles.push(tileBeyondSide(corner, side, row, across));
    }
  }
  return tiles.filter(isOnBoard);
}

function tileBeyondSide(corner: Point, side: Facing, row: number, across: number): Point {
  switch (side) {
    case "north":
      return { x: corner.x + across, y: corner.y - row };
    case "south":
      return { x: corner.x + across, y: corner.y + DRAGON_SIZE - 1 + row };
    case "west":
      return { x: corner.x - row, y: corner.y + across };
    case "east":
      return { x: corner.x + DRAGON_SIZE - 1 + row, y: corner.y + across };
  }
}

export function flameCone(corner: Point, facing: Facing, depth: number): Point[] {
  const tiles: Point[] = [];
  for (let row = 1; row <= depth; row++) {
    const spread = row - 1;
    for (let across = -spread; across < DRAGON_SIZE + spread; across++) {
      tiles.push(tileBeyondSide(corner, facing, row, across));
    }
  }
  return tiles.filter(isOnBoard);
}

export function tilesBetween(from: Point, to: Point): Point[] {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) * 4;
  const between: Point[] = [];
  for (let index = 1; index < steps; index++) {
    const tile = {
      x: Math.round(from.x + ((to.x - from.x) * index) / steps),
      y: Math.round(from.y + ((to.y - from.y) * index) / steps),
    };
    const isEnd = sameTile(tile, from) || sameTile(tile, to);
    if (!isEnd && !between.some((seen) => sameTile(seen, tile))) {
      between.push(tile);
    }
  }
  return between;
}
