import { ABILITIES, CLASS_NAMES, type Ability } from "../../game/abilities.ts";
import { ALL_EFFECTS, type Effect } from "../../game/effects.ts";
import { abilityBlocker, downedTeammates, reviveRefusal } from "../../game/fight/fight.ts";
import { flameExposure } from "../../game/fight/hazards.ts";
import { FIGHT_SETTINGS } from "../../game/fight/rules.ts";
import { fighterById, type Fighter, type FightState } from "../../game/fight/state.ts";
import { button, element } from "../dom.ts";

export type TargetChoice = {
  id: string;
  name: string;
};

export type TargetPicking = {
  ability: Ability;
  choices: TargetChoice[];
};

export type FightPanelOptions = {
  fight: FightState;
  myId: string | undefined;
  controlsEnabled: boolean;
  log: readonly string[];
  picking: TargetPicking | undefined;
  onAbility(ability: Ability): void;
  onChoose(targetId: string): void;
  onCancelPick(): void;
  onRevive(downed: Fighter): void;
  onEndTurn(): void;
  onBackToRoom(): void;
  statsShown: boolean;
  onShowStats(): void;
};

const LOG_LINES = 8;

const DEBUFF_NAMES: Record<Effect, string> = {
  blind: "Blind",
  confused: "Confused",
};

export function fightPanel(options: FightPanelOptions): HTMLElement {
  return element("aside", { className: "fight-panel" }, [
    element("h1", { text: headline(options.fight) }),
    element("p", { className: "turn-line", text: turnLine(options) }),
    dragonHealth(options.fight),
    ...warnings(options.fight),
    element(
      "ul",
      { className: "party" },
      options.fight.fighters.map((fighter) => fighterRow(options.fight, fighter)),
    ),
    ...controls(options),
    element("h2", { text: "What happened" }),
    element(
      "ol",
      { className: "fight-log" },
      options.log.slice(0, LOG_LINES).map((line) => element("li", { text: line })),
    ),
  ]);
}

function headline(fight: FightState): string {
  if (fight.outcome === "won") {
    return "Victory!";
  }
  if (fight.outcome === "lost") {
    return "Defeat";
  }
  return `Round ${fight.round}${fight.dragon.enraged ? ", phase two" : ""}`;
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

function warnings(fight: FightState): HTMLElement[] {
  if (fight.outcome !== undefined) {
    return [];
  }
  const lines = [
    fight.dragon.flame.length > 0
      ? fight.dragon.staggered
        ? "The dragon drew breath, but it's staggered and will choke."
        : "Fire next dragon turn on the orange tiles. Get out, or into the dark shadow behind rubble."
      : "",
    fight.debris.length > 0 ? "Debris falls next dragon turn on the cracked tiles." : "",
    fight.imps.length > 0
      ? `${fight.imps.length} imp${fight.imps.length === 1 ? "" : "s"} on the board.`
      : "",
  ];
  return lines
    .filter((line) => line !== "")
    .map((line) => element("p", { className: "warning", text: line }));
}

function fighterRow(fight: FightState, fighter: Fighter): HTMLElement {
  return element("li", { className: fighter.downed ? "fighter downed" : "fighter" }, [
    element("strong", { text: fighter.name }),
    document.createTextNode(
      ` ${CLASS_NAMES[fighter.classId]} ${fighter.health}/${fighter.maxHealth}`,
    ),
    meter(fighter.health / fighter.maxHealth, "meter"),
    ...flameStatus(fight, fighter),
    element("span", { className: "statuses", text: statuses(fighter) }),
  ]);
}

function flameStatus(fight: FightState, fighter: Fighter): HTMLElement[] {
  if (fight.outcome !== undefined || fight.dragon.staggered) {
    return [];
  }
  switch (flameExposure(fight, fighter)) {
    case "burning":
      return [element("span", { className: "flame-status burning", text: "In the fire!" })];
    case "covered":
      return [element("span", { className: "flame-status covered", text: "Behind cover" })];
    case "clear":
      return [];
  }
}

function statuses(fighter: Fighter): string {
  if (fighter.downed) {
    return fighter.revived ? "Down for good" : "Down. Stand next to them to revive.";
  }
  const shown = [
    ...ALL_EFFECTS.filter((effect) => fighter.debuffs[effect] > 0).map(
      (effect) => `${DEBUFF_NAMES[effect]} (${fighter.debuffs[effect]})`,
    ),
    fighter.taunting > 0 ? "Taunting" : "",
    fighter.block > 0 ? `Guarded ${Math.round(fighter.block * 100)}%` : "",
    fighter.shield > 0 ? `Shield ${fighter.shield}` : "",
    fighter.hitBack > 0 ? `Hits back ${fighter.hitBack}` : "",
    fighter.mending !== undefined
      ? `Stitched +${fighter.mending.perTurn} (${fighter.mending.turnsLeft})`
      : "",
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
    const showStats = options.statsShown
      ? []
      : [button("Show the stats", options.onShowStats, "button secondary")];
    return [...showStats, button("Back to the room", options.onBackToRoom)];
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
      text: `Click a blue tile to move, 1 point a tile. An ability or revive costs ${FIGHT_SETTINGS.abilityCost}.`,
    }),
    ...myAbilities(options),
    ...reviveButtons(options),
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

function reviveButtons(options: FightPanelOptions): HTMLElement[] {
  const myId = options.myId;
  if (myId === undefined) {
    return [];
  }
  return downedTeammates(options.fight, myId).map((downed) => {
    const blocker = reviveRefusal(options.fight, myId, downed.id);
    const revive = button("", () => options.onRevive(downed), "button ability fight-revive");
    revive.append(element("strong", { text: `Revive ${downed.name}` }));
    revive.append(
      element("span", { text: blocker ?? "They tap their heartbeat, then you tap along." }),
    );
    revive.disabled = blocker !== undefined;
    return revive;
  });
}

function targetPicker(options: FightPanelOptions, picking: TargetPicking): HTMLElement[] {
  return [
    element("p", { className: "hint", text: `Who gets ${picking.ability.name}?` }),
    ...picking.choices.map((choice) =>
      button(choice.name, () => options.onChoose(choice.id), "button target"),
    ),
    button("Cancel", options.onCancelPick, "button secondary"),
  ];
}
