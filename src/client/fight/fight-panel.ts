import { ABILITIES, CLASS_NAMES, type Ability } from "../../game/abilities.ts";
import { abilityBlocker } from "../../game/fight/fight.ts";
import { FIGHT_SETTINGS } from "../../game/fight/rules.ts";
import { fighterById, type Fighter, type FightState } from "../../game/fight/state.ts";
import { button, element } from "../dom.ts";

export type FightPanelOptions = {
  fight: FightState;
  myId: string | undefined;
  controlsEnabled: boolean;
  log: readonly string[];
  picking: { ability: Ability; targets: Fighter[] } | undefined;
  onAbility(ability: Ability): void;
  onTarget(target: Fighter): void;
  onCancelPick(): void;
  onEndTurn(): void;
  onBackToRoom(): void;
};

const LOG_LINES = 8;

export function renderFightPanel(ui: HTMLElement, options: FightPanelOptions) {
  ui.replaceChildren(
    element("aside", { className: "fight-panel" }, [
      element("h1", { text: headline(options.fight) }),
      element("p", { className: "turn-line", text: turnLine(options) }),
      dragonHealth(options.fight),
      element("ul", { className: "party" }, options.fight.fighters.map(fighterRow)),
      ...controls(options),
      element("h2", { text: "What happened" }),
      element(
        "ol",
        { className: "fight-log" },
        options.log.slice(0, LOG_LINES).map((line) => element("li", { text: line })),
      ),
    ]),
  );
}

function headline(fight: FightState): string {
  if (fight.outcome === "won") {
    return "Victory!";
  }
  return fight.outcome === "lost" ? "Defeat" : `Round ${fight.round}`;
}

function turnLine({ fight, myId }: FightPanelOptions): string {
  if (fight.outcome !== undefined) {
    return `The fight lasted ${fight.round} rounds.`;
  }
  if (fight.activeId === undefined) {
    return "The dragon's turn.";
  }
  if (fight.activeId === myId) {
    return `Your turn. ${fight.actionPoints} action points left.`;
  }
  return `${fighterById(fight, fight.activeId)?.name ?? "Someone"}'s turn.`;
}

function dragonHealth(fight: FightState): HTMLElement {
  return element("div", { className: "dragon-health" }, [
    element("span", { text: `Dragon ${fight.dragon.health} / ${fight.dragon.maxHealth}` }),
    meter(fight.dragon.health / fight.dragon.maxHealth, "meter dragon"),
  ]);
}

function fighterRow(fighter: Fighter): HTMLElement {
  return element("li", { className: fighter.downed ? "fighter downed" : "fighter" }, [
    element("strong", { text: fighter.name }),
    document.createTextNode(
      ` ${CLASS_NAMES[fighter.classId]} ${fighter.health}/${fighter.maxHealth}`,
    ),
    meter(fighter.health / fighter.maxHealth, "meter"),
    element("span", { className: "statuses", text: statuses(fighter) }),
  ]);
}

function statuses(fighter: Fighter): string {
  if (fighter.downed) {
    return "Down";
  }
  const shown = [
    fighter.taunting > 0 ? "Taunting" : "",
    fighter.block > 0 ? `Guarded ${Math.round(fighter.block * 100)}%` : "",
    fighter.boost > 0 ? "Inspired" : "",
  ];
  return shown.filter((status) => status !== "").join(", ");
}

function meter(fraction: number, className: string): HTMLElement {
  const fill = element("div", { className: "meter-fill" });
  fill.style.width = `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`;
  return element("div", { className }, [fill]);
}

function controls(options: FightPanelOptions): HTMLElement[] {
  const { fight } = options;
  if (fight.outcome !== undefined) {
    return [button("Back to the room", options.onBackToRoom)];
  }
  if (!options.controlsEnabled) {
    return [];
  }
  if (options.picking !== undefined) {
    return targetPicker(options, options.picking);
  }
  return [
    element("p", {
      className: "hint",
      text: `Click a blue tile to move, 1 point a tile. An ability costs ${FIGHT_SETTINGS.abilityCost}.`,
    }),
    ...myAbilities(options),
    button("End turn", options.onEndTurn, "button end-turn"),
  ];
}

function myAbilities(options: FightPanelOptions): HTMLElement[] {
  const me = fighterById(options.fight, options.myId);
  if (me === undefined) {
    return [];
  }
  return ABILITIES.filter((ability) => ability.classId === me.classId).map((ability) => {
    const blocker = abilityBlocker(options.fight, me.id, ability.id);
    const picked = button("", () => options.onAbility(ability), "button ability fight-ability");
    picked.append(element("strong", { text: ability.name }));
    picked.append(element("span", { text: blocker ?? ability.description }));
    picked.disabled = blocker !== undefined;
    return picked;
  });
}

function targetPicker(
  options: FightPanelOptions,
  picking: { ability: Ability; targets: Fighter[] },
): HTMLElement[] {
  return [
    element("p", { className: "hint", text: `Who gets ${picking.ability.name}?` }),
    ...picking.targets.map((target) =>
      button(target.name, () => options.onTarget(target), "button target"),
    ),
    button("Cancel", options.onCancelPick, "button secondary"),
  ];
}
