import { randomInt, randomUUID } from "node:crypto";
import type { ClassId } from "../game/abilities.ts";
import type { DefenseMove } from "../game/defenses/defense.ts";
import { MAX_NAME_LENGTH, MAX_PLAYERS, type ClientMessage } from "../game/protocol.ts";
import { parseClientMessage } from "./client-messages.ts";
import type { DefenseRun } from "./defense-run.ts";
import { quitFight, returnToFight, stepAwayFromFight } from "./room-fight.ts";
import {
  beginTurn,
  cancelTurnsNeeding,
  catchUpOnTurn,
  finishTurn,
  relaySteps,
} from "./room-turns.ts";
import {
  broadcast,
  broadcastRoom,
  connectedPlayers,
  emptyRoom,
  refuse,
  seatedPlayer,
  send,
  sendRoom,
  type Connection,
  type Peer,
  type Player,
  type Room,
} from "./room.ts";
import {
  requestFight,
  requestFightAbility,
  requestFightRevive,
  requestPlay,
  requestRevive,
  requestSkip,
} from "./turn-requests.ts";

export type PeerSession = {
  receive(text: string): void;
  disconnect(): void;
};

export type RoomsOptions = {
  idleRoomLifetimeMs: number;
};

export type Rooms = {
  connect(peer: Peer): PeerSession;
  roomCount(): number;
  close(): void;
};

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_LENGTH = 4;

export function createRooms(options: RoomsOptions): Rooms {
  const rooms = new Map<string, Room>();

  function connect(peer: Peer): PeerSession {
    const connection: Connection = { peer, room: undefined, playerId: undefined };
    return {
      receive(text) {
        const message = parseClientMessage(text);
        if (message === undefined) {
          refuse(peer, "That message didn't make sense.");
          return;
        }
        handle(connection, message);
      },
      disconnect: () => exitRoom(connection, afterPlayerDropped),
    };
  }

  function handle(connection: Connection, message: ClientMessage) {
    switch (message.type) {
      case "create-room":
        enterRoom(connection, createRoom(), undefined);
        return;
      case "hello":
        greet(connection, message.room, message.playerId);
        return;
      case "leave":
        exitRoom(connection, afterPlayerLeft);
        return;
      default:
        handleInRoom(connection, message);
    }
  }

  function createRoom(): Room {
    const room = emptyRoom(unusedRoomCode());
    rooms.set(room.code, room);
    return room;
  }

  function unusedRoomCode(): string {
    for (;;) {
      const code = Array.from(
        { length: ROOM_CODE_LENGTH },
        () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)],
      ).join("");
      if (!rooms.has(code)) {
        return code;
      }
    }
  }

  function greet(connection: Connection, code: string, playerId: string | undefined) {
    const room = rooms.get(code);
    if (room === undefined) {
      send(connection.peer, { type: "no-room", code });
      return;
    }
    enterRoom(connection, room, playerId);
  }

  function enterRoom(connection: Connection, room: Room, playerId: string | undefined) {
    exitRoom(connection, afterPlayerLeft);
    connection.room = room;
    clearTimeout(room.expiry);
    room.expiry = undefined;
    const player = playerId === undefined ? undefined : room.players.get(playerId);
    if (player === undefined) {
      room.visitors.add(connection.peer);
      sendRoom(room, connection.peer);
      return;
    }
    seat(connection, room, player);
  }

  function exitRoom(connection: Connection, settle: (room: Room, player: Player) => void) {
    const room = connection.room;
    const player = detach(connection);
    if (room === undefined) {
      return;
    }
    if (player !== undefined) {
      settle(room, player);
    }
    expireIfEmpty(room);
  }

  function expireIfEmpty(room: Room) {
    const anyoneHere = room.visitors.size > 0 || connectedPlayers(room).length > 0;
    if (anyoneHere || room.expiry !== undefined) {
      return;
    }
    room.expiry = setTimeout(() => {
      room.defenseRun?.stop();
      rooms.delete(room.code);
    }, options.idleRoomLifetimeMs);
    room.expiry.unref();
  }

  return {
    connect,
    roomCount: () => rooms.size,
    close() {
      for (const room of rooms.values()) {
        clearTimeout(room.expiry);
        room.defenseRun?.stop();
      }
      rooms.clear();
    },
  };
}

function handleInRoom(
  connection: Connection,
  message: Exclude<ClientMessage, { type: "create-room" | "hello" | "leave" }>,
) {
  switch (message.type) {
    case "join":
      join(connection, message.name, message.classId);
      return;
    case "play":
      requestPlay(connection, message.actionId, message.effects, message.seed);
      return;
    case "revive":
      requestRevive(connection, message.downedId, message.effects, message.seed);
      return;
    case "begin":
      beginTurn(connection, message.turnId, message.startMs);
      return;
    case "steps":
      relaySteps(connection, message.turnId, message.steps);
      return;
    case "finish":
      finishTurn(connection, message.turnId, message.result, message.leadTaps);
      return;
    case "start-fight":
      requestFight(connection, message.seed);
      return;
    case "fight-ability":
      requestFightAbility(connection, message.abilityId, message.targetId, message.seed);
      return;
    case "fight-revive":
      requestFightRevive(connection, message.downedId, message.seed);
      return;
    case "skip-turn":
      requestSkip(connection);
      return;
    case "defense-ready":
      defenseRunFor(connection, message.defenseId)?.markReady(connection.playerId ?? "");
      return;
    case "defense-moves":
      relayDefenseMoves(connection, message.defenseId, message.moves);
      return;
    case "defense-done":
      defenseRunFor(connection, message.defenseId)?.markDone(connection.playerId ?? "");
      return;
  }
}

function join(connection: Connection, rawName: string, classId: ClassId) {
  const room = connection.room;
  const name = rawName.trim().slice(0, MAX_NAME_LENGTH);
  if (room === undefined || connection.playerId !== undefined) {
    return;
  }
  const problem = joinProblem(room, name, classId);
  if (problem !== undefined) {
    refuse(connection.peer, problem);
    return;
  }
  const player: Player = { id: randomUUID(), name, classId, peer: undefined };
  room.players.set(player.id, player);
  seat(connection, room, player);
}

function joinProblem(room: Room, name: string, classId: ClassId): string | undefined {
  if (name === "") {
    return "Type a name first.";
  }
  if (room.players.size >= MAX_PLAYERS) {
    return `The room is full. It holds ${MAX_PLAYERS} players.`;
  }
  if ([...room.players.values()].some((player) => player.classId === classId)) {
    return "Someone already picked that class.";
  }
  return undefined;
}

function seat(connection: Connection, room: Room, player: Player) {
  const { peer } = connection;
  if (player.peer !== undefined && player.peer !== peer) {
    refuse(player.peer, "You joined from another tab.");
  }
  room.visitors.delete(peer);
  player.peer = peer;
  connection.playerId = player.id;
  send(peer, { type: "joined", playerId: player.id });
  broadcastRoom(room);
  returnToFight(room, player.id, peer);
  catchUpOnTurn(peer, room.activity);
}

function detach(connection: Connection): Player | undefined {
  const player = seatedPlayer(connection);
  connection.room?.visitors.delete(connection.peer);
  connection.room = undefined;
  connection.playerId = undefined;
  if (player === undefined || player.peer !== connection.peer) {
    return undefined;
  }
  player.peer = undefined;
  return player;
}

function afterPlayerLeft(room: Room, player: Player) {
  room.players.delete(player.id);
  cancelTurnsNeeding(room, player);
  quitFight(room, player.id);
  broadcastRoom(room);
}

function afterPlayerDropped(room: Room, player: Player) {
  cancelTurnsNeeding(room, player);
  stepAwayFromFight(room, player.id);
  broadcastRoom(room);
}

function defenseRunFor(connection: Connection, defenseId: number): DefenseRun | undefined {
  const run = connection.room?.defenseRun;
  return run?.id === defenseId && seatedPlayer(connection) !== undefined ? run : undefined;
}

function relayDefenseMoves(connection: Connection, defenseId: number, moves: DefenseMove[]) {
  const run = defenseRunFor(connection, defenseId);
  const { room, playerId, peer } = connection;
  if (run === undefined || room === undefined || playerId === undefined) {
    return;
  }
  if (run.addMoves(playerId, moves)) {
    broadcast(room, { type: "defense-moves", defenseId, defenderId: playerId, moves }, peer);
  }
}
