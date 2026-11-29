import type { Ability } from "../../game/abilities.ts";
import { toEfficiency, type MinigameResult } from "../../game/minigames/minigame.ts";
import type { Outcome, Tier } from "../../game/outcome.ts";
import { button, element } from "../dom.ts";

export type ResultPanelOptions = {
  ability: Ability;
  result: MinigameResult;
  outcome: Outcome;
  onAgain(): void;
  onBack(): void;
};

const TIER_LABELS: Record<Tier, string> = {
  failed: "FAILED",
  weak: "WEAK",
  good: "GOOD",
  crit: "CRIT!",
};

export function renderResultPanel(ui: HTMLElement, options: ResultPanelOptions) {
  const again = button("Again", options.onAgain);
  const panel = element("section", { className: "panel result" }, [
    element("p", {
      className: `tier tier-${options.outcome.tier}`,
      text: TIER_LABELS[options.outcome.tier],
    }),
    element("p", { className: "summary", text: options.result.summary }),
    element("p", { className: "effect", text: effectText(options) }),
    element("p", { className: "score", text: scoreText(options) }),
    element("div", { className: "actions" }, [
      again,
      button("Back to practice", options.onBack, "button secondary"),
    ]),
  ]);
  ui.replaceChildren(panel);
  again.focus();
}

function effectText({ ability, outcome }: ResultPanelOptions): string {
  if (outcome.tier === "failed") {
    return `${ability.name} does nothing.`;
  }
  const percent = Math.round(outcome.power * 100);
  if (ability.purpose === "heal") {
    return `${ability.name} heals for ${percent}% of its base amount.`;
  }
  return `${ability.name} hits for ${percent}% of its base damage.`;
}

function scoreText({ ability, result }: ResultPanelOptions): string {
  const efficiency = toEfficiency(result.score);
  return `Efficiency ${efficiency}. A crit needs ${toEfficiency(ability.critThreshold)}.`;
}
