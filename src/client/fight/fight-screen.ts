import type { Application, Ticker } from "pixi.js";
import type { Ability } from "../../game/abilities.ts";
import {
  enemiesInRange,
  needsAlly,
  targetsInRange,
  walkableTiles,
} from "../../game/fight/fight.ts";
import { ABILITY_RULES } from "../../game/fight/rules.ts";
import type { FightEvent, FightState } from "../../game/fight/state.ts";
import type { ClientMessage } from "../../game/protocol.ts";
import { tileKey } from "../../game/fight/board.ts";
import { fitBox, viewToArena, type ArenaFit } from "../arena-layout.ts";
import { mountArena, type MountedArena } from "../arena-mount.ts";
import { showScene } from "../dom.ts";
import { fixedSeed } from "../page-options.ts";
import { playSound } from "../sound/effects.ts";
import { BOARD_EXTENT } from "./board-geometry.ts";
import { createFightBoard, type FightBoard } from "./fight-board.ts";
import { fightPanel, type TargetChoice, type TargetPicking } from "./fight-panel.ts";
import { renderFightStats } from "./fight-stats.ts";

export type FightScreenHandlers = {
  myId(): string | undefined;
  send(message: ClientMessage): void;
  onBackToRoom(): void;
};

export type FightScreen = {
  receive(fight: FightState, events: readonly FightEvent[]): void;
  stopWaiting(): void;
  wantsScreen(): boolean;
  dismiss(): void;
  show(): void;
  hide(): void;
};

type Shown = {
  board: FightBoard;
  arena: MountedArena;
};

const MOVE_PAUSE_MS = 150;
const EVENT_PAUSE_MS = 700;
const LOG_LENGTH = 30;
const PRIMARY_BUTTON = 0;
const PANEL_WIDTH = 320;

export function createFightScreen(
  app: Application,
  ui: HTMLElement,
  handlers: FightScreenHandlers,
): FightScreen {
  let latest: FightState | undefined;
  let displayed: FightState | undefined;
  let dismissed = false;
  let shown: Shown | undefined;
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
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
    if (events.length === 0 && pauseTimer === undefined && queue.length === 0) {
      displayed = fight;
    }
    if (shown !== undefined) {
      playNext();
    }
  }

  function playNext() {
    if (pauseTimer !== undefined || shown === undefined) {
      return;
    }
    const event = queue.shift();
    if (event === undefined) {
      displayed = latest;
      render();
      return;
    }
    displayed = event.after;
    log.unshift(event.text);
    log.length = Math.min(log.length, LOG_LENGTH);
    if (event.popup !== undefined && event.tile !== undefined) {
      shown.board.popup(event.popup, event.tile, event.tone, performance.now());
    }
    if (event.sound !== undefined) {
      playSound(event.sound);
    }
    pauseTimer = setTimeout(() => {
      pauseTimer = undefined;
      playNext();
    }, pauseAfter(event));
    render();
  }

  function controlsEnabled(): boolean {
    return (
      shown !== undefined &&
      !awaitingServer &&
      pauseTimer === undefined &&
      queue.length === 0 &&
      displayed !== undefined &&
      displayed.outcome === undefined &&
      displayed.activeId !== undefined &&
      displayed.activeId === handlers.myId()
    );
  }

  function render() {
    const fight = displayed;
    if (shown === undefined || fight === undefined) {
      return;
    }
    const enabled = controlsEnabled();
    const myId = handlers.myId();
    const walkable =
      enabled && myId !== undefined && picking === undefined
        ? walkableTiles(fight, myId)
        : new Map();
    shown.board.render(fight, { walkable });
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
      onEndTurn: () => sendAction({ type: "end-turn" }),
      onBackToRoom: () => {
        dismissed = true;
        handlers.onBackToRoom();
      },
      statsShown: showingStats,
      onShowStats: () => setStatsHidden(false),
    });
    const stats = showingStats
      ? [renderFightStats({ fight, onHide: () => setStatsHidden(true) })]
      : [];
    ui.replaceChildren(panel, ...stats);
  }

  function isShowingStats(): boolean {
    return (
      !statsHidden &&
      displayed?.outcome !== undefined &&
      pauseTimer === undefined &&
      queue.length === 0
    );
  }

  function setStatsHidden(hidden: boolean) {
    statsHidden = hidden;
    render();
  }

  function chooseAbility(ability: Ability) {
    const choices = targetChoices(ability);
    if (choices.length > 1 || (choices.length === 1 && needsAlly(ability.id))) {
      picking = { ability, choices };
      render();
      return;
    }
    useAbility(ability, choices[0]?.id);
  }

  function targetChoices(ability: Ability): TargetChoice[] {
    const myId = handlers.myId();
    if (displayed === undefined || myId === undefined) {
      return [];
    }
    if (needsAlly(ability.id)) {
      return targetsInRange(displayed, myId, ability.id);
    }
    if (ABILITY_RULES[ability.id]?.target === "enemy") {
      return enemiesInRange(displayed, myId, ability.id);
    }
    return [];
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

  function stopAwaiting() {
    awaitingServer = false;
    render();
  }

  function cancelPick() {
    picking = undefined;
    render();
  }

  function onPointerDown(event: PointerEvent) {
    const myId = handlers.myId();
    if (
      event.button !== PRIMARY_BUTTON ||
      shown === undefined ||
      !controlsEnabled() ||
      myId === undefined
    ) {
      return;
    }
    const tile = shown.board.tileAt(arenaPointOf(event));
    const fight = displayed;
    if (tile === undefined || fight === undefined || picking !== undefined) {
      return;
    }
    const cost = walkableTiles(fight, myId).get(tileKey(tile));
    if (cost !== undefined && cost > 0) {
      sendAction({ type: "fight-move", to: tile });
    }
  }

  function arenaPointOf(event: PointerEvent) {
    const bounds = app.canvas.getBoundingClientRect();
    const fit = fitBoard(app.screen.width, app.screen.height);
    return viewToArena(fit, { x: event.clientX - bounds.left, y: event.clientY - bounds.top });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && picking !== undefined) {
      cancelPick();
    }
  }

  function animate(_ticker: Ticker) {
    shown?.board.animate(performance.now());
  }

  return {
    receive,
    stopWaiting: stopAwaiting,
    wantsScreen: () => latest !== undefined && !dismissed,
    dismiss() {
      dismissed = true;
    },
    show() {
      if (shown !== undefined) {
        return;
      }
      const board = createFightBoard();
      shown = { board, arena: mountArena(app, board.view, fitBoard) };
      showScene("fight");
      app.ticker.add(animate);
      app.canvas.addEventListener("pointerdown", onPointerDown);
      document.addEventListener("keydown", onKeyDown);
      render();
      playNext();
    },
    hide() {
      if (shown === undefined) {
        return;
      }
      clearTimeout(pauseTimer);
      pauseTimer = undefined;
      picking = undefined;
      app.ticker.remove(animate);
      app.canvas.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      shown.arena.unmount();
      shown = undefined;
      delete document.body.dataset.fightTurn;
      delete document.body.dataset.fightOutcome;
      ui.replaceChildren();
    },
  };
}

function fitBoard(screenWidth: number, screenHeight: number): ArenaFit {
  return fitBox(Math.max(0, screenWidth - PANEL_WIDTH), screenHeight, BOARD_EXTENT, BOARD_EXTENT);
}

function pauseAfter(event: FightEvent): number {
  return event.brief ? MOVE_PAUSE_MS : EVENT_PAUSE_MS;
}
