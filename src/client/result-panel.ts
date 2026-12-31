import type { Action } from "../game/abilities.ts";
import { toEfficiency, type MinigameResult } from "../game/minigames/minigame.ts";
import { judge, type Outcome, type Tier } from "../game/outcome.ts";
import { element } from "./dom.ts";
import { panelActions, type PanelAction } from "./menu-parts.ts";

export type ResultPanelOptions = {
  action: Action;
  result: MinigameResult;
  heading?: string;
  actions: readonly PanelAction[];
};

const TIER_LABELS: Record<Tier, string> = {
  failed: "FAILED",
  weak: "WEAK",
  good: "GOOD",
  crit: "CRIT!",
};

const LEFTOVER_KEYS_MS = 1000;

export function renderResultPanel(ui: HTMLElement, options: ResultPanelOptions) {
  const { action, result, heading } = options;
  const outcome = judge(result, action.critThreshold);
  const actions = panelActions(options.actions);
  const panel = element("section", { className: "panel result" }, [
    ...headingLine(heading),
    element("p", { className: `tier tier-${outcome.tier}`, text: TIER_LABELS[outcome.tier] }),
    element("p", { className: "summary", text: result.summary }),
    element("p", { className: "effect", text: effectText(action, outcome) }),
    element("p", { className: "score", text: scoreText(action, result) }),
    actions,
  ]);
  ui.replaceChildren(panel);
  focusOnceLeftoverKeysHavePassed(actions.querySelector("button"));
}

function focusOnceLeftoverKeysHavePassed(target: HTMLButtonElement | null) {
  setTimeout(() => target?.focus(), LEFTOVER_KEYS_MS);
}

function headingLine(heading: string | undefined): HTMLElement[] {
  return heading === undefined ? [] : [element("h1", { className: "heading", text: heading })];
}

function effectText(action: Action, { tier, power }: Outcome): string {
  return tier === "failed"
    ? `${action.name} does nothing.`
    : action.describeOutcome(Math.round(power * 100));
}

function scoreText(action: Action, { score }: MinigameResult): string {
  return `Efficiency ${toEfficiency(score)}. A crit needs ${toEfficiency(action.critThreshold)}.`;
}
