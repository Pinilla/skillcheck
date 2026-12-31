import {
  CLASS_IDS,
  CLASS_NAMES,
  REVIVE,
  abilitiesOf,
  type Action,
  type ClassId,
} from "../../game/abilities.ts";
import { ATTACKS, guideFor } from "../../game/defenses/attacks.ts";
import type { AttackKind } from "../../game/defenses/defense.ts";
import type { Effect } from "../../game/effects.ts";
import { button, element } from "../dom.ts";
import { actionButton, choiceButton, effectToggles, instructionLine } from "../menu-parts.ts";

export type PracticeMenuOptions = {
  effects: Set<Effect>;
  onPick(action: Action): void;
  onDefend(attack: AttackKind): void;
  onBack(): void;
};

const ATTACK_KINDS = Object.keys(ATTACKS) as AttackKind[];

export function renderPracticeMenu(ui: HTMLElement, options: PracticeMenuOptions) {
  const panel = element("section", { className: "panel practice-menu" }, [
    element("h1", { text: "Practice" }),
    element("p", { text: "Play any minigame on your own. Nothing here counts." }),
    effectToggles(options.effects),
    ...CLASS_IDS.map((classId) => classSection(classId, options)),
    menuSection("The dragon's attacks", [
      element("p", { text: "In a fight, most of these take two or three of you." }),
      ...ATTACK_KINDS.map((attack) => attackButton(attack, options)),
    ]),
    menuSection("Everyone", [actionButton(REVIVE, options.onPick)]),
    button("Back to title", options.onBack, "button secondary"),
  ]);
  ui.replaceChildren(panel);
}

function menuSection(title: string, content: readonly HTMLElement[]): HTMLElement {
  return element("div", { className: "class-section" }, [
    element("h2", { text: title }),
    ...content,
  ]);
}

function classSection(classId: ClassId, { onPick }: PracticeMenuOptions): HTMLElement {
  const abilities = abilitiesOf(classId).map((ability) => actionButton(ability, onPick));
  return menuSection(CLASS_NAMES[classId], abilities);
}

function attackButton(attack: AttackKind, { onDefend }: PracticeMenuOptions): HTMLButtonElement {
  const { instructions, controls } = guideFor(attack, 1);
  return choiceButton({
    title: ATTACKS[attack].name,
    details: [element("span", { text: instructions }), instructionLine(`Use ${controls}.`)],
    onPick: () => onDefend(attack),
  });
}
