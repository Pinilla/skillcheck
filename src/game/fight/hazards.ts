import { flameCone, isUnderDragon, sameTile, tilesBetween } from "./board.ts";
import { damageImp } from "./imps.ts";
import { impAt, isRubble } from "./occupancy.ts";
import { FIGHT_SETTINGS } from "./rules.ts";
import {
  dragonCenter,
  hurtFighter,
  livingFighters,
  type Fighter,
  type FightState,
  type Note,
} from "./state.ts";
import type { Point } from "../geometry.ts";
import { statsOf } from "./stats.ts";

const FLAME = FIGHT_SETTINGS.flame;
const DEBRIS = FIGHT_SETTINGS.debris;

export function primeFlame(draft: FightState, note: Note) {
  const dragon = draft.dragon;
  dragon.flame = flameCone(dragon.corner, dragon.facing, FLAME.depth);
  note("The dragon draws a deep breath. Fire next turn on the marked tiles!", {
    tone: "loss",
    tile: dragonCenter(dragon),
    popup: "Breath!",
    sound: "breath",
  });
}

export function breatheFire(draft: FightState, note: Note): boolean {
  const dragon = draft.dragon;
  const flame = dragon.flame;
  if (flame.length === 0) {
    return false;
  }
  dragon.flame = [];
  if (dragon.staggered) {
    dragon.staggered = false;
    if (dragon.staggeredBy !== undefined) {
      statsOf(draft, dragon.staggeredBy).chokes += 1;
    }
    dragon.staggeredBy = undefined;
    note("Still staggered, the dragon chokes on its flame.", {
      tone: "gain",
      tile: dragonCenter(dragon),
      popup: "Choked!",
      sound: "choke",
    });
    return false;
  }
  note("The dragon breathes fire!", {
    tone: "loss",
    tile: dragonCenter(dragon),
    popup: "FIRE",
    sound: "flame",
  });
  burnFighters(draft, flame, note);
  burnImps(draft, flame, note);
  return true;
}

export function isShieldedFromFlame(state: FightState, tile: Point): boolean {
  return tilesBetween(dragonCenter(state.dragon), tile).some((between) => isRubble(state, between));
}

export type FlameExposure = "burning" | "covered" | "clear";

export function flameExposure(state: FightState, fighter: Fighter): FlameExposure {
  if (fighter.downed) {
    return "clear";
  }
  const { burning, covered } = flameCover(state);
  if (burning.some((tile) => sameTile(tile, fighter.tile))) {
    return "burning";
  }
  return covered.some((tile) => sameTile(tile, fighter.tile)) ? "covered" : "clear";
}

export function flameCover(state: FightState): { burning: Point[]; covered: Point[] } {
  const flame = state.dragon.flame;
  return {
    burning: flame.filter((tile) => !isShieldedFromFlame(state, tile)),
    covered: flame.filter((tile) => isShieldedFromFlame(state, tile)),
  };
}

export function dropDebris(draft: FightState, note: Note) {
  const debris = draft.debris;
  draft.debris = [];
  if (debris.length === 0) {
    return;
  }
  note("Debris crashes down from the ceiling!", { tone: "loss", tile: debris[0], sound: "debris" });
  for (const tile of debris) {
    crashOnto(draft, tile, note);
  }
}

export function markDebris(draft: FightState, note: Note) {
  const targets = livingFighters(draft).slice(0, DEBRIS.perTurn);
  draft.debris = targets.map((fighter) => fighter.tile);
  if (targets.length > 0) {
    const names = targets.map((fighter) => fighter.name).join(", ");
    note(`The ceiling cracks above ${names}. Move off the marked tiles!`, {
      tone: "loss",
      tile: targets[0]?.tile,
      popup: "Cracks!",
      sound: "crack",
    });
  }
}

function burnFighters(draft: FightState, flame: readonly Point[], note: Note) {
  const caught = livingFighters(draft).filter((fighter) =>
    flame.some((tile) => sameTile(tile, fighter.tile)),
  );
  for (const fighter of caught) {
    if (isShieldedFromFlame(draft, fighter.tile)) {
      note(`${fighter.name} hides behind the rubble.`, {
        tone: "gain",
        tile: fighter.tile,
        popup: "Safe",
      });
      continue;
    }
    if (draft.outcome !== undefined) {
      return;
    }
    fighter.debuffs.blind = FLAME.blindTurns;
    hurtFighter(draft, fighter, { base: FLAME.damage, source: "flame" }, note, (amount) => {
      return `The flame burns ${fighter.name} for ${amount}, and the smoke blinds them.`;
    });
  }
}

function burnImps(draft: FightState, flame: readonly Point[], note: Note) {
  for (const tile of flame) {
    const imp = impAt(draft, tile);
    if (imp !== undefined && !isShieldedFromFlame(draft, tile)) {
      damageImp(draft, imp, FLAME.damage, note, `The flame scorches an imp for ${FLAME.damage}.`);
    }
  }
}

function crashOnto(draft: FightState, tile: Point, note: Note) {
  const fighter = livingFighters(draft).find((candidate) => sameTile(candidate.tile, tile));
  if (fighter !== undefined) {
    hurtFighter(
      draft,
      fighter,
      { base: DEBRIS.damage, source: "debris" },
      note,
      (amount) => `Debris hits ${fighter.name} for ${amount}.`,
    );
    return;
  }
  const imp = impAt(draft, tile);
  if (imp !== undefined) {
    damageImp(draft, imp, DEBRIS.damage, note, `Debris flattens an imp for ${DEBRIS.damage}.`);
    return;
  }
  const occupied =
    isUnderDragon(draft.dragon.corner, tile) ||
    isRubble(draft, tile) ||
    draft.fighters.some((downed) => sameTile(downed.tile, tile));
  if (!occupied && draft.rubble.length < DEBRIS.maxRubble) {
    draft.rubble.push(tile);
  }
}
