import { randomInt, randomUUID } from "node:crypto";
import { REVIVE, abilityById, type ClassId } from "../game/abilities.ts";
import type { Effect } from "../game/effects.ts";
import type { MinigameResult, MinigameStep } from "../game/minigames/minigame.ts";
import {
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  type ClientMessage,
  type MinigamePlay,
  type RoomSummary,
  type ServerMessage,
  type Turn,
} from "../game/protocol.ts";
import { randomSeed } from "../game/random.ts";
import { parseClientMessage } from "./client-messages.ts";

export type Peer = { send(text: string): void };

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

type Player = {
  id: string;
  name: string;
  classId: ClassId;
  peer: Peer | undefined;
};

type PendingFollow = {
  reviverId: string;
  effects: Effect[];
};

type Activity = {
  turn: Turn;
  startMs: number | undefined;
  steps: MinigameStep[];
  follow: PendingFollow | undefined;
};

type Room = {
  code: string;
  players: Map<string, Player>;
  visitors: Set<Peer>;
  activity: Activity | undefined;
  nextTurnId: number;
  expiry: ReturnType<typeof setTimeout> | undefined;
};

type Connection = {
  peer: Peer;
  room: Room | undefined;
  playerId: string | undefined;
};

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_LENGTH = 4;
const MAX_STORED_STEPS = 200_000;

export function createRooms(options: RoomsOptions): Rooms {
  const rooms = new Map<string, Room>();

  function connect(peer: Peer): PeerSession {
    const connection: Connection = { peer, room: undefined, playerId: undefined };
    return {
      receive(text) {
        const message = parseClientMessage(text);
        if (message === undefined) {
          send(peer, { type: "error", message: "That message didn't make sense." });
          return;
        }
        handle(connection, message);
      },
      disconnect: () => dropConnection(connection),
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
      case "join":
        join(connection, message.name, message.classId);
        return;
      case "play":
        play(connection, message.actionId, message.effects, message.seed);
        return;
      case "revive":
        revive(connection, message.downedId, message.effects, message.seed);
        return;
      case "begin":
        begin(connection, message.turnId, message.startMs);
        return;
      case "steps":
        relaySteps(connection, message.turnId, message.steps);
        return;
      case "finish":
        finish(connection, message.turnId, message.result, message.leadTaps);
        return;
      case "leave":
        leaveRoom(connection);
        return;
    }
  }

  function createRoom(): Room {
    const room: Room = {
      code: unusedRoomCode(),
      players: new Map(),
      visitors: new Set(),
      activity: undefined,
      nextTurnId: 1,
      expiry: undefined,
    };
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
    leaveRoom(connection);
    connection.room = room;
    clearTimeout(room.expiry);
    room.expiry = undefined;
    const player = playerId === undefined ? undefined : room.players.get(playerId);
    if (player === undefined) {
      room.visitors.add(connection.peer);
      send(connection.peer, { type: "room", room: summarize(room) });
      return;
    }
    seat(connection, player);
  }

  function seat(connection: Connection, player: Player) {
    const room = connection.room;
    if (room === undefined) {
      return;
    }
    if (player.peer !== undefined && player.peer !== connection.peer) {
      send(player.peer, { type: "error", message: "You joined from another tab." });
    }
    room.visitors.delete(connection.peer);
    player.peer = connection.peer;
    connection.playerId = player.id;
    send(connection.peer, { type: "joined", playerId: player.id });
    broadcastRoom(room);
    catchUp(connection.peer, room.activity);
  }

  function catchUp(peer: Peer, activity: Activity | undefined) {
    if (activity === undefined) {
      return;
    }
    send(peer, { type: "turn", turn: activity.turn });
    if (activity.startMs === undefined) {
      return;
    }
    send(peer, { type: "begin", turnId: activity.turn.turnId, startMs: activity.startMs });
    send(peer, { type: "steps", turnId: activity.turn.turnId, steps: activity.steps });
  }

  function join(connection: Connection, rawName: string, classId: ClassId) {
    const room = connection.room;
    const name = rawName.trim().slice(0, MAX_NAME_LENGTH);
    if (room === undefined || connection.playerId !== undefined) {
      return;
    }
    const problem = joinProblem(room, name, classId);
    if (problem !== undefined) {
      send(connection.peer, { type: "error", message: problem });
      return;
    }
    const player: Player = { id: randomUUID(), name, classId, peer: undefined };
    room.players.set(player.id, player);
    seat(connection, player);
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

  function play(connection: Connection, actionId: string, effects: Effect[], seed?: number) {
    const player = seatedPlayer(connection);
    if (player === undefined || !isFree(connection)) {
      return;
    }
    if (abilityById(actionId)?.classId !== player.classId) {
      send(connection.peer, { type: "error", message: "That isn't one of your abilities." });
      return;
    }
    startTurn(connection.room, player.id, { actionId, seed: seed ?? randomSeed(), effects });
  }

  function revive(connection: Connection, downedId: string, effects: Effect[], seed?: number) {
    const reviver = seatedPlayer(connection);
    const downed = connection.room?.players.get(downedId);
    if (reviver === undefined || !isFree(connection)) {
      return;
    }
    if (downed === undefined || downed.id === reviver.id || downed.peer === undefined) {
      send(connection.peer, { type: "error", message: "That teammate isn't here to revive." });
      return;
    }
    startTurn(
      connection.room,
      downed.id,
      { actionId: REVIVE.id, seed: seed ?? randomSeed(), effects: [] },
      { reviverId: reviver.id, effects },
    );
  }

  function seatedPlayer(connection: Connection): Player | undefined {
    if (connection.playerId === undefined) {
      return undefined;
    }
    return connection.room?.players.get(connection.playerId);
  }

  function isFree(connection: Connection): boolean {
    if (connection.room?.activity === undefined) {
      return true;
    }
    send(connection.peer, { type: "error", message: "Wait for the current minigame to end." });
    return false;
  }

  function startTurn(
    room: Room | undefined,
    playerId: string,
    play: MinigamePlay,
    follow?: PendingFollow,
  ) {
    if (room === undefined) {
      return;
    }
    const revive =
      follow === undefined ? undefined : { reviverId: follow.reviverId, downedId: playerId };
    const turn: Turn = { turnId: room.nextTurnId++, playerId, play, revive };
    room.activity = { turn, startMs: undefined, steps: [], follow };
    broadcast(room, { type: "turn", turn });
    broadcastRoom(room);
  }

  function activeActivity(connection: Connection, turnId: number): Activity | undefined {
    const activity = connection.room?.activity;
    if (
      activity === undefined ||
      activity.turn.turnId !== turnId ||
      activity.turn.playerId !== connection.playerId
    ) {
      return undefined;
    }
    return activity;
  }

  function begin(connection: Connection, turnId: number, startMs: number) {
    const activity = activeActivity(connection, turnId);
    if (activity === undefined || activity.startMs !== undefined || connection.room === undefined) {
      return;
    }
    activity.startMs = startMs;
    broadcast(connection.room, { type: "begin", turnId, startMs }, connection.peer);
  }

  function relaySteps(connection: Connection, turnId: number, steps: MinigameStep[]) {
    const activity = activeActivity(connection, turnId);
    if (activity === undefined || activity.startMs === undefined || connection.room === undefined) {
      return;
    }
    if (activity.steps.length < MAX_STORED_STEPS) {
      activity.steps.push(...steps);
    }
    broadcast(connection.room, { type: "steps", turnId, steps }, connection.peer);
  }

  function finish(
    connection: Connection,
    turnId: number,
    result: MinigameResult,
    leadTaps: number[] | undefined,
  ) {
    const activity = activeActivity(connection, turnId);
    const room = connection.room;
    if (activity === undefined || room === undefined) {
      return;
    }
    const follow = activity.follow;
    const final = follow === undefined;
    broadcast(room, { type: "finish", turnId, result, final }, connection.peer);
    room.activity = undefined;
    if (follow === undefined) {
      broadcastRoom(room);
      return;
    }
    startFollow(room, activity.turn, follow, leadTaps ?? []);
  }

  function startFollow(room: Room, lead: Turn, follow: PendingFollow, leadTaps: number[]) {
    const reviver = room.players.get(follow.reviverId);
    if (reviver?.peer === undefined) {
      broadcastRoom(room);
      return;
    }
    const turn: Turn = {
      turnId: room.nextTurnId++,
      playerId: reviver.id,
      play: { actionId: REVIVE.id, seed: lead.play.seed, effects: follow.effects, leadTaps },
      revive: lead.revive,
    };
    room.activity = { turn, startMs: undefined, steps: [], follow: undefined };
    broadcast(room, { type: "turn", turn });
  }

  function leaveRoom(connection: Connection) {
    const room = connection.room;
    const player = detach(connection);
    if (room === undefined) {
      return;
    }
    if (player !== undefined) {
      room.players.delete(player.id);
      afterPlayerGone(room, player);
    }
    expireIfEmpty(room);
  }

  function dropConnection(connection: Connection) {
    const room = connection.room;
    const player = detach(connection);
    if (room === undefined) {
      return;
    }
    if (player !== undefined) {
      afterPlayerGone(room, player);
    }
    expireIfEmpty(room);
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

  function afterPlayerGone(room: Room, player: Player) {
    cancelTurnsNeeding(room, player);
    broadcastRoom(room);
  }

  function cancelTurnsNeeding(room: Room, player: Player) {
    const activity = room.activity;
    if (activity === undefined) {
      return;
    }
    const isPlaying = activity.turn.playerId === player.id;
    const isWaitingToRevive = activity.follow?.reviverId === player.id;
    if (!isPlaying && !isWaitingToRevive) {
      return;
    }
    room.activity = undefined;
    const reason = `${player.name} dropped out.`;
    broadcast(room, { type: "cancelled", turnId: activity.turn.turnId, reason });
  }

  function expireIfEmpty(room: Room) {
    const anyoneHere =
      room.visitors.size > 0 ||
      [...room.players.values()].some((player) => player.peer !== undefined);
    if (anyoneHere || room.expiry !== undefined) {
      return;
    }
    room.expiry = setTimeout(() => rooms.delete(room.code), options.idleRoomLifetimeMs);
    room.expiry.unref();
  }

  function broadcastRoom(room: Room) {
    const message: ServerMessage = { type: "room", room: summarize(room) };
    broadcast(room, message);
    for (const visitor of room.visitors) {
      send(visitor, message);
    }
  }

  return {
    connect,
    roomCount: () => rooms.size,
    close() {
      for (const room of rooms.values()) {
        clearTimeout(room.expiry);
      }
      rooms.clear();
    },
  };
}

function summarize(room: Room): RoomSummary {
  return {
    code: room.code,
    players: [...room.players.values()].map((player) => ({
      id: player.id,
      name: player.name,
      classId: player.classId,
      connected: player.peer !== undefined,
    })),
    busy: room.activity !== undefined,
  };
}

function broadcast(room: Room, message: ServerMessage, except?: Peer) {
  for (const player of room.players.values()) {
    if (player.peer !== undefined && player.peer !== except) {
      send(player.peer, message);
    }
  }
}

function send(peer: Peer, message: ServerMessage) {
  peer.send(JSON.stringify(message));
}
