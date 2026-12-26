import { actionById, type Action, type ClassId } from "../../game/abilities.ts";
import type { Effect } from "../../game/effects.ts";
import { failure, type MinigameResult } from "../../game/minigames/minigame.ts";
import { judge } from "../../game/outcome.ts";
import type { PlayerSummary, RoomSummary, ServerMessage, Turn } from "../../game/protocol.ts";
import { showScene } from "../dom.ts";
import { runMinigame, type RunningMinigame } from "../minigame-runner.ts";
import { createMinigameSession, type MinigameSession } from "../minigame-session.ts";
import { addressWithRoom, fixedSeed, shareLink } from "../page-options.ts";
import { renderResultPanel } from "../practice/result-panel.ts";
import { recordSteps } from "../recording-session.ts";
import { createFightScreen } from "../fight/fight-screen.ts";
import { watchClock, watchMinigame, type WatchedMinigame } from "../watch-runner.ts";
import type { Screen } from "../screen.ts";
import { openConnection } from "./connection.ts";
import {
  renderJoinForm,
  renderLobby,
  renderMessagePanel,
  renderTurnBanner,
} from "./room-panels.ts";
import {
  forgetPlayerId,
  rememberName,
  rememberPlayerId,
  storedName,
  storedPlayerId,
} from "./saved-seat.ts";

type Stage =
  | { kind: "home" }
  | {
      kind: "playing";
      turn: Turn;
      action: Action;
      session: MinigameSession;
      running: RunningMinigame;
    }
  | {
      kind: "watching";
      turn: Turn;
      action: Action;
      watched: WatchedMinigame | undefined;
      final: boolean;
    }
  | { kind: "between" }
  | { kind: "result" }
  | { kind: "fight" }
  | { kind: "missing" };

const LOST_CONNECTION = "Lost the connection. Reconnecting...";

export function openRoom(
  screen: Screen,
  ui: HTMLElement,
  code: string | undefined,
  onExit: () => void,
) {
  let roomCode = code;
  let room: RoomSummary | undefined;
  let myId = code === undefined ? undefined : storedPlayerId(code);
  let name = storedName();
  let notice: string | undefined;
  let stage: Stage = { kind: "home" };
  let pendingTurn: Turn | undefined;
  const effects = new Set<Effect>();
  const fightScreen = createFightScreen(screen, ui, {
    myId: () => myId,
    send: (message) => connection.send(message),
    onBackToRoom: () => {
      fightScreen.hide();
      backHome();
    },
  });

  const connection = openConnection({
    onOpen: greet,
    onMessage: handle,
    onLost: () => abandonStage(LOST_CONNECTION),
  });

  function greet() {
    if (notice === LOST_CONNECTION) {
      notice = undefined;
    }
    if (roomCode === undefined) {
      connection.send({ type: "create-room" });
      return;
    }
    connection.send({ type: "hello", room: roomCode, playerId: myId });
  }

  function handle(message: ServerMessage) {
    switch (message.type) {
      case "room":
        updateRoom(message.room);
        return;
      case "no-room":
        showMissingRoom(message.code);
        return;
      case "joined":
        takeSeat(message.playerId);
        return;
      case "turn":
        receiveTurn(message.turn);
        return;
      case "begin":
        beginWatching(message.turnId, message.startMs);
        return;
      case "steps":
        watchedFor(message.turnId)?.receive(message.steps);
        return;
      case "finish":
        finishWatching(message.turnId, message.result, message.final);
        return;
      case "cancelled":
        cancelTurn(message.turnId, message.reason);
        return;
      case "fight":
        fightScreen.receive(message.fight, message.events);
        refreshHome();
        return;
      case "defense-start":
        fightScreen.startDefense(message);
        return;
      case "defense-moves":
        fightScreen.receiveMoves(message.defenseId, message.defenderId, message.moves);
        return;
      case "error":
        notice = message.message;
        fightScreen.stopWaiting();
        refreshHome();
        return;
    }
  }

  function updateRoom(updated: RoomSummary) {
    room = updated;
    if (roomCode === undefined) {
      roomCode = updated.code;
      window.history.replaceState(null, "", addressWithRoom(roomCode));
    }
    refreshHome();
  }

  function takeSeat(playerId: string) {
    myId = playerId;
    if (roomCode !== undefined) {
      rememberPlayerId(roomCode, playerId);
    }
    notice = undefined;
    refreshHome();
  }

  function refreshHome() {
    if (stage.kind !== "home") {
      return;
    }
    const me = room?.players.find((player) => player.id === myId);
    if (room === undefined) {
      showScene("room-connecting");
      renderMessagePanel(ui, { title: "Skill Check", text: "Connecting...", actions: [] });
    } else if (me === undefined) {
      showJoinForm(room);
    } else if (fightScreen.wantsScreen()) {
      stage = { kind: "fight" };
      fightScreen.show();
    } else {
      showLobby(room, me);
    }
  }

  function showJoinForm(current: RoomSummary) {
    showScene("room-join");
    renderJoinForm(ui, {
      room: current,
      name,
      notice,
      onName: (typed) => {
        name = typed;
      },
      onPick: join,
      onBack: exit,
    });
  }

  function join(classId: ClassId) {
    rememberName(name);
    connection.send({ type: "join", name, classId });
  }

  function showLobby(current: RoomSummary, me: PlayerSummary) {
    showScene("room-lobby");
    renderLobby(ui, {
      room: current,
      me,
      link: shareLink(current.code),
      notice,
      effects,
      onToggleEffect: toggleEffect,
      onPlay: (action) => {
        connection.send({
          type: "play",
          actionId: action.id,
          effects: [...effects],
          seed: fixedSeed(),
        });
      },
      onRevive: (teammate) => {
        connection.send({
          type: "revive",
          downedId: teammate.id,
          effects: [...effects],
          seed: fixedSeed(),
        });
      },
      onStartFight: () => connection.send({ type: "start-fight", seed: fixedSeed() }),
      onLeave: leave,
    });
  }

  function toggleEffect(effect: Effect, on: boolean) {
    if (on) {
      effects.add(effect);
    } else {
      effects.delete(effect);
    }
  }

  function showMissingRoom(missingCode: string) {
    if (roomCode !== undefined) {
      forgetPlayerId(roomCode);
    }
    stage = { kind: "missing" };
    showScene("room-missing");
    renderMessagePanel(ui, {
      title: `Room ${missingCode} is gone`,
      text: "Rooms close after 30 minutes with nobody in them. Start a new one from the title screen.",
      actions: [{ label: "Back to title", onClick: exit }],
    });
  }

  function receiveTurn(turn: Turn) {
    if (stage.kind === "playing" || stage.kind === "watching") {
      pendingTurn = turn;
      return;
    }
    startTurn(turn);
  }

  function startTurn(turn: Turn) {
    const action = actionById(turn.play.actionId);
    if (action === undefined) {
      return;
    }
    if (stage.kind === "fight") {
      fightScreen.hide();
    }
    if (turn.playerId === myId) {
      playTurn(turn, action);
    } else {
      awaitWatching(turn, action);
    }
  }

  function playTurn(turn: Turn, action: Action) {
    renderTurnBanner(ui, playingText(turn, action));
    showScene("minigame");
    const startMs = performance.now();
    const session = recordSteps(
      createMinigameSession(action, turn.play, { startMs, localOffsetMs: 0 }),
      (steps) => connection.send({ type: "steps", turnId: turn.turnId, steps }),
    );
    connection.send({ type: "begin", turnId: turn.turnId, startMs });
    const running = runMinigame(screen, session, (result) =>
      finishMyTurn(turn, action, session, result),
    );
    stage = { kind: "playing", turn, action, session, running };
  }

  function giveUp() {
    if (stage.kind !== "playing") {
      return;
    }
    stage.running.stop();
    finishMyTurn(stage.turn, stage.action, stage.session, failure("Gave up."));
  }

  function finishMyTurn(
    turn: Turn,
    action: Action,
    session: MinigameSession,
    result: MinigameResult,
  ) {
    const leadTaps = isReviveLead(turn) ? [...(session.relayTaps() ?? [])] : undefined;
    connection.send({ type: "finish", turnId: turn.turnId, result, leadTaps });
    afterTurn(turn, action, result, !isReviveLead(turn));
  }

  function awaitWatching(turn: Turn, action: Action) {
    renderTurnBanner(ui, watchingText(turn, action));
    showScene("watching");
    stage = { kind: "watching", turn, action, watched: undefined, final: true };
  }

  function beginWatching(turnId: number, startMs: number) {
    if (stage.kind !== "watching" || stage.turn.turnId !== turnId || stage.watched !== undefined) {
      return;
    }
    const watching = stage;
    const clock = watchClock(startMs, []);
    const session = createMinigameSession(watching.action, watching.turn.play, clock);
    watching.watched = watchMinigame(screen, session, clock, (result) => {
      afterTurn(watching.turn, watching.action, result, watching.final);
    });
  }

  function watchedFor(turnId: number): WatchedMinigame | undefined {
    if (stage.kind !== "watching" || stage.turn.turnId !== turnId) {
      return undefined;
    }
    return stage.watched;
  }

  function finishWatching(turnId: number, result: MinigameResult, final: boolean) {
    if (stage.kind !== "watching" || stage.turn.turnId !== turnId) {
      return;
    }
    stage.final = final;
    if (stage.watched === undefined) {
      afterTurn(stage.turn, stage.action, result, final);
      return;
    }
    stage.watched.finish(result);
  }

  function afterTurn(turn: Turn, action: Action, result: MinigameResult, final: boolean) {
    stage = { kind: "between" };
    const next = pendingTurn;
    pendingTurn = undefined;
    if (next !== undefined) {
      startTurn(next);
      return;
    }
    if (!final) {
      showScene("waiting");
      renderMessagePanel(ui, { title: "Revive", text: handOffText(turn), actions: [] });
      return;
    }
    if (fightScreen.wantsScreen()) {
      backHome();
      return;
    }
    showTurnResult(turn, action, result);
  }

  function showTurnResult(turn: Turn, action: Action, result: MinigameResult) {
    stage = { kind: "result" };
    showScene("result");
    renderResultPanel(ui, {
      action,
      result,
      outcome: judge(result, action.critThreshold),
      heading: resultHeading(turn, action),
      primary: { label: "Back to the room", onClick: backHome },
    });
  }

  function backHome() {
    stage = { kind: "home" };
    refreshHome();
  }

  function cancelTurn(turnId: number, reason: string) {
    if (pendingTurn?.turnId === turnId) {
      pendingTurn = undefined;
    }
    const current = stage.kind === "playing" || stage.kind === "watching" ? stage.turn : undefined;
    if (current?.turnId === turnId || stage.kind === "between") {
      abandonStage(reason);
    }
  }

  function abandonStage(reason: string) {
    stopStage();
    fightScreen.stopWaiting();
    pendingTurn = undefined;
    notice = reason;
    if (stage.kind !== "missing") {
      backHome();
    }
  }

  function stopStage() {
    if (stage.kind === "playing") {
      stage.running.stop();
    }
    if (stage.kind === "watching") {
      stage.watched?.stop();
    }
    if (stage.kind === "fight") {
      fightScreen.hide();
    }
  }

  function playerName(playerId: string): string {
    return room?.players.find((player) => player.id === playerId)?.name ?? "Someone";
  }

  function called(playerId: string): string {
    return playerId === myId ? "you" : playerName(playerId);
  }

  function playingText(turn: Turn, action: Action): string {
    if (turn.revive === undefined) {
      return `Everyone is watching you play ${action.name}.`;
    }
    if (isReviveLead(turn)) {
      return `${playerName(turn.revive.reviverId)} is reviving you. Tap Space or click with the heartbeat.`;
    }
    return `Tap along to ${playerName(turn.revive.downedId)}'s heartbeat.`;
  }

  function watchingText(turn: Turn, action: Action): string {
    if (turn.revive === undefined) {
      return `Watching ${playerName(turn.playerId)} play ${action.name}`;
    }
    const { reviverId, downedId } = turn.revive;
    if (isReviveLead(turn)) {
      return `${playerName(downedId)} taps the heartbeat for ${called(reviverId)}`;
    }
    return `${playerName(reviverId)} taps along to bring ${called(downedId)} back`;
  }

  function handOffText(turn: Turn): string {
    const reviverId = turn.revive?.reviverId ?? "";
    return reviverId === myId
      ? "Your turn: tap along to their heartbeat."
      : `Passing the heartbeat to ${playerName(reviverId)}...`;
  }

  function resultHeading(turn: Turn, action: Action): string {
    if (turn.revive !== undefined) {
      const downed = called(turn.revive.downedId);
      return turn.revive.reviverId === myId
        ? `You revive ${downed}`
        : `${playerName(turn.revive.reviverId)} revives ${downed}`;
    }
    return turn.playerId === myId
      ? `Your ${action.name}`
      : `${playerName(turn.playerId)}'s ${action.name}`;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      giveUp();
    }
  }

  function leave() {
    connection.send({ type: "leave" });
    if (roomCode !== undefined) {
      forgetPlayerId(roomCode);
    }
    exit();
  }

  function exit() {
    stopStage();
    connection.close();
    document.removeEventListener("keydown", onKeyDown);
    ui.replaceChildren();
    window.history.replaceState(null, "", addressWithRoom(undefined));
    onExit();
  }

  document.addEventListener("keydown", onKeyDown);
  refreshHome();
}

function isReviveLead(turn: Turn): boolean {
  return turn.revive !== undefined && turn.play.leadTaps === undefined;
}
