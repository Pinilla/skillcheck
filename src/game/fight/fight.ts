import { REVIVE, abilityById, type Action, type ClassId } from "../abilities.ts";
import type { MovesByDefender } from "../defenses/defense.ts";
import type { Effect } from "../effects.ts";
import type { MinigameResult } from "../minigames/minigame.ts";
import { judge } from "../outcome.ts";
import { applyEffect, mendAtTurnStart, type EffectContext } from "./ability-effects.ts";
import { beginDragonTurn, beginNextAttack, endDragonTurn, finishAttack } from "./dragon-turn.ts";
import { ABILITY_RULES, FIGHT_SETTINGS } from "./rules.ts";
import {
  activeDebuffs,
  fighterById,
  knockOut,
  livingFighters,
  noDebuffs,
  recordChanges,
  type Fighter,
  type FightRefusal,
  type FightState,
  type FightUpdate,
  type Note,
} from "./state.ts";
import { creditMinigame, emptyStats, statsOf } from "./stats.ts";

export type FightMember = {
  id: string;
  name: string;
  classId: ClassId;
};

type SuccessfulAction = Pick<EffectContext, "draft" | "note" | "user" | "outcome">;

export function startFight(members: readonly FightMember[], seed: number): FightState {
  const fighters = members.map(newFighter);
  const dragonHealth = FIGHT_SETTINGS.dragon.healthPerFighter * fighters.length;
  return {
    seed,
    round: 1,
    activeId: fighters[0]?.id,
    fighters,
    dragon: {
      health: dragonHealth,
      maxHealth: dragonHealth,
      weakening: 0,
      weakenedBy: undefined,
      staggered: false,
      staggeredBy: undefined,
      turnsTaken: 0,
      attacksLeft: [],
      enraged: false,
    },
    defense: undefined,
    defensesStarted: 0,
    outcome: undefined,
    stats: Object.fromEntries(fighters.map((fighter) => [fighter.id, emptyStats()])),
    enragedAtRound: undefined,
  };
}

export function abilityRefusal(
  state: FightState,
  playerId: string,
  abilityId: string,
  targetId: string | undefined,
): string | undefined {
  const blocker = abilityBlocker(state, playerId, abilityId);
  if (blocker !== undefined || !needsAlly(abilityId)) {
    return blocker;
  }
  return allyTargets(state, playerId, abilityId).some(({ id }) => id === targetId)
    ? undefined
    : "Pick a teammate who is still standing.";
}

export function abilityBlocker(
  state: FightState,
  playerId: string,
  abilityId: string,
): string | undefined {
  const user = fighterById(state, playerId);
  if (user === undefined || abilityById(abilityId)?.classId !== user.classId) {
    return "That isn't one of your abilities.";
  }
  const notYourTurn = turnRefusal(state, playerId);
  if (notYourTurn !== undefined || !needsSomeoneToHelp(abilityId)) {
    return notYourTurn;
  }
  return peopleToHelp(state, playerId, abilityId).length > 0
    ? undefined
    : "There's no teammate left to help.";
}

export function needsAlly(abilityId: string): boolean {
  const target = ABILITY_RULES[abilityId]?.target;
  return target === "ally" || target === "teammate";
}

export function allyTargets(state: FightState, playerId: string, abilityId: string): Fighter[] {
  return needsAlly(abilityId) ? peopleToHelp(state, playerId, abilityId) : [];
}

export function boostOf(state: FightState, playerId: string): number {
  return fighterById(state, playerId)?.boost ?? 0;
}

export function debuffsOf(state: FightState, playerId: string): Effect[] {
  const fighter = fighterById(state, playerId);
  return fighter === undefined ? [] : activeDebuffs(fighter);
}

export function resolveAbility(
  state: FightState,
  playerId: string,
  abilityId: string,
  targetId: string | undefined,
  result: MinigameResult,
): FightUpdate {
  const ability = abilityById(abilityId);
  const rule = ABILITY_RULES[abilityId];
  if (ability === undefined || rule === undefined) {
    return { state, events: [] };
  }
  return resolveAction(state, playerId, ability, result, ({ draft, note, user, outcome }) => {
    const label = `${user.name}'s ${ability.name}${outcome.tier === "crit" ? " crits" : ""}`;
    applyEffect({ draft, note, user, rule, outcome, label, targetId });
  });
}

export function reviveRefusal(
  state: FightState,
  reviverId: string,
  downedId: string,
): string | undefined {
  const downed = fighterById(state, downedId);
  if (downed === undefined || !downed.downed) {
    return "Only a downed teammate can be revived.";
  }
  if (downed.revived) {
    return `${downed.name} was already revived once this fight.`;
  }
  return turnRefusal(state, reviverId);
}

export function downedTeammates(state: FightState, playerId: string): Fighter[] {
  return state.fighters.filter((fighter) => fighter.downed && fighter.id !== playerId);
}

export function resolveRevive(
  state: FightState,
  reviverId: string,
  downedId: string,
  result: MinigameResult,
): FightUpdate {
  return resolveAction(state, reviverId, REVIVE, result, ({ draft, note, user, outcome }) => {
    bringBack(draft, user, requireFighter(draft, downedId), outcome.power, note);
  });
}

export function skipTurn(state: FightState, playerId: string): FightUpdate | FightRefusal {
  const notYourTurn = turnRefusal(state, playerId);
  if (notYourTurn !== undefined) {
    return { refused: notYourTurn };
  }
  return recordChanges(state, (draft, note) => {
    note(`${requireFighter(draft, playerId).name} skips a turn.`, { at: playerId });
    passTurn(draft, playerId, note);
  });
}

export function resolveDefense(state: FightState, moves: MovesByDefender): FightUpdate {
  return recordChanges(state, (draft, note) => {
    if (draft.defense === undefined) {
      return;
    }
    finishAttack(draft, draft.defense, moves, note);
    continueDragonTurn(draft, note);
  });
}

export function markAway(state: FightState, playerId: string): FightState {
  return withAway(state, playerId, true);
}

export function markBack(state: FightState, playerId: string): FightState {
  return withAway(state, playerId, false);
}

export function dropFighter(state: FightState, playerId: string): FightUpdate {
  return recordChanges(state, (draft, note) => {
    const fighter = fighterById(draft, playerId);
    if (fighter === undefined || draft.outcome !== undefined) {
      return;
    }
    fighter.away = true;
    fighter.revived = true;
    if (fighter.downed) {
      return;
    }
    const wasActive = draft.activeId === playerId;
    note(`${fighter.name} left the fight.`, { tone: "loss", at: fighter.id });
    knockOut(draft, fighter, note);
    if (wasActive) {
      passTurn(draft, playerId, note);
    }
  });
}

function resolveAction(
  state: FightState,
  userId: string,
  action: Action,
  result: MinigameResult,
  succeed: (success: SuccessfulAction) => void,
): FightUpdate {
  return recordChanges(state, (draft, note) => {
    const user = requireFighter(draft, userId);
    const outcome = judge(result, action.critThreshold);
    user.boost = 0;
    creditMinigame(draft, user.id, outcome.tier, result.score);
    if (outcome.tier === "failed") {
      noteFailure(note, user, action);
    } else {
      succeed({ draft, note, user, outcome });
    }
    passTurn(draft, userId, note);
  });
}

function needsSomeoneToHelp(abilityId: string): boolean {
  return needsAlly(abilityId) || ABILITY_RULES[abilityId]?.target === "other-teammates";
}

function peopleToHelp(state: FightState, playerId: string, abilityId: string): Fighter[] {
  const canHelpSelf = ABILITY_RULES[abilityId]?.target === "ally";
  return livingFighters(state).filter((fighter) => canHelpSelf || fighter.id !== playerId);
}

function newFighter(member: FightMember): Fighter {
  const maxHealth = FIGHT_SETTINGS.maxHealth[member.classId];
  return {
    ...member,
    health: maxHealth,
    maxHealth,
    downed: false,
    away: false,
    block: 0,
    guardedBy: undefined,
    shield: 0,
    shieldFrom: undefined,
    hitBack: 0,
    mending: undefined,
    boost: 0,
    debuffs: noDebuffs(),
    revived: false,
    threat: 0,
    defendedThisTurn: false,
    satOutLastTurn: false,
  };
}

function withAway(state: FightState, playerId: string, away: boolean): FightState {
  return {
    ...state,
    fighters: state.fighters.map((fighter) =>
      fighter.id === playerId ? { ...fighter, away } : fighter,
    ),
  };
}

function bringBack(
  draft: FightState,
  reviver: Fighter,
  downed: Fighter,
  power: number,
  note: Note,
) {
  const fraction = Math.min(1, FIGHT_SETTINGS.revive.baseHealthFraction * power);
  statsOf(draft, reviver.id).revives += 1;
  downed.downed = false;
  downed.revived = true;
  downed.health = Math.max(1, Math.round(downed.maxHealth * fraction));
  note(`${reviver.name} brings ${downed.name} back with ${downed.health} health.`, {
    tone: "gain",
    at: downed.id,
    popup: "Revived!",
    sound: "revive",
    motions: [{ who: downed.id, how: "hop" }],
  });
}

function noteFailure(note: Note, user: Fighter, action: Action) {
  note(`${user.name}'s ${action.name} fails.`, {
    tone: "loss",
    at: user.id,
    popup: "Failed",
    sound: "fail",
    motions: [{ who: user.id, how: "flinch" }],
  });
}

function turnRefusal(state: FightState, playerId: string): string | undefined {
  if (state.outcome !== undefined) {
    return "The fight is over.";
  }
  return state.activeId === playerId ? undefined : "It isn't your turn.";
}

function passTurn(draft: FightState, playerId: string, note: Note) {
  if (draft.outcome !== undefined) {
    return;
  }
  const next = nextFighterAfter(draft, playerId);
  if (next !== undefined) {
    beginTurn(draft, next, note);
    return;
  }
  beginDragonTurn(draft, note);
}

function continueDragonTurn(draft: FightState, note: Note) {
  if (draft.outcome !== undefined || beginNextAttack(draft, note)) {
    return;
  }
  endDragonTurn(draft);
  draft.round += 1;
  const first = livingFighters(draft)[0];
  if (first !== undefined) {
    beginTurn(draft, first, note);
  }
}

function nextFighterAfter(draft: FightState, playerId: string): Fighter | undefined {
  const index = draft.fighters.findIndex((fighter) => fighter.id === playerId);
  return draft.fighters.slice(index + 1).find((fighter) => !fighter.downed);
}

function beginTurn(draft: FightState, fighter: Fighter, note: Note) {
  draft.activeId = fighter.id;
  note(`Round ${draft.round}: ${fighter.name}'s turn.`, {
    at: fighter.id,
    motions: [{ who: fighter.id, how: "hop" }],
  });
  mendAtTurnStart(draft, fighter, note);
}

function requireFighter(state: FightState, playerId: string): Fighter {
  const fighter = fighterById(state, playerId);
  if (fighter === undefined) {
    throw new Error(`no fighter ${playerId}`);
  }
  return fighter;
}
