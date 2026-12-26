import type { ClassId } from "../game/abilities.ts";
import type { Effect } from "../game/effects.ts";
import type { FightState } from "../game/fight/state.ts";
import type { MinigameStep } from "../game/minigames/minigame.ts";
import type { RoomSummary, ServerMessage, Turn } from "../game/protocol.ts";
import type { DefenseRun } from "./defense-run.ts";

export type Peer = { send(text: string): void };

export type Player = {
  id: string;
  name: string;
  classId: ClassId;
  peer: Peer | undefined;
};

export type PendingFollow = {
  reviverId: string;
  effects: Effect[];
};

export type FightUse = {
  abilityId: string;
  targetId: string | undefined;
};

export type AfterTurn = {
  follow?: PendingFollow;
  fightUse?: FightUse;
};

export type Activity = AfterTurn & {
  turn: Turn;
  startMs: number | undefined;
  steps: MinigameStep[];
};

export type Room = {
  code: string;
  players: Map<string, Player>;
  visitors: Set<Peer>;
  activity: Activity | undefined;
  fight: FightState | undefined;
  defenseRun: DefenseRun | undefined;
  nextTurnId: number;
  expiry: ReturnType<typeof setTimeout> | undefined;
};

export type Connection = {
  peer: Peer;
  room: Room | undefined;
  playerId: string | undefined;
};

export function emptyRoom(code: string): Room {
  return {
    code,
    players: new Map(),
    visitors: new Set(),
    activity: undefined,
    fight: undefined,
    defenseRun: undefined,
    nextTurnId: 1,
    expiry: undefined,
  };
}

export function seatedPlayer({ room, playerId }: Connection): Player | undefined {
  return playerId === undefined ? undefined : room?.players.get(playerId);
}

export function connectedPlayers(room: Room): Player[] {
  return [...room.players.values()].filter(({ peer }) => peer !== undefined);
}

export function isConnected(room: Room, playerId: string): boolean {
  return room.players.get(playerId)?.peer !== undefined;
}

export function send(peer: Peer, message: ServerMessage) {
  peer.send(JSON.stringify(message));
}

export function refuse(peer: Peer, message: string) {
  send(peer, { type: "error", message });
}

export function sendRoom(room: Room, peer: Peer) {
  send(peer, { type: "room", room: summarize(room) });
}

export function broadcast(room: Room, message: ServerMessage, except?: Peer) {
  for (const { peer } of room.players.values()) {
    if (peer !== undefined && peer !== except) {
      send(peer, message);
    }
  }
}

export function broadcastRoom(room: Room) {
  broadcast(room, { type: "room", room: summarize(room) });
  for (const visitor of room.visitors) {
    sendRoom(room, visitor);
  }
}

function summarize(room: Room): RoomSummary {
  return {
    code: room.code,
    players: [...room.players.values()].map(({ id, name, classId, peer }) => ({
      id,
      name,
      classId,
      connected: peer !== undefined,
    })),
    busy: room.activity !== undefined,
  };
}
