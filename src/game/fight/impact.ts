import { REVIVE } from "../abilities.ts";
import { ABILITY_RULES, FIGHT_SETTINGS, type AbilityEffect } from "./rules.ts";

export type ImpactTone = "damage" | "healing" | "protection" | "support";

export type Impact = {
  amount: string;
  label: string;
  tone: ImpactTone;
};

export function impactsOf(actionId: string): Impact[] {
  if (actionId === REVIVE.id) {
    return [reviveImpact()];
  }
  const rule = ABILITY_RULES[actionId];
  return rule === undefined ? [] : effectImpacts(rule.effect);
}

function reviveImpact(): Impact {
  const { baseHealthFraction } = FIGHT_SETTINGS.revive;
  return { amount: percent(baseHealthFraction), label: "health back", tone: "healing" };
}

function effectImpacts(effect: AbilityEffect): Impact[] {
  switch (effect.kind) {
    case "damage":
      return [{ amount: `${effect.base}`, label: "damage", tone: "damage" }];
    case "mend":
      return [{ amount: `${effect.perTurn} × ${effect.turns}`, label: "healing", tone: "healing" }];
    case "heal-and-shield":
      return [{ amount: `${effect.base}`, label: "healing", tone: "healing" }];
    case "bumper":
      return [
        { amount: `${effect.shield}`, label: "shield", tone: "protection" },
        { amount: `${effect.hitBack}`, label: "hit back", tone: "damage" },
      ];
    case "guard":
      return [
        {
          amount: percent(effect.baseBlock),
          label: "less damage to one ally",
          tone: "protection",
        },
      ];
    case "guard-others":
      return [
        {
          amount: percent(effect.baseBlock),
          label: "less damage to others",
          tone: "protection",
        },
      ];
    case "shield-others":
      return [{ amount: `${effect.shield}`, label: "shield for others", tone: "protection" }];
    case "inspire":
      return [{ amount: "Easier", label: "minigames for allies", tone: "support" }];
    case "weaken":
      return [
        {
          amount: percent(effect.baseWeakening),
          label: "less dragon damage",
          tone: "protection",
        },
      ];
    case "stagger":
      return [{ amount: "1", label: "dragon attack skipped", tone: "protection" }];
    case "cure":
      return [{ amount: "All", label: "debuffs off one ally", tone: "support" }];
    case "cleanse":
      return [{ amount: "1", label: "debuff off everyone", tone: "support" }];
  }
}

function percent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}
