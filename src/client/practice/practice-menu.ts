import { ABILITIES, CLASS_NAMES, REVIVE, type Action, type ClassId } from "../../game/abilities.ts";
import { ATTACKS } from "../../game/defenses/attacks.ts";
import type { AttackKind } from "../../game/defenses/defense.ts";
import type { Effect, Effects } from "../../game/effects.ts";
import { button, element } from "../dom.ts";
import { actionButton, effectToggles } from "../menu-parts.ts";

export type PracticeMenuOptions = {
  effects: Effects;
  onToggleEffect(effect: Effect, on: boolean): void;
  onPick(action: Action): void;
  onDefend(attack: AttackKind): void;
  onBack(): void;
};

const ATTACK_KINDS = Object.keys(ATTACKS) as AttackKind[];

export function renderPracticeMenu(ui: HTMLElement, options: PracticeMenuOptions) {
  const panel = element("section", { className: "panel practice-menu" }, [
    element("h1", { text: "Practice" }),
    element("p", { text: "Play any minigame on your own. Nothing here counts." }),
    effectToggles(options.effects, options.onToggleEffect),
    ...classSections(options),
    element("div", { className: "class-section" }, [
      element("h2", { text: "The dragon's attacks" }),
      element("p", { text: "In a fight, most of these take two or three of you." }),
      ...ATTACK_KINDS.map((attack) => attackButton(attack, options.onDefend)),
    ]),
    element("div", { className: "class-section" }, [
      element("h2", { text: "Everyone" }),
      actionButton(REVIVE, options.onPick),
    ]),
    button("Back to title", options.onBack, "button secondary"),
  ]);
  ui.replaceChildren(panel);
}

function attackButton(
  attack: AttackKind,
  onDefend: (attack: AttackKind) => void,
): HTMLButtonElement {
  const { name, instructions, controls } = ATTACKS[attack];
  const picked = button("", () => onDefend(attack), "button ability");
  picked.append(
    element("strong", { text: name }),
    element("span", { text: instructions }),
    element("span", { className: "instructions", text: `Use ${controls}.` }),
  );
  return picked;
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
