import type { Action } from "../game/abilities.ts";
import { ALL_EFFECTS, type Effect } from "../game/effects.ts";
import { impactsOf, type Impact } from "../game/fight/impact.ts";
import { button, element } from "./dom.ts";

export type PanelAction = {
  label: string;
  onClick(): void;
};

export type Choice = {
  title: string;
  details: readonly HTMLElement[];
  onPick(): void;
};

const EFFECT_LABELS: Record<Effect, string> = {
  confused: "Confused: your mouse is flipped upside down",
  blind: "Blind: you can barely see",
};

export function effectToggles(chosen: Set<Effect>): HTMLElement {
  return element("fieldset", { className: "effects" }, [
    element("legend", { text: "Effects" }),
    ...ALL_EFFECTS.map((effect) => effectToggle(effect, chosen)),
  ]);
}

export function choiceButton({ title, details, onPick }: Choice): HTMLButtonElement {
  const choice = button("", onPick, "button ability");
  choice.append(element("strong", { text: title }), ...details);
  return choice;
}

export function actionButton(action: Action, onPick: (action: Action) => void): HTMLButtonElement {
  return choiceButton({
    title: action.name,
    details: [
      impactLine(action.id),
      element("span", { text: action.description }),
      instructionLine(action.instructions),
    ],
    onPick: () => onPick(action),
  });
}

export function impactLine(actionId: string): HTMLElement {
  return element("span", { className: "impacts" }, impactsOf(actionId).map(impactText));
}

export function instructionLine(text: string): HTMLElement {
  return element("span", { className: "instructions", text });
}

export function panelActions(actions: readonly PanelAction[]): HTMLElement {
  const buttons = actions.map(({ label, onClick }, index) =>
    button(label, onClick, index === 0 ? "button" : "button secondary"),
  );
  return element("div", { className: "actions" }, buttons);
}

function impactText({ amount, label, tone }: Impact): HTMLElement {
  return element("span", { className: `impact impact-${tone}` }, [
    element("strong", { text: amount }),
    document.createTextNode(` ${label}`),
  ]);
}

function effectToggle(effect: Effect, chosen: Set<Effect>): HTMLElement {
  const checkbox = element("input");
  checkbox.type = "checkbox";
  checkbox.checked = chosen.has(effect);
  checkbox.addEventListener("change", () => {
    if (checkbox.checked) {
      chosen.add(effect);
    } else {
      chosen.delete(effect);
    }
  });
  return element("label", {}, [checkbox, document.createTextNode(` ${EFFECT_LABELS[effect]}`)]);
}
