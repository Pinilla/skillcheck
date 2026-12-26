import { REVIVE } from "../game/abilities.ts";
import {
  dropFighter,
  markAway,
  markBack,
  resolveAbility,
  resolveDefense,
  resolveRevive,
  skipTurn,
} from "../game/fight/fight.ts";
import {
  livingFighters,
  type FightEvent,
  type Fighter,
  type FightState,
  type FightUpdate,
  type PendingDefense,
} from "../game/fight/state.ts";
import type { MinigameResult } from "../game/minigames/minigame.ts";
import { createDefenseRun, type DefenseRun } from "./defense-run.ts";
import { broadcast, isConnected, send, type FightUse, type Peer, type Room } from "./room.ts";

const MAX_SKIPPED_TURNS = 64;

export function runningFight(room: Room | undefined): FightState | undefined {
  return room?.fight?.outcome === undefined ? room?.fight : undefined;
}

export function updateFight(room: Room, update: FightUpdate) {
  applyUpdate(room, update);
  continueFight(room);
}

export function resolveFightUse(
  room: Room,
  playerId: string,
  { abilityId, targetId }: FightUse,
  result: MinigameResult,
) {
  const fight = runningFight(room);
  if (fight === undefined) {
    return;
  }
  const isRevive = abilityId === REVIVE.id && targetId !== undefined;
  updateFight(
    room,
    isRevive
      ? resolveRevive(fight, playerId, targetId, result)
      : resolveAbility(fight, playerId, abilityId, targetId, result),
  );
}

export function returnToFight(room: Room, playerId: string, peer: Peer) {
  if (room.fight === undefined) {
    return;
  }
  room.fight = markBack(room.fight, playerId);
  send(peer, { type: "fight", fight: room.fight, events: [] });
  const progress = room.defenseRun?.progress();
  if (room.defenseRun !== undefined && progress !== undefined) {
    send(peer, { type: "defense-start", defenseId: room.defenseRun.id, ...progress });
  }
  continueFight(room);
}

export function stepAwayFromFight(room: Room, playerId: string) {
  if (room.fight !== undefined) {
    room.fight = markAway(room.fight, playerId);
    continueFight(room);
  }
}

export function quitFight(room: Room, playerId: string) {
  const fight = runningFight(room);
  if (fight !== undefined) {
    updateFight(room, dropFighter(fight, playerId));
  }
}

function applyUpdate(room: Room, { state, events }: FightUpdate) {
  room.fight = state;
  broadcastFight(room, state, events);
}

function broadcastFight(room: Room, fight: FightState, events: FightEvent[]) {
  broadcast(room, { type: "fight", fight, events });
}

function continueFight(room: Room) {
  skipAbsentTurns(room);
  runPendingDefense(room);
}

function skipAbsentTurns(room: Room) {
  for (let skipped = 0; skipped < MAX_SKIPPED_TURNS; skipped++) {
    const fight = runningFight(room);
    if (fight === undefined || room.activity !== undefined) {
      return;
    }
    const activeId = fight.activeId ?? "";
    if (isConnected(room, activeId) || connectedFighters(room).length === 0) {
      return;
    }
    const update = skipTurn(fight, activeId);
    if ("refused" in update) {
      return;
    }
    applyUpdate(room, update);
  }
}

function runPendingDefense(room: Room) {
  const pending = room.fight?.defense;
  if (room.defenseRun?.id !== pending?.id) {
    room.defenseRun?.stop();
    room.defenseRun = pending === undefined ? undefined : newDefenseRun(room, pending);
  }
  room.defenseRun?.settle();
}

function newDefenseRun(room: Room, defense: PendingDefense): DefenseRun {
  return createDefenseRun(defense, {
    presentDefenders: () =>
      connectedFighters(room)
        .map(({ id }) => id)
        .filter((id) => defense.defenderIds.includes(id)),
    isAnyoneFighting: () => connectedFighters(room).length > 0,
    onStart() {
      broadcast(room, { type: "defense-start", defenseId: defense.id, elapsedMs: 0, moves: {} });
    },
    onFinish(moves) {
      if (room.fight !== undefined) {
        updateFight(room, resolveDefense(room.fight, moves));
      }
    },
  });
}

function connectedFighters(room: Room): Fighter[] {
  return room.fight === undefined
    ? []
    : livingFighters(room.fight).filter(({ id }) => isConnected(room, id));
}
