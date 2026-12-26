import { ABILITIES, CLASS_NAMES, REVIVE, type Ability } from "../../game/abilities.ts";
import { ALL_EFFECTS, type Effect } from "../../game/effects.ts";
import { abilityBlocker, downedTeammates, reviveRefusal } from "../../game/fight/fight.ts";
import { fighterById, type Fighter, type FightState } from "../../game/fight/state.ts";
import { button, element } from "../dom.ts";
import { impactLine } from "../menu-parts.ts";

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
  onSkipTurn(): void;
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
    element("ul", { className: "party" }, options.fight.fighters.map(fighterRow)),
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
    return "Your turn. Pick one ability.";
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
    return fighter.revived ? "Down for good" : "Down. Anyone can revive them on their turn.";
  }
  const shown = [
    fighter.away ? "Offline" : "",
    ...ALL_EFFECTS.filter((effect) => fighter.debuffs[effect] > 0).map(
      (effect) => `${DEBUFF_NAMES[effect]} (${fighter.debuffs[effect]})`,
    ),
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
    ...myAbilities(options),
    ...reviveButtons(options),
    button("Skip turn", options.onSkipTurn, "button secondary skip-turn"),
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
    picked.append(
      element("strong", { text: ability.name }),
      impactLine(ability.id),
      element("span", { text: blocker ?? ability.description }),
    );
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
    revive.append(
      element("strong", { text: `Revive ${downed.name}` }),
      impactLine(REVIVE.id),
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
