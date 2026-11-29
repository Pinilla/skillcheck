import { ABILITIES, CLASS_NAMES, REVIVE, type Action, type ClassId } from "../../game/abilities.ts";
import type { Effect, Effects } from "../../game/effects.ts";
import { button, element } from "../dom.ts";
import { actionButton, effectToggles } from "../menu-parts.ts";

export type PracticeMenuOptions = {
  effects: Effects;
  onToggleEffect(effect: Effect, on: boolean): void;
  onPick(action: Action): void;
  onBack(): void;
};

export function renderPracticeMenu(ui: HTMLElement, options: PracticeMenuOptions) {
  const panel = element("section", { className: "panel practice-menu" }, [
    element("h1", { text: "Practice" }),
    element("p", { text: "Play any minigame on your own. Nothing here counts." }),
    effectToggles(options.effects, options.onToggleEffect),
    ...classSections(options),
    element("div", { className: "class-section" }, [
      element("h2", { text: "Everyone" }),
      actionButton(REVIVE, options.onPick),
    ]),
    button("Back to title", options.onBack, "button secondary"),
  ]);
  ui.replaceChildren(panel);
}

function classSections(options: PracticeMenuOptions): HTMLElement[] {
  const classIds = [...new Set(ABILITIES.map((ability) => ability.classId))];
  return classIds.map((classId) => classSection(classId, options));
}

function classSection(classId: ClassId, options: PracticeMenuOptions): HTMLElement {
  const abilities = ABILITIES.filter((ability) => ability.classId === classId);
  return element("div", { className: "class-section" }, [
    element("h2", { text: CLASS_NAMES[classId] }),
    ...abilities.map((ability) => actionButton(ability, options.onPick)),
  ]);
}
