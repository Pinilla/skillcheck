import type { ClassId } from "../abilities.ts";
import type { AttackKind } from "../defenses/defense.ts";

export type AbilityTarget = "dragon" | "ally" | "teammate" | "other-teammates" | "nobody";

export type AbilityEffect =
  | { kind: "damage"; base: number }
  | { kind: "mend"; perTurn: number; turns: number }
  | { kind: "heal-and-shield"; base: number }
  | { kind: "bumper"; shield: number; hitBack: number }
  | { kind: "guard"; baseBlock: number }
  | { kind: "guard-others"; baseBlock: number }
  | { kind: "shield-others"; shield: number }
  | { kind: "inspire" }
  | { kind: "weaken"; baseWeakening: number }
  | { kind: "stagger" }
  | { kind: "cure" }
  | { kind: "cleanse" };

export type AbilityRule = {
  target: AbilityTarget;
  effect: AbilityEffect;
};

export const FIGHT_SETTINGS = {
  maxHealth: {
    troll: 160,
    carnie: 140,
    surgeon: 100,
    gunslinger: 100,
    bard: 100,
  } satisfies Record<ClassId, number>,
  dragon: {
    healthPerFighter: 140,
    phaseTwoAtFraction: 0.5,
    turns: [
      ["bite", "flame"],
      ["tail", "rocks"],
      ["flame", "bite"],
      ["imps", "tail"],
      ["rocks", "imps"],
    ] satisfies AttackKind[][],
  },
  defense: {
    counterattack: 30,
    easePerBoost: 0.45,
    debuffTurns: 2,
  },
  revive: {
    baseHealthFraction: 0.4,
  },
  maxBlock: 0.9,
  maxWeakening: 0.8,
};

export const ABILITY_RULES: Record<string, AbilityRule> = {
  "trash-talk": { target: "other-teammates", effect: { kind: "guard-others", baseBlock: 0.5 } },
  guard: { target: "teammate", effect: { kind: "guard", baseBlock: 0.8 } },
  smash: { target: "dragon", effect: { kind: "damage", base: 60 } },
  "step-right-up": { target: "other-teammates", effect: { kind: "shield-others", shield: 25 } },
  "bumper-car": { target: "nobody", effect: { kind: "bumper", shield: 50, hitBack: 30 } },
  "high-striker": { target: "dragon", effect: { kind: "damage", base: 60 } },
  stitch: { target: "ally", effect: { kind: "mend", perTurn: 15, turns: 3 } },
  transplant: { target: "ally", effect: { kind: "heal-and-shield", base: 65 } },
  extract: { target: "ally", effect: { kind: "cure" } },
  malpractice: { target: "dragon", effect: { kind: "damage", base: 50 } },
  "quick-draw": { target: "dragon", effect: { kind: "damage", base: 45 } },
  "fan-the-hammer": { target: "dragon", effect: { kind: "damage", base: 65 } },
  "called-shot": { target: "dragon", effect: { kind: "stagger" } },
  anthem: { target: "nobody", effect: { kind: "inspire" } },
  dirge: { target: "dragon", effect: { kind: "weaken", baseWeakening: 0.4 } },
  "cleansing-chord": { target: "nobody", effect: { kind: "cleanse" } },
};
