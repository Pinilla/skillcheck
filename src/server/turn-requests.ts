import { REVIVE, abilityById } from "../game/abilities.ts";
import type { Effect } from "../game/effects.ts";
import {
  abilityRefusal,
  boostOf,
  debuffsOf,
  reviveRefusal,
  skipTurn,
  startFight,
} from "../game/fight/fight.ts";
import type { FightState } from "../game/fight/state.ts";
import { randomSeed } from "../game/random.ts";
import { runningFight, updateFight } from "./room-fight.ts";
import { startTurn } from "./room-turns.ts";
import {
  connectedPlayers,
  isConnected,
  refuse,
  seatedPlayer,
  type Connection,
  type Player,
  type Room,
} from "./room.ts";

type Seat = { room: Room; player: Player };

type FightSeat = Seat & { fight: FightState };

export function requestPlay(
  connection: Connection,
  actionId: string,
  effects: Effect[],
  seed = randomSeed(),
) {
  const seat = seatOutsideFight(connection);
  if (seat === undefined) {
    return;
  }
  if (abilityById(actionId)?.classId !== seat.player.classId) {
    refuse(connection.peer, "That isn't one of your abilities.");
    return;
  }
  startTurn(seat.room, seat.player.id, { actionId, seed, effects });
}

export function requestRevive(
  connection: Connection,
  downedId: string,
  effects: Effect[],
  seed = randomSeed(),
) {
  const seat = seatOutsideFight(connection);
  if (seat === undefined) {
    return;
  }
  const { room, player } = seat;
  if (downedId === player.id || !isConnected(room, downedId)) {
    refuse(connection.peer, "That teammate isn't here to revive.");
    return;
  }
  const follow = { reviverId: player.id, effects };
  startTurn(room, downedId, { actionId: REVIVE.id, seed, effects: [] }, { follow });
}

export function requestFight(connection: Connection, seed = randomSeed()) {
  const seat = freeSeat(connection);
  if (seat === undefined) {
    return;
  }
  if (runningFight(seat.room) !== undefined) {
    refuse(connection.peer, "A fight is already on.");
    return;
  }
  const members = connectedPlayers(seat.room).map(({ id, name, classId }) => ({
    id,
    name,
    classId,
  }));
  updateFight(seat.room, { state: startFight(members, seed), events: [] });
}

export function requestSkip(connection: Connection) {
  const seat = seatInFight(connection);
  if (seat === undefined) {
    return;
  }
  const outcome = skipTurn(seat.fight, seat.player.id);
  if ("refused" in outcome) {
    refuse(connection.peer, outcome.refused);
    return;
  }
  updateFight(seat.room, outcome);
}

export function requestFightAbility(
  connection: Connection,
  abilityId: string,
  targetId: string | undefined,
  seed = randomSeed(),
) {
  const seat = seatInFight(connection);
  if (seat === undefined) {
    return;
  }
  const { room, fight, player } = seat;
  const refusal = abilityRefusal(fight, player.id, abilityId, targetId);
  if (refusal !== undefined) {
    refuse(connection.peer, refusal);
    return;
  }
  const effects = debuffsOf(fight, player.id);
  const boost = boostOf(fight, player.id) || undefined;
  const fightUse = { abilityId, targetId };
  startTurn(room, player.id, { actionId: abilityId, seed, effects, boost }, { fightUse });
}

export function requestFightRevive(connection: Connection, downedId: string, seed = randomSeed()) {
  const seat = seatInFight(connection);
  if (seat === undefined) {
    return;
  }
  const { room, fight, player } = seat;
  const refusal = reviveRefusal(fight, player.id, downedId) ?? offlineRefusal(room, downedId);
  if (refusal !== undefined) {
    refuse(connection.peer, refusal);
    return;
  }
  startTurn(
    room,
    downedId,
    { actionId: REVIVE.id, seed, effects: [] },
    {
      follow: { reviverId: player.id, effects: debuffsOf(fight, player.id) },
      fightUse: { abilityId: REVIVE.id, targetId: downedId },
    },
  );
}

function offlineRefusal(room: Room, downedId: string): string | undefined {
  return isConnected(room, downedId)
    ? undefined
    : "They're offline, so they can't tap their heartbeat.";
}

function seatInFight(connection: Connection): FightSeat | undefined {
  const fight = connection.room?.fight;
  const seat = fight === undefined ? undefined : freeSeat(connection);
  return fight === undefined || seat === undefined ? undefined : { ...seat, fight };
}

function seatOutsideFight(connection: Connection): Seat | undefined {
  const seat = freeSeat(connection);
  if (seat !== undefined && runningFight(seat.room) !== undefined) {
    refuse(connection.peer, "Finish the fight first.");
    return undefined;
  }
  return seat;
}

function freeSeat(connection: Connection): Seat | undefined {
  const { room, peer } = connection;
  const player = seatedPlayer(connection);
  if (room === undefined || player === undefined) {
    return undefined;
  }
  if (room.activity !== undefined) {
    refuse(peer, "Wait for the current minigame to end.");
    return undefined;
  }
  return { room, player };
}
