import { ALL_EFFECTS } from "../effects.ts";
import type { Point } from "../geometry.ts";
import {
  ALL_FACINGS,
  biteReach,
  distanceToDragon,
  distanceToTiles,
  facingToward,
  isUnderDragon,
  opposite,
  sameTile,
  step,
  tailZone,
} from "./board.ts";
import { hitBackAtDragon } from "./dragon-health.ts";
import { breatheFire, dropDebris, markDebris, primeFlame } from "./hazards.ts";
import { impsAct, summonImps } from "./imps.ts";
import { isRoomForDragon, isStandable } from "./occupancy.ts";
import { FIGHT_SETTINGS } from "./rules.ts";
import {
  dragonCenter,
  dropProtection,
  hurtFighter,
  livingFighters,
  type Fighter,
  type FightState,
  type Note,
} from "./state.ts";

const DRAGON = FIGHT_SETTINGS.dragon;

export function runEnemyPhase(draft: FightState, note: Note) {
  draft.activeId = undefined;
  draft.dragon.turnsTaken += 1;
  note("The dragon's turn.", { tile: dragonCenter(draft.dragon) });
  wearDebuffs(draft);
  const steps = [
    () => dropDebris(draft, note),
    () => whipTail(draft, note),
    () => attack(draft, note),
    () => impsAct(draft, note),
    () => prepareNextTurn(draft, note),
  ];
  for (const runStep of steps) {
    if (draft.outcome !== undefined) {
      return;
    }
    runStep();
  }
  wearOff(draft);
}

function attack(draft: FightState, note: Note) {
  if (breatheFire(draft, note)) {
    return;
  }
  const target = biteTarget(draft);
  if (target !== undefined) {
    approach(draft, target, note);
    bite(draft, target, note);
  }
}

function prepareNextTurn(draft: FightState, note: Note) {
  const turn = draft.dragon.turnsTaken;
  if (isScheduled(turn, FIGHT_SETTINGS.imps.firstTurn, FIGHT_SETTINGS.imps.everyTurns)) {
    summonImps(draft, note);
  }
  if (isScheduled(turn, FIGHT_SETTINGS.flame.firstTurn, FIGHT_SETTINGS.flame.everyTurns)) {
    primeFlame(draft, note);
  }
  if (draft.dragon.enraged) {
    markDebris(draft, note);
  }
}

function isScheduled(turn: number, first: number, every: number): boolean {
  return turn >= first && (turn - first) % every === 0;
}

function whipTail(draft: FightState, note: Note) {
  const zone = tailZone(draft.dragon.corner, draft.dragon.facing);
  const struck = livingFighters(draft).filter((fighter) =>
    zone.some((tile) => sameTile(tile, fighter.tile)),
  );
  for (const fighter of struck) {
    if (draft.outcome !== undefined) {
      return;
    }
    knockBack(draft, fighter);
    hurtFighter(draft, fighter, { base: DRAGON.tailWhip, source: "tail" }, note, (amount) => {
      return `Tail whip! ${fighter.name} takes ${amount} and is knocked back.`;
    });
    hitBackAtDragon(draft, fighter, note);
  }
}

function knockBack(draft: FightState, fighter: Fighter) {
  const away = opposite(draft.dragon.facing);
  for (let pushed = 0; pushed < DRAGON.knockback; pushed++) {
    const next = step(fighter.tile, away);
    if (!isStandable(draft, next)) {
      return;
    }
    fighter.tile = next;
  }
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
  const crushed = draft.rubble.filter((rock) => isUnderDragon(dragon.corner, rock));
  draft.rubble = draft.rubble.filter((rock) => !isUnderDragon(dragon.corner, rock));
  if (!sameTile(start.corner, dragon.corner)) {
    const crushing = crushed.length > 0 ? ", crushing the rubble" : "";
    note(`The dragon stomps toward ${target.name}${crushing}.`, {
      tile: dragonCenter(dragon),
      sound: "stomp",
    });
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
  hurtFighter(draft, target, { base: DRAGON.bite, source: "bite" }, note, (amount) => {
    return `The dragon bites ${target.name} for ${amount}.`;
  });
  hitBackAtDragon(draft, target, note);
}

function wearDebuffs(draft: FightState) {
  for (const fighter of draft.fighters) {
    for (const effect of ALL_EFFECTS) {
      fighter.debuffs[effect] = Math.max(0, fighter.debuffs[effect] - 1);
    }
  }
}

function wearOff(draft: FightState) {
  draft.dragon.weakening = 0;
  draft.dragon.weakenedBy = undefined;
  for (const fighter of draft.fighters) {
    dropProtection(fighter);
    fighter.taunting = Math.max(0, fighter.taunting - 1);
  }
}
