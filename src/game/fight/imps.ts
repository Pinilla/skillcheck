import type { Point } from "../geometry.ts";
import { tileDistance, tileKey, walkingCosts } from "./board.ts";
import { isStandable, nearestStandable } from "./occupancy.ts";
import { FIGHT_SETTINGS } from "./rules.ts";
import {
  hurtFighter,
  livingFighters,
  type Fighter,
  type FightState,
  type Imp,
  type Note,
} from "./state.ts";

const IMPS = FIGHT_SETTINGS.imps;
const FAVORITE_PREY = ["surgeon", "bard"];

export function summonImps(draft: FightState, note: Note) {
  const room = IMPS.maxAlive - draft.imps.length;
  const wanted = Math.ceil(draft.fighters.length / IMPS.fightersPerImp);
  const summoned: Imp[] = [];
  for (const spawn of IMPS.spawnTiles) {
    if (summoned.length >= Math.min(room, wanted)) {
      break;
    }
    const tile = nearestStandable(draft, spawn);
    if (tile === undefined) {
      continue;
    }
    const imp = newImp(draft, tile);
    draft.imps.push(imp);
    summoned.push(imp);
  }
  if (summoned.length > 0) {
    note(`The dragon summons ${summoned.length === 1 ? "an imp" : `${summoned.length} imps`}!`, {
      tone: "loss",
      tile: summoned[0]?.tile,
      popup: "Imps!",
      sound: "imps",
    });
  }
}

export function impsAct(draft: FightState, note: Note) {
  for (const imp of [...draft.imps]) {
    const prey = preyFor(draft, imp);
    if (prey === undefined || draft.outcome !== undefined) {
      return;
    }
    imp.tile = bestTileToward(draft, imp, prey.tile);
    if (tileDistance(imp.tile, prey.tile) <= 1) {
      hex(draft, prey, note);
    }
  }
}

export function damageImp(
  draft: FightState,
  imp: Imp,
  amount: number,
  note: Note,
  text: string,
): boolean {
  imp.health = Math.max(0, imp.health - amount);
  note(text, { tone: "gain", tile: imp.tile, popup: `-${amount}`, sound: "hit" });
  if (imp.health > 0) {
    return false;
  }
  draft.imps = draft.imps.filter((other) => other !== imp);
  note("The imp pops in a puff of smoke.", {
    tone: "gain",
    tile: imp.tile,
    popup: "Poof",
    sound: "poof",
  });
  return true;
}

function newImp(draft: FightState, tile: Point): Imp {
  const id = `imp-${draft.nextImpNumber}`;
  draft.nextImpNumber += 1;
  return { id, tile, health: IMPS.health, maxHealth: IMPS.health };
}

function preyFor(draft: FightState, imp: Imp): Fighter | undefined {
  const living = livingFighters(draft);
  for (const classId of FAVORITE_PREY) {
    const favorite = living.find((fighter) => fighter.classId === classId);
    if (favorite !== undefined) {
      return favorite;
    }
  }
  return living.reduce<Fighter | undefined>(
    (nearest, fighter) =>
      nearest === undefined ||
      tileDistance(fighter.tile, imp.tile) < tileDistance(nearest.tile, imp.tile)
        ? fighter
        : nearest,
    undefined,
  );
}

function bestTileToward(draft: FightState, imp: Imp, target: Point): Point {
  const costs = walkingCosts(imp.tile, IMPS.steps, (tile) => !isStandable(draft, tile));
  let best = { tile: imp.tile, distance: tileDistance(imp.tile, target), cost: 0 };
  for (const [key, cost] of costs) {
    const [x, y] = key.split(",").map(Number);
    const tile = { x: x ?? 0, y: y ?? 0 };
    const distance = tileDistance(tile, target);
    const closer = distance < best.distance || (distance === best.distance && cost < best.cost);
    if (closer && tileKey(tile) !== tileKey(target)) {
      best = { tile, distance, cost };
    }
  }
  return best.tile;
}

function hex(draft: FightState, prey: Fighter, note: Note) {
  prey.debuffs.confused = IMPS.confusedTurns;
  hurtFighter(draft, prey, { base: IMPS.scratch, source: "imps" }, note, (amount) => {
    return `An imp scratches ${prey.name} for ${amount} and casts confused.`;
  });
}
