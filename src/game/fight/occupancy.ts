import type { Point } from "../geometry.ts";
import {
  ALL_FACINGS,
  dragonFits,
  isOnBoard,
  isUnderDragon,
  sameTile,
  step,
  tileKey,
} from "./board.ts";
import type { FightState, Imp } from "./state.ts";

export function isRubble(state: FightState, tile: Point): boolean {
  return state.rubble.some((rock) => sameTile(rock, tile));
}

export function impAt(state: FightState, tile: Point): Imp | undefined {
  return state.imps.find((imp) => sameTile(imp.tile, tile));
}

export function isStandable(state: FightState, tile: Point): boolean {
  return (
    isOnBoard(tile) &&
    !isUnderDragon(state.dragon.corner, tile) &&
    !state.fighters.some((fighter) => sameTile(fighter.tile, tile)) &&
    impAt(state, tile) === undefined &&
    !isRubble(state, tile)
  );
}

export function isRoomForDragon(state: FightState, corner: Point): boolean {
  return (
    dragonFits(corner) &&
    !state.fighters.some((fighter) => isUnderDragon(corner, fighter.tile)) &&
    !state.imps.some((imp) => isUnderDragon(corner, imp.tile))
  );
}

export function nearestStandable(state: FightState, from: Point): Point | undefined {
  const seen = new Set([tileKey(from)]);
  let frontier = [from];
  while (frontier.length > 0) {
    const found = frontier.find((tile) => isStandable(state, tile));
    if (found !== undefined) {
      return found;
    }
    frontier = frontier.flatMap((tile) =>
      ALL_FACINGS.map((facing) => step(tile, facing)).filter((next) => {
        const fresh = isOnBoard(next) && !seen.has(tileKey(next));
        seen.add(tileKey(next));
        return fresh;
      }),
    );
  }
  return undefined;
}
