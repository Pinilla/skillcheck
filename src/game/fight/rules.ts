import type { ClassId } from "../abilities.ts";
import type { Point } from "../geometry.ts";
import type { Facing } from "./board.ts";

export type AbilityTarget = "dragon" | "ally" | "teammate" | "nobody";

export type AbilityEffect =
  | { kind: "damage"; base: number }
  | { kind: "heal"; base: number }
  | { kind: "taunt" }
  | { kind: "guard"; baseBlock: number }
  | { kind: "inspire"; radius: number }
  | { kind: "weaken"; baseWeakening: number }
  | { kind: "not-yet"; reason: string };

export type AbilityRule = {
  target: AbilityTarget;
  range: number;
  effect: AbilityEffect;
};

export const FIGHT_SETTINGS = {
  actionPoints: 4,
  abilityCost: 2,
  maxHealth: { troll: 160, surgeon: 100, gunslinger: 100, bard: 100 } satisfies Record<
    ClassId,
    number
  >,
  startTiles: [
    { x: 3, y: 10 },
    { x: 5, y: 10 },
    { x: 7, y: 10 },
    { x: 9, y: 10 },
  ] satisfies Point[],
  dragon: {
    health: 1100,
    corner: { x: 4, y: 1 } satisfies Point,
    facing: "south" as Facing,
    stepsPerTurn: 2,
    bite: 35,
    tailWhip: 20,
    knockback: 2,
  },
  maxBlock: 0.9,
  maxWeakening: 0.8,
};

const NOT_YET_DEBUFFS = "Nothing to cure until the dragon's flame and imps arrive.";

export const ABILITY_RULES: Record<string, AbilityRule> = {
  taunt: { target: "dragon", range: 5, effect: { kind: "taunt" } },
  guard: { target: "teammate", range: 3, effect: { kind: "guard", baseBlock: 0.6 } },
  smash: { target: "dragon", range: 1, effect: { kind: "damage", base: 60 } },
  stitch: { target: "ally", range: 3, effect: { kind: "heal", base: 30 } },
  transplant: { target: "ally", range: 2, effect: { kind: "heal", base: 65 } },
  extract: { target: "ally", range: 2, effect: { kind: "not-yet", reason: NOT_YET_DEBUFFS } },
  "quick-draw": { target: "dragon", range: 8, effect: { kind: "damage", base: 45 } },
  "fan-the-hammer": { target: "dragon", range: 5, effect: { kind: "damage", base: 65 } },
  "called-shot": {
    target: "dragon",
    range: 10,
    effect: { kind: "not-yet", reason: "The dragon has no flame breath to stop yet." },
  },
  anthem: { target: "nobody", range: 0, effect: { kind: "inspire", radius: 4 } },
  dirge: { target: "dragon", range: 6, effect: { kind: "weaken", baseWeakening: 0.4 } },
  "cleansing-chord": {
    target: "nobody",
    range: 0,
    effect: { kind: "not-yet", reason: NOT_YET_DEBUFFS },
  },
};
