import type { Action } from "../../game/abilities.ts";
import { toEfficiency, type MinigameResult } from "../../game/minigames/minigame.ts";
import type { Outcome, Tier } from "../../game/outcome.ts";
import { button, element } from "../dom.ts";

export type ResultAction = {
  label: string;
  onClick(): void;
};

export type ResultPanelOptions = {
  action: Action;
  result: MinigameResult;
  outcome: Outcome;
  heading?: string;
  primary: ResultAction;
  secondary?: ResultAction;
};

const TIER_LABELS: Record<Tier, string> = {
  failed: "FAILED",
  weak: "WEAK",
  good: "GOOD",
  crit: "CRIT!",
};

const LEFTOVER_KEYS_MS = 1000;

export function renderResultPanel(ui: HTMLElement, options: ResultPanelOptions) {
  const primary = button(options.primary.label, options.primary.onClick);
  const panel = element("section", { className: "panel result" }, [
    ...headingFor(options),
    element("p", {
      className: `tier tier-${options.outcome.tier}`,
      text: TIER_LABELS[options.outcome.tier],
    }),
    element("p", { className: "summary", text: options.result.summary }),
    element("p", { className: "effect", text: effectText(options) }),
    element("p", { className: "score", text: scoreText(options) }),
    element("div", { className: "actions" }, [primary, ...secondaryButton(options)]),
  ]);
  ui.replaceChildren(panel);
  focusOnceLeftoverKeysHavePassed(primary);
}

function focusOnceLeftoverKeysHavePassed(target: HTMLButtonElement) {
  setTimeout(() => target.focus(), LEFTOVER_KEYS_MS);
}

function headingFor({ heading }: ResultPanelOptions): HTMLElement[] {
  return heading === undefined ? [] : [element("h1", { className: "heading", text: heading })];
}

function secondaryButton({ secondary }: ResultPanelOptions): HTMLButtonElement[] {
  if (secondary === undefined) {
    return [];
  }
  return [button(secondary.label, secondary.onClick, "button secondary")];
}

function effectText({ action, outcome }: ResultPanelOptions): string {
  if (outcome.tier === "failed") {
    return `${action.name} does nothing.`;
  }
  return action.describeOutcome(Math.round(outcome.power * 100));
}

function scoreText({ action, result }: ResultPanelOptions): string {
  const efficiency = toEfficiency(result.score);
  return `Efficiency ${efficiency}. A crit needs ${toEfficiency(action.critThreshold)}.`;
}
