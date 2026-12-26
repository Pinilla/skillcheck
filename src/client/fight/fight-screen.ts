import type { Ability } from "../../game/abilities.ts";
import { ARENA } from "../../game/arena.ts";
import type { DefenseMove } from "../../game/defenses/defense.ts";
import { allyTargets, needsAlly } from "../../game/fight/fight.ts";
import {
  fighterById,
  type FightEvent,
  type FightState,
  type PendingDefense,
} from "../../game/fight/state.ts";
import type { ClientMessage, ServerMessage } from "../../game/protocol.ts";
import { fitBox, type ArenaFit } from "../arena-layout.ts";
import { showInArena } from "../arena-screen.ts";
import { startDefenseSession, type DefenseSession } from "../defense/defense-session.ts";
import type { Cast } from "../defense/scene-parts.ts";
import { attackBanner } from "../defense/attack-banner.ts";
import { showScene } from "../dom.ts";
import { fixedSeed } from "../page-options.ts";
import type { Screen } from "../screen.ts";
import { playSound } from "../sound/effects.ts";
import { fightPanel, type TargetPicking } from "./fight-panel.ts";
import { createFightStage, type FightStage } from "./fight-stage.ts";
import { renderFightStats } from "./fight-stats.ts";

export type FightScreenHandlers = {
  myId(): string | undefined;
  send(message: ClientMessage): void;
  onBackToRoom(): void;
};

export type FightScreen = {
  receive(fight: FightState, events: readonly FightEvent[]): void;
  startDefense(start: DefenseStart): void;
  receiveMoves(defenseId: number, defenderId: string, moves: readonly DefenseMove[]): void;
  stopWaiting(): void;
  wantsScreen(): boolean;
  dismiss(): void;
  show(): void;
  hide(): void;
};

type DefenseStart = Extract<ServerMessage, { type: "defense-start" }>;

type StartedDefense = {
  defenseId: number;
  startedAtMs: number;
  moves: Record<string, DefenseMove[]>;
};

type Shown = {
  stage: FightStage;
  hideStage(): void;
};

const WARNING_MS = 2400;
const LOG_LENGTH = 30;
const PANEL_WIDTH = 320;

export function createFightScreen(
  screen: Screen,
  ui: HTMLElement,
  handlers: FightScreenHandlers,
): FightScreen {
  let latest: FightState | undefined;
  let displayed: FightState | undefined;
  let dismissed = false;
  let shown: Shown | undefined;
  let landTimer: ReturnType<typeof setTimeout> | undefined;
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  let warningTimer: ReturnType<typeof setTimeout> | undefined;
  let warnedDefenseId: number | undefined;
  let started: StartedDefense | undefined;
  let session: DefenseSession | undefined;
  let picking: TargetPicking | undefined;
  let awaitingServer = false;
  let statsHidden = false;
  const queue: FightEvent[] = [];
  const log: string[] = [];

  function receive(fight: FightState, events: readonly FightEvent[]) {
    if (fight.outcome === undefined) {
      dismissed = false;
      statsHidden = false;
    }
    latest = fight;
    awaitingServer = false;
    displayed ??= fight;
    queue.push(...events);
    if (session !== undefined && !isPending(started?.defenseId)) {
      endDefense();
    }
    if (shown !== undefined) {
      playNext();
    }
  }

  function playNext() {
    if (pauseTimer !== undefined || shown === undefined || session !== undefined) {
      return;
    }
    if (isPending(started?.defenseId)) {
      skipToDefense();
      return;
    }
    const event = queue.shift();
    if (event === undefined) {
      displayed = latest;
      warnOfDefense();
      render();
      return;
    }
    addToLog(event);
    const { landsAfterMs, lastsMs } = shown.stage.react(event);
    pauseTimer = setTimeout(() => {
      pauseTimer = undefined;
      playNext();
    }, lastsMs);
    if (landsAfterMs === 0) {
      land(event);
      return;
    }
    landTimer = setTimeout(() => land(event), landsAfterMs);
    render();
  }

  function land(event: FightEvent) {
    displayed = event.after;
    if (event.sound !== undefined) {
      playSound(event.sound);
    }
    render();
  }

  function addToLog(event: FightEvent) {
    log.unshift(event.text);
    log.length = Math.min(log.length, LOG_LENGTH);
  }

  function isPending(defenseId: number | undefined): boolean {
    return defenseId !== undefined && latest?.defense?.id === defenseId;
  }

  function warnOfDefense() {
    const defense = latest?.defense;
    if (defense === undefined || defense.id === warnedDefenseId) {
      return;
    }
    warnedDefenseId = defense.id;
    playSound("roar");
    warningTimer = setTimeout(() => {
      warningTimer = undefined;
      if (defense.defenderIds.includes(handlers.myId() ?? "")) {
        handlers.send({ type: "defense-ready", defenseId: defense.id });
      }
    }, WARNING_MS);
  }

  function startDefense(start: DefenseStart) {
    started = {
      defenseId: start.defenseId,
      startedAtMs: performance.now() - start.elapsedMs,
      moves: Object.fromEntries(Object.entries(start.moves).map(([id, moves]) => [id, [...moves]])),
    };
    if (shown !== undefined) {
      skipToDefense();
    }
  }

  function skipToDefense() {
    for (const event of queue.splice(0)) {
      addToLog(event);
    }
    stopTimers();
    displayed = latest;
    const defense = latest?.defense;
    if (shown === undefined || started === undefined || defense === undefined) {
      return;
    }
    session?.stop();
    shown.hideStage();
    ui.replaceChildren();
    showScene("defense");
    session = startDefenseSession({
      screen,
      setup: defense,
      cast: castOf(defense),
      startedAtMs: started.startedAtMs,
      moves: started.moves,
      sendMoves: (moves) => handlers.send({ type: "defense-moves", defenseId: defense.id, moves }),
      onEnd: () => {
        if (defense.defenderIds.includes(handlers.myId() ?? "")) {
          handlers.send({ type: "defense-done", defenseId: defense.id });
        }
      },
    });
  }

  function castOf(defense: PendingDefense): Cast {
    const fight = latest;
    return {
      myId: defense.defenderIds.find((id) => id === handlers.myId()),
      classOf: (id) => (fight === undefined ? "troll" : fighterById(fight, id)?.classId) ?? "troll",
      nameOf: (id) => (fight === undefined ? "" : fighterById(fight, id)?.name) ?? "",
    };
  }

  function endDefense() {
    session?.stop();
    session = undefined;
    started = undefined;
    if (shown !== undefined) {
      shown.hideStage = showStage(shown.stage);
      showScene("fight");
    }
  }

  function receiveMoves(defenseId: number, defenderId: string, moves: readonly DefenseMove[]) {
    if (started?.defenseId !== defenseId) {
      return;
    }
    (started.moves[defenderId] ??= []).push(...moves);
    session?.receive(defenderId, moves);
  }

  function isCaughtUp(): boolean {
    return pauseTimer === undefined && queue.length === 0;
  }

  function controlsEnabled(): boolean {
    return (
      shown !== undefined &&
      !awaitingServer &&
      isCaughtUp() &&
      displayed?.outcome === undefined &&
      displayed?.activeId !== undefined &&
      displayed.activeId === handlers.myId()
    );
  }

  function render() {
    const fight = displayed;
    if (shown === undefined || fight === undefined || session !== undefined) {
      return;
    }
    const enabled = controlsEnabled();
    const myId = handlers.myId();
    shown.stage.show(fight);
    document.body.dataset.fightTurn = enabled ? "mine" : "waiting";
    document.body.dataset.fightOutcome = fight.outcome ?? "";
    const showingStats = isShowingStats();
    const panel = fightPanel({
      fight,
      myId,
      controlsEnabled: enabled,
      log,
      picking,
      onAbility: chooseAbility,
      onChoose: (targetId) => {
        if (picking !== undefined) {
          useAbility(picking.ability, targetId);
        }
      },
      onCancelPick: cancelPick,
      onRevive: (downed) => {
        sendAction({ type: "fight-revive", downedId: downed.id, seed: fixedSeed() });
      },
      onSkipTurn: () => sendAction({ type: "skip-turn" }),
      onBackToRoom: () => {
        dismissed = true;
        handlers.onBackToRoom();
      },
      statsShown: showingStats,
      onShowStats: () => setStatsHidden(false),
    });
    ui.replaceChildren(panel, ...bannerFor(fight), ...statsFor(fight, showingStats));
  }

  function bannerFor(fight: FightState): HTMLElement[] {
    if (fight.defense === undefined || !isCaughtUp()) {
      return [];
    }
    return [attackBanner(fight.defense, castOf(fight.defense))];
  }

  function statsFor(fight: FightState, showing: boolean): HTMLElement[] {
    return showing ? [renderFightStats({ fight, onHide: () => setStatsHidden(true) })] : [];
  }

  function isShowingStats(): boolean {
    return !statsHidden && displayed?.outcome !== undefined && isCaughtUp();
  }

  function setStatsHidden(hidden: boolean) {
    statsHidden = hidden;
    render();
  }

  function chooseAbility(ability: Ability) {
    const myId = handlers.myId();
    if (displayed === undefined || myId === undefined || !needsAlly(ability.id)) {
      useAbility(ability, undefined);
      return;
    }
    picking = { ability, choices: allyTargets(displayed, myId, ability.id) };
    render();
  }

  function useAbility(ability: Ability, targetId: string | undefined) {
    picking = undefined;
    sendAction({ type: "fight-ability", abilityId: ability.id, targetId, seed: fixedSeed() });
  }

  function sendAction(message: ClientMessage) {
    awaitingServer = true;
    handlers.send(message);
    render();
  }

  function cancelPick() {
    picking = undefined;
    render();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && picking !== undefined) {
      cancelPick();
    }
  }

  function showStage(stage: FightStage): () => void {
    return showInArena(screen, stage.draw, fitBesidePanel);
  }

  function stopTimers() {
    clearTimeout(landTimer);
    clearTimeout(pauseTimer);
    clearTimeout(warningTimer);
    pauseTimer = undefined;
    warningTimer = undefined;
  }

  return {
    receive,
    startDefense,
    receiveMoves,
    stopWaiting() {
      awaitingServer = false;
      render();
    },
    wantsScreen: () => latest !== undefined && !dismissed,
    dismiss() {
      dismissed = true;
    },
    show() {
      if (shown !== undefined) {
        return;
      }
      const stage = createFightStage();
      shown = { stage, hideStage: showStage(stage) };
      showScene("fight");
      document.addEventListener("keydown", onKeyDown);
      render();
      playNext();
    },
    hide() {
      if (shown === undefined) {
        return;
      }
      stopTimers();
      session?.stop();
      session = undefined;
      warnedDefenseId = undefined;
      picking = undefined;
      document.removeEventListener("keydown", onKeyDown);
      shown.hideStage();
      shown = undefined;
      delete document.body.dataset.fightTurn;
      delete document.body.dataset.fightOutcome;
      ui.replaceChildren();
    },
  };
}

function fitBesidePanel(screenWidth: number, screenHeight: number): ArenaFit {
  const width = Math.max(0, screenWidth - PANEL_WIDTH);
  return fitBox(width, screenHeight, ARENA.width, ARENA.height);
}
