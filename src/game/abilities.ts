import type { OperationSettings } from "./minigames/operation.ts";
import type { QuickDrawSettings } from "./minigames/quick-draw.ts";

export type ClassId = "surgeon" | "gunslinger";

export type AbilityPurpose = "heal" | "damage";

export type AbilityMinigame =
  | { kind: "operation"; settings: OperationSettings }
  | { kind: "quick-draw"; settings: QuickDrawSettings };

export type Ability = {
  id: string;
  name: string;
  classId: ClassId;
  purpose: AbilityPurpose;
  description: string;
  instructions: string;
  critThreshold: number;
  minigame: AbilityMinigame;
};

export const CLASS_NAMES: Record<ClassId, string> = {
  surgeon: "Surgeon",
  gunslinger: "Gunslinger",
};

export const ABILITIES: readonly Ability[] = [
  {
    id: "stitch",
    name: "Stitch",
    classId: "surgeon",
    purpose: "heal",
    description: "A small heal. The path is wide and forgives three wall touches.",
    instructions:
      "Click the green pad, then guide the needle to the gold pad without touching the walls.",
    critThreshold: 0.9,
    minigame: {
      kind: "operation",
      settings: {
        corridorWidth: 56,
        bends: 4,
        allowedTouches: 3,
        touchPenalty: 0.15,
        parTimeMs: 2600,
        timeLimitMs: 8000,
      },
    },
  },
  {
    id: "transplant",
    name: "Transplant",
    classId: "surgeon",
    purpose: "heal",
    description: "A big heal. The path is narrow and the first wall touch fails it.",
    instructions:
      "Click the green pad, then guide the needle to the gold pad. One touch and it's over.",
    critThreshold: 0.9,
    minigame: {
      kind: "operation",
      settings: {
        corridorWidth: 36,
        bends: 6,
        allowedTouches: 0,
        touchPenalty: 0,
        parTimeMs: 4000,
        timeLimitMs: 9000,
      },
    },
  },
  {
    id: "quick-draw",
    name: "Quick draw",
    classId: "gunslinger",
    purpose: "damage",
    description:
      "One shot. Speed after the signal sets the damage, and the ring you hit multiplies it.",
    instructions: "Wait for DRAW, then click the target. Shooting early is a misfire.",
    critThreshold: 0.85,
    minigame: {
      kind: "quick-draw",
      settings: {
        targetRadius: 36,
        minDelayMs: 1200,
        maxDelayMs: 3500,
        bestReactionMs: 450,
        worstReactionMs: 1500,
      },
    },
  },
];

export function abilityById(id: string): Ability | undefined {
  return ABILITIES.find((ability) => ability.id === id);
}
