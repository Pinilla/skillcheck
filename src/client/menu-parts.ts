import type { Action } from "../game/abilities.ts";
import { ALL_EFFECTS, type Effect, type Effects } from "../game/effects.ts";
import { button, element } from "./dom.ts";

export type EffectToggleHandler = (effect: Effect, on: boolean) => void;

const EFFECT_LABELS: Record<Effect, string> = {
  confused: "Confused: your mouse is flipped upside down",
  blind: "Blind: you can barely see",
};

export function effectToggles(effects: Effects, onToggle: EffectToggleHandler): HTMLElement {
  return element("fieldset", { className: "effects" }, [
    element("legend", { text: "Effects" }),
    ...ALL_EFFECTS.map((effect) => effectToggle(effect, effects, onToggle)),
  ]);
}

export function actionButton(action: Action, onPick: (action: Action) => void): HTMLButtonElement {
  const picked = button("", () => onPick(action), "button ability");
  picked.append(
    element("strong", { text: action.name }),
    element("span", { text: action.description }),
    element("span", { className: "instructions", text: action.instructions }),
  );
  return picked;
}

function effectToggle(
  effect: Effect,
  effects: Effects,
  onToggle: EffectToggleHandler,
): HTMLElement {
  const checkbox = element("input");
  checkbox.type = "checkbox";
  checkbox.checked = effects.has(effect);
  checkbox.addEventListener("change", () => onToggle(effect, checkbox.checked));
  return element("label", {}, [checkbox, document.createTextNode(` ${EFFECT_LABELS[effect]}`)]);
}
