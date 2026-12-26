import { REVIVE } from "../game/abilities.ts";
import type { MinigameResult, MinigameStep } from "../game/minigames/minigame.ts";
import type { MinigamePlay, Turn } from "../game/protocol.ts";
import { resolveFightUse } from "./room-fight.ts";
import {
  broadcast,
  broadcastRoom,
  isConnected,
  send,
  type Activity,
  type AfterTurn,
  type Connection,
  type Peer,
  type PendingFollow,
  type Player,
  type Room,
} from "./room.ts";

const MAX_STORED_STEPS = 200_000;

type ActiveTurn = { room: Room; activity: Activity };

export function startTurn(
  room: Room,
  playerId: string,
  play: MinigamePlay,
  afterTurn: AfterTurn = {},
) {
  const { follow } = afterTurn;
  const revive =
    follow === undefined ? undefined : { reviverId: follow.reviverId, downedId: playerId };
  openTurn(room, { playerId, play, revive }, afterTurn);
  broadcastRoom(room);
}

export function beginTurn(connection: Connection, turnId: number, startMs: number) {
  const active = activeTurn(connection, turnId);
  if (active === undefined || active.activity.startMs !== undefined) {
    return;
  }
  active.activity.startMs = startMs;
  broadcast(active.room, { type: "begin", turnId, startMs }, connection.peer);
}

export function relaySteps(connection: Connection, turnId: number, steps: MinigameStep[]) {
  const active = activeTurn(connection, turnId);
  if (active === undefined || active.activity.startMs === undefined) {
    return;
  }
  if (active.activity.steps.length < MAX_STORED_STEPS) {
    active.activity.steps.push(...steps);
  }
  broadcast(active.room, { type: "steps", turnId, steps }, connection.peer);
}

export function finishTurn(
  connection: Connection,
  turnId: number,
  result: MinigameResult,
  leadTaps: number[] = [],
) {
  const active = activeTurn(connection, turnId);
  if (active === undefined) {
    return;
  }
  const { room, activity } = active;
  const { follow, fightUse, turn } = activity;
  const final = follow === undefined;
  broadcast(room, { type: "finish", turnId, result, final }, connection.peer);
  room.activity = undefined;
  if (follow !== undefined && isConnected(room, follow.reviverId)) {
    startFollow(room, activity, follow, leadTaps);
    return;
  }
  broadcastRoom(room);
  if (final && fightUse !== undefined) {
    resolveFightUse(room, turn.playerId, fightUse, result);
  }
}

export function cancelTurnsNeeding(room: Room, player: Player) {
  const activity = room.activity;
  if (activity?.turn.playerId !== player.id && activity?.follow?.reviverId !== player.id) {
    return;
  }
  room.activity = undefined;
  const reason = `${player.name} dropped out.`;
  broadcast(room, { type: "cancelled", turnId: activity.turn.turnId, reason });
}

export function catchUpOnTurn(peer: Peer, activity: Activity | undefined) {
  if (activity === undefined) {
    return;
  }
  const { turn, startMs, steps } = activity;
  send(peer, { type: "turn", turn });
  if (startMs !== undefined) {
    send(peer, { type: "begin", turnId: turn.turnId, startMs });
    send(peer, { type: "steps", turnId: turn.turnId, steps });
  }
}

function startFollow(
  room: Room,
  { turn: lead, fightUse }: Activity,
  { reviverId, effects }: PendingFollow,
  leadTaps: number[],
) {
  const play = { actionId: REVIVE.id, seed: lead.play.seed, effects, leadTaps };
  openTurn(room, { playerId: reviverId, play, revive: lead.revive }, { fightUse });
}

function openTurn(room: Room, details: Omit<Turn, "turnId">, afterTurn: AfterTurn) {
  const turn = { turnId: room.nextTurnId++, ...details };
  room.activity = { turn, startMs: undefined, steps: [], ...afterTurn };
  broadcast(room, { type: "turn", turn });
}

function activeTurn({ room, playerId }: Connection, turnId: number): ActiveTurn | undefined {
  const activity = room?.activity;
  if (
    room === undefined ||
    activity?.turn.turnId !== turnId ||
    activity.turn.playerId !== playerId
  ) {
    return undefined;
  }
  return { room, activity };
}
