import type { Point } from "../geometry.ts";
import {
  ALL_FACINGS,
  biteReach,
  distanceToDragon,
  distanceToTiles,
  dragonFits,
  facingToward,
  isOnBoard,
  isUnderDragon,
  opposite,
  sameTile,
  step,
  tailZone,
} from "./board.ts";
import { FIGHT_SETTINGS } from "./rules.ts";
import {
  dragonCenter,
  knockOut,
  livingFighters,
  type Fighter,
  type FightState,
  type Note,
} from "./state.ts";

const DRAGON = FIGHT_SETTINGS.dragon;

export function runEnemyPhase(draft: FightState, note: Note) {
  draft.activeId = undefined;
  note("The dragon's turn.", { tile: dragonCenter(draft.dragon) });
  whipTail(draft, note);
  const target = biteTarget(draft);
  if (target !== undefined && draft.outcome === undefined) {
    approach(draft, target, note);
    bite(draft, target, note);
  }
  wearOff(draft);
}

function whipTail(draft: FightState, note: Note) {
  const zone = tailZone(draft.dragon.corner, draft.dragon.facing);
  const struck = livingFighters(draft).filter((fighter) =>
    zone.some((tile) => sameTile(tile, fighter.tile)),
  );
  for (const fighter of struck) {
    knockBack(draft, fighter);
    hurt(draft, fighter, DRAGON.tailWhip, note, (amount) => {
      return `Tail whip! ${fighter.name} takes ${amount} and is knocked back.`;
    });
  }
}

function knockBack(draft: FightState, fighter: Fighter) {
  const away = opposite(draft.dragon.facing);
  for (let pushed = 0; pushed < DRAGON.knockback; pushed++) {
    const next = step(fighter.tile, away);
    if (!isFree(draft, next)) {
      return;
    }
    fighter.tile = next;
  }
}

function isFree(draft: FightState, tile: Point): boolean {
  return (
    isOnBoard(tile) &&
    !isUnderDragon(draft.dragon.corner, tile) &&
    !draft.fighters.some((fighter) => sameTile(fighter.tile, tile))
  );
}

function biteTarget(draft: FightState): Fighter | undefined {
  const living = livingFighters(draft);
  const taunter = living.find((fighter) => fighter.taunting > 0);
  if (taunter !== undefined) {
    return taunter;
  }
  const distance = (fighter: Fighter) => distanceToDragon(draft.dragon.corner, fighter.tile);
  return living.reduce<Fighter | undefined>(
    (nearest, fighter) =>
      nearest === undefined || distance(fighter) < distance(nearest) ? fighter : nearest,
    undefined,
  );
}

function approach(draft: FightState, target: Fighter, note: Note) {
  const dragon = draft.dragon;
  const start = { corner: dragon.corner, facing: dragon.facing };
  for (let moved = 0; moved < DRAGON.stepsPerTurn; moved++) {
    const better = betterCorner(draft, target);
    if (better === undefined) {
      break;
    }
    dragon.corner = better;
  }
  dragon.facing = facingToward(dragon.corner, target.tile, dragon.facing);
  if (!sameTile(start.corner, dragon.corner)) {
    note(`The dragon stomps toward ${target.name}.`, { tile: dragonCenter(dragon) });
  } else if (start.facing !== dragon.facing) {
    note(`The dragon turns toward ${target.name}.`, { tile: dragonCenter(dragon) });
  }
}

function betterCorner(draft: FightState, target: Fighter): Point | undefined {
  const current = reachScore(draft, target, draft.dragon.corner);
  let best = { corner: undefined as Point | undefined, score: current };
  if (current === 0) {
    return undefined;
  }
  for (const facing of ALL_FACINGS) {
    const corner = step(draft.dragon.corner, facing);
    if (!isRoomForDragon(draft, corner)) {
      continue;
    }
    const score = reachScore(draft, target, corner);
    if (score < best.score) {
      best = { corner, score };
    }
  }
  return best.corner;
}

function isRoomForDragon(draft: FightState, corner: Point): boolean {
  return (
    dragonFits(corner) && !draft.fighters.some((fighter) => isUnderDragon(corner, fighter.tile))
  );
}

function reachScore(draft: FightState, target: Fighter, corner: Point): number {
  const facing = facingToward(corner, target.tile, draft.dragon.facing);
  return distanceToTiles(biteReach(corner, facing), target.tile);
}

function bite(draft: FightState, target: Fighter, note: Note) {
  const reach = biteReach(draft.dragon.corner, draft.dragon.facing);
  if (!reach.some((tile) => sameTile(tile, target.tile))) {
    note("The dragon can't reach anyone to bite.", { tile: dragonCenter(draft.dragon) });
    return;
  }
  hurt(
    draft,
    target,
    DRAGON.bite,
    note,
    (amount) => `The dragon bites ${target.name} for ${amount}.`,
  );
}

function hurt(
  draft: FightState,
  fighter: Fighter,
  base: number,
  note: Note,
  describe: (amount: number) => string,
) {
  const amount = Math.round(base * (1 - draft.dragon.weakening) * (1 - fighter.block));
  fighter.health = Math.max(0, fighter.health - amount);
  note(describe(amount), { tone: "loss", tile: fighter.tile, popup: `-${amount}` });
  if (fighter.health === 0) {
    knockOut(draft, fighter, note);
  }
}

function wearOff(draft: FightState) {
  draft.dragon.weakening = 0;
  for (const fighter of draft.fighters) {
    fighter.block = 0;
    fighter.taunting = Math.max(0, fighter.taunting - 1);
  }
}
