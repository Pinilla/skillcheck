import type { ClassId } from "../abilities.ts";
import type { Point } from "../geometry.ts";
import type { Facing } from "./board.ts";

export type AbilityTarget = "dragon" | "enemy" | "ally" | "teammate" | "nobody";

export type AbilityEffect =
  | { kind: "damage"; base: number }
  | { kind: "mend"; perTurn: number; turns: number }
  | { kind: "heal-and-shield"; base: number }
  | { kind: "taunt"; shield: number }
  | { kind: "bumper"; shield: number; hitBack: number }
  | { kind: "guard"; baseBlock: number }
  | { kind: "inspire"; radius: number }
  | { kind: "weaken"; baseWeakening: number }
  | { kind: "stagger" }
  | { kind: "cure" }
  | { kind: "cleanse"; baseRadius: number };

export type AbilityRule = {
  target: AbilityTarget;
  range: number;
  effect: AbilityEffect;
};

export const FIGHT_SETTINGS = {
  actionPoints: 4,
  abilityCost: 2,
  critRefund: 1,
  maxHealth: {
    troll: 160,
    carnie: 140,
    surgeon: 100,
    gunslinger: 100,
    bard: 100,
  } satisfies Record<ClassId, number>,
  startTiles: [
    { x: 3, y: 10 },
    { x: 5, y: 10 },
    { x: 7, y: 10 },
    { x: 9, y: 10 },
  ] satisfies Point[],
  dragon: {
    healthPerFighter: 275,
    corner: { x: 4, y: 1 } satisfies Point,
    facing: "south" as Facing,
    stepsPerTurn: 2,
    bite: 35,
    tailWhip: 20,
    knockback: 2,
    phaseTwoAtFraction: 0.5,
  },
  flame: {
    firstTurn: 2,
    everyTurns: 3,
    depth: 4,
    damage: 30,
    blindTurns: 2,
  },
  imps: {
    firstTurn: 3,
    everyTurns: 4,
    fightersPerImp: 2,
    maxAlive: 4,
    health: 30,
    steps: 3,
    scratch: 5,
    confusedTurns: 2,
    spawnTiles: [
      { x: 0, y: 0 },
      { x: 11, y: 0 },
      { x: 0, y: 6 },
      { x: 11, y: 6 },
    ] satisfies Point[],
  },
  debris: {
    damage: 25,
    perTurn: 3,
    maxRubble: 14,
  },
  revive: {
    range: 1,
    baseHealthFraction: 0.4,
  },
  maxBlock: 0.9,
  maxWeakening: 0.8,
};

export const ABILITY_RULES: Record<string, AbilityRule> = {
  taunt: { target: "dragon", range: 5, effect: { kind: "taunt", shield: 0 } },
  guard: { target: "teammate", range: 3, effect: { kind: "guard", baseBlock: 0.6 } },
  smash: { target: "enemy", range: 1, effect: { kind: "damage", base: 60 } },
  "step-right-up": { target: "dragon", range: 5, effect: { kind: "taunt", shield: 25 } },
  "bumper-car": { target: "nobody", range: 0, effect: { kind: "bumper", shield: 50, hitBack: 45 } },
  "high-striker": { target: "enemy", range: 1, effect: { kind: "damage", base: 60 } },
  stitch: { target: "ally", range: 3, effect: { kind: "mend", perTurn: 15, turns: 3 } },
  transplant: { target: "ally", range: 2, effect: { kind: "heal-and-shield", base: 65 } },
  extract: { target: "ally", range: 2, effect: { kind: "cure" } },
  "quick-draw": { target: "enemy", range: 8, effect: { kind: "damage", base: 45 } },
  "fan-the-hammer": { target: "enemy", range: 5, effect: { kind: "damage", base: 65 } },
  "called-shot": { target: "dragon", range: 10, effect: { kind: "stagger" } },
  anthem: { target: "nobody", range: 0, effect: { kind: "inspire", radius: 4 } },
  dirge: { target: "dragon", range: 6, effect: { kind: "weaken", baseWeakening: 0.4 } },
  "cleansing-chord": { target: "nobody", range: 0, effect: { kind: "cleanse", baseRadius: 4 } },
};
