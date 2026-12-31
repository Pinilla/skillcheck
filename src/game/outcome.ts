import type { MinigameResult } from "./minigames/minigame.ts";

export type Tier = "failed" | "weak" | "good" | "crit";

export type Outcome = {
  tier: Tier;
  power: number;
};

const GOOD_THRESHOLD = 0.5;
const MINIMUM_POWER = 0.5;
const CRIT_MULTIPLIER = 1.5;

export function judge(result: MinigameResult, critThreshold: number): Outcome {
  if (result.failed) {
    return { tier: "failed", power: 0 };
  }
  const power = MINIMUM_POWER + (1 - MINIMUM_POWER) * result.score;
  if (result.score >= critThreshold) {
    return { tier: "crit", power: power * CRIT_MULTIPLIER };
  }
  return { tier: result.score >= GOOD_THRESHOLD ? "good" : "weak", power };
}
