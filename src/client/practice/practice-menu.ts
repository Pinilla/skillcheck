import { ABILITIES, CLASS_NAMES, type Ability, type ClassId } from "../../game/abilities.ts";
import { ALL_EFFECTS, type Effect, type Effects } from "../../game/effects.ts";
import { button, element } from "../dom.ts";

export type PracticeMenuOptions = {
  effects: Effects;
  onToggleEffect(effect: Effect, on: boolean): void;
  onPick(ability: Ability): void;
  onBack(): void;
};

const EFFECT_LABELS: Record<Effect, string> = {
  confused: "Confused: your mouse is mirrored",
  blind: "Blind: you can barely see",
};

export function renderPracticeMenu(ui: HTMLElement, options: PracticeMenuOptions) {
  const panel = element("section", { className: "panel practice-menu" }, [
    element("h1", { text: "Practice" }),
    element("p", { text: "Play any minigame on your own. Nothing here counts." }),
    effectToggles(options),
    ...classSections(options),
    button("Back to title", options.onBack, "button secondary"),
  ]);
  ui.replaceChildren(panel);
}

function effectToggles(options: PracticeMenuOptions): HTMLElement {
  return element("fieldset", { className: "effects" }, [
    element("legend", { text: "Effects" }),
    ...ALL_EFFECTS.map((effect) => effectToggle(effect, options)),
  ]);
}

function effectToggle(effect: Effect, options: PracticeMenuOptions): HTMLElement {
  const checkbox = element("input");
  checkbox.type = "checkbox";
  checkbox.checked = options.effects.has(effect);
  checkbox.addEventListener("change", () => options.onToggleEffect(effect, checkbox.checked));
  return element("label", {}, [checkbox, document.createTextNode(` ${EFFECT_LABELS[effect]}`)]);
}

function classSections(options: PracticeMenuOptions): HTMLElement[] {
  const classIds = [...new Set(ABILITIES.map((ability) => ability.classId))];
  return classIds.map((classId) => classSection(classId, options));
}

function classSection(classId: ClassId, options: PracticeMenuOptions): HTMLElement {
  const abilities = ABILITIES.filter((ability) => ability.classId === classId);
  return element("div", { className: "class-section" }, [
    element("h2", { text: CLASS_NAMES[classId] }),
    ...abilities.map((ability) => abilityButton(ability, options)),
  ]);
}

function abilityButton(ability: Ability, options: PracticeMenuOptions): HTMLButtonElement {
  const picked = button("", () => options.onPick(ability), "button ability");
  picked.append(
    element("strong", { text: ability.name }),
    element("span", { text: ability.description }),
    element("span", { className: "instructions", text: ability.instructions }),
  );
  return picked;
}
