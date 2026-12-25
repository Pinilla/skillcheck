import { REVIVE, abilityById, type Ability, type ClassId } from "../abilities.ts";
import type { Effect } from "../effects.ts";
import type { Point } from "../geometry.ts";
import type { MinigameResult } from "../minigames/minigame.ts";
import { judge, type Outcome } from "../outcome.ts";
import { applyEffect, DRAGON_TARGET_ID, mendAtTurnStart } from "./ability-effects.ts";
import { distanceToDragon, tileDistance, tileKey, walkingCosts } from "./board.ts";
import { runEnemyPhase } from "./dragon-turn.ts";
import { isStandable } from "./occupancy.ts";
import { ABILITY_RULES, FIGHT_SETTINGS, type AbilityRule } from "./rules.ts";
import {
  activeDebuffs,
  dragonCenter,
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

export { DRAGON_TARGET_ID };

export type FightMember = {
  id: string;
  name: string;
  classId: ClassId;
};

export type Enemy = {
  id: string;
  name: string;
  tile: Point;
};

export function startFight(members: readonly FightMember[]): FightState {
  const fighters = members.map((member, index) => newFighter(member, index));
  const dragon = FIGHT_SETTINGS.dragon;
  const dragonHealth = dragon.healthPerFighter * fighters.length;
  return {
    round: 1,
    activeId: fighters[0]?.id,
    actionPoints: FIGHT_SETTINGS.actionPoints,
    abilityUsed: false,
    fighters,
    dragon: {
      corner: dragon.corner,
      facing: dragon.facing,
      health: dragonHealth,
      maxHealth: dragonHealth,
      weakening: 0,
      weakenedBy: undefined,
      flame: [],
      staggered: false,
      staggeredBy: undefined,
      turnsTaken: 0,
      enraged: false,
    },
    imps: [],
    nextImpNumber: 1,
    rubble: [],
    debris: [],
    outcome: undefined,
    stats: Object.fromEntries(fighters.map((fighter) => [fighter.id, emptyStats()])),
    enragedAtRound: undefined,
  };
}

export function walkableTiles(state: FightState, playerId: string): Map<string, number> {
  const walker = fighterById(state, playerId);
  if (walker === undefined || state.activeId !== playerId) {
    return new Map();
  }
  return walkingCosts(walker.tile, state.actionPoints, (tile) => !isStandable(state, tile));
}

export function moveFighter(
  state: FightState,
  playerId: string,
  to: Point,
): FightUpdate | FightRefusal {
  const notYourTurn = turnRefusal(state, playerId);
  if (notYourTurn !== undefined) {
    return { refused: notYourTurn };
  }
  const cost = walkableTiles(state, playerId).get(tileKey(to));
  if (cost === undefined || cost === 0) {
    return { refused: "You can't reach that tile." };
  }
  return recordChanges(state, (draft, note) => {
    const walker = requireFighter(draft, playerId);
    walker.tile = to;
    draft.actionPoints -= cost;
    note(`${walker.name} moves.`, { tile: to, brief: true, sound: "step" });
    endTurnIfSpent(draft, walker, note);
  });
}

export function abilityRefusal(
  state: FightState,
  playerId: string,
  abilityId: string,
  targetId: string | undefined,
): string | undefined {
  const user = fighterById(state, playerId);
  const ability = abilityById(abilityId);
  const rule = ABILITY_RULES[abilityId];
  if (user === undefined || ability === undefined || rule === undefined) {
    return "That isn't one of your abilities.";
  }
  return (
    turnRefusal(state, playerId) ??
    spendingRefusal(state, user, ability) ??
    targetRefusal(state, user, rule, targetId)
  );
}

export function abilityBlocker(
  state: FightState,
  playerId: string,
  abilityId: string,
): string | undefined {
  const user = fighterById(state, playerId);
  const ability = abilityById(abilityId);
  const rule = ABILITY_RULES[abilityId];
  if (user === undefined || ability === undefined || rule === undefined) {
    return "That isn't one of your abilities.";
  }
  const general = turnRefusal(state, playerId) ?? spendingRefusal(state, user, ability);
  if (general !== undefined) {
    return general;
  }
  switch (rule.target) {
    case "ally":
    case "teammate":
      return targetsInRange(state, playerId, abilityId).length > 0
        ? undefined
        : `Nobody to target within ${tilesText(rule.range)}.`;
    case "enemy":
      return enemiesInRange(state, playerId, abilityId).length > 0
        ? undefined
        : `Nothing to hit within ${tilesText(rule.range)}.`;
    case "dragon":
    case "nobody":
      return targetRefusal(state, user, rule, undefined);
  }
}

export function needsAlly(abilityId: string): boolean {
  const target = ABILITY_RULES[abilityId]?.target;
  return target === "ally" || target === "teammate";
}

export function targetsInRange(state: FightState, playerId: string, abilityId: string): Fighter[] {
  const user = fighterById(state, playerId);
  const rule = ABILITY_RULES[abilityId];
  if (user === undefined || rule === undefined) {
    return [];
  }
  return livingFighters(state).filter(
    (fighter) => targetRefusal(state, user, rule, fighter.id) === undefined,
  );
}

export function enemiesInRange(state: FightState, playerId: string, abilityId: string): Enemy[] {
  const user = fighterById(state, playerId);
  const rule = ABILITY_RULES[abilityId];
  if (user === undefined || rule?.target !== "enemy") {
    return [];
  }
  return allEnemies(state).filter(
    (enemy) => targetRefusal(state, user, rule, enemy.id) === undefined,
  );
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
  return recordChanges(state, (draft, note) => {
    const user = requireFighter(draft, playerId);
    const ability = abilityById(abilityId);
    const rule = ABILITY_RULES[abilityId];
    if (ability === undefined || rule === undefined) {
      return;
    }
    spendAbility(draft, user);
    const outcome = judge(result, ability.critThreshold);
    creditMinigame(draft, user.id, outcome.tier, result.score);
    if (outcome.tier === "failed") {
      noteFailure(note, user, ability.name);
      endTurnIfSpent(draft, user, note);
      return;
    }
    const label = `${user.name}'s ${ability.name}${outcome.tier === "crit" ? " crits" : ""}`;
    applyEffect({ draft, note, user, rule, outcome, label, targetId });
    afterOutcome(draft, user, outcome, note);
  });
}

export function reviveRefusal(
  state: FightState,
  reviverId: string,
  downedId: string,
): string | undefined {
  const reviver = fighterById(state, reviverId);
  const downed = fighterById(state, downedId);
  if (reviver === undefined || downed === undefined || !downed.downed) {
    return "Only a downed teammate can be revived.";
  }
  if (downed.revived) {
    return `${downed.name} was already revived once this fight.`;
  }
  return (
    turnRefusal(state, reviverId) ??
    spendingRefusal(state, reviver, undefined) ??
    (tileDistance(reviver.tile, downed.tile) <= FIGHT_SETTINGS.revive.range
      ? undefined
      : `Stand next to ${downed.name} to revive them.`)
  );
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
  return recordChanges(state, (draft, note) => {
    const reviver = requireFighter(draft, reviverId);
    const downed = requireFighter(draft, downedId);
    spendAbility(draft, reviver);
    const outcome = judge(result, REVIVE.critThreshold);
    creditMinigame(draft, reviver.id, outcome.tier, result.score);
    if (outcome.tier === "failed") {
      noteFailure(note, reviver, REVIVE.name);
      endTurnIfSpent(draft, reviver, note);
      return;
    }
    statsOf(draft, reviver.id).revives += 1;
    const fraction = FIGHT_SETTINGS.revive.baseHealthFraction * outcome.power;
    downed.downed = false;
    downed.revived = true;
    downed.health = Math.max(
      1,
      Math.min(downed.maxHealth, Math.round(downed.maxHealth * fraction)),
    );
    note(`${reviver.name} brings ${downed.name} back with ${downed.health} health.`, {
      tone: "gain",
      tile: downed.tile,
      popup: "Revived!",
      sound: "revive",
    });
    afterOutcome(draft, reviver, outcome, note);
  });
}

export function endTurn(state: FightState, playerId: string): FightUpdate | FightRefusal {
  const notYourTurn = turnRefusal(state, playerId);
  if (notYourTurn !== undefined) {
    return { refused: notYourTurn };
  }
  return recordChanges(state, (draft, note) => passTurn(draft, playerId, note));
}

export function dropFighter(state: FightState, playerId: string): FightUpdate {
  return recordChanges(state, (draft, note) => {
    const fighter = fighterById(draft, playerId);
    if (fighter === undefined || fighter.downed || draft.outcome !== undefined) {
      return;
    }
    const wasActive = draft.activeId === playerId;
    note(`${fighter.name} left the fight.`, { tone: "loss", tile: fighter.tile });
    fighter.revived = true;
    knockOut(draft, fighter, note);
    if (wasActive && draft.outcome === undefined) {
      passTurn(draft, playerId, note);
    }
  });
}

function newFighter(member: FightMember, index: number): Fighter {
  const maxHealth = FIGHT_SETTINGS.maxHealth[member.classId];
  return {
    ...member,
    tile: FIGHT_SETTINGS.startTiles[index] ?? { x: index, y: 11 },
    health: maxHealth,
    maxHealth,
    downed: false,
    taunting: 0,
    block: 0,
    guardedBy: undefined,
    shield: 0,
    shieldFrom: undefined,
    hitBack: 0,
    mending: undefined,
    boost: 0,
    debuffs: noDebuffs(),
    revived: false,
  };
}

function allEnemies(state: FightState): Enemy[] {
  const dragon = { id: DRAGON_TARGET_ID, name: "The dragon", tile: dragonCenter(state.dragon) };
  const imps = state.imps.map((imp) => ({
    id: imp.id,
    name: `Imp ${imp.id.slice("imp-".length)}`,
    tile: imp.tile,
  }));
  return [dragon, ...imps];
}

function spendAbility(draft: FightState, user: Fighter) {
  draft.actionPoints -= FIGHT_SETTINGS.abilityCost;
  draft.abilityUsed = true;
  user.boost = 0;
}

function noteFailure(note: Note, user: Fighter, actionName: string) {
  note(`${user.name}'s ${actionName} fails.`, {
    tone: "loss",
    tile: user.tile,
    popup: "Failed",
    sound: "fail",
  });
}

function afterOutcome(draft: FightState, user: Fighter, outcome: Outcome, note: Note) {
  if (outcome.tier === "crit" && draft.outcome === undefined) {
    draft.actionPoints += FIGHT_SETTINGS.critRefund;
    note(`Crit! ${user.name} gets ${FIGHT_SETTINGS.critRefund} action point back.`, {
      tone: "gain",
      tile: user.tile,
      popup: `+${FIGHT_SETTINGS.critRefund} point`,
    });
  }
  endTurnIfSpent(draft, user, note);
}

function endTurnIfSpent(draft: FightState, user: Fighter, note: Note) {
  if (draft.outcome !== undefined || draft.activeId !== user.id || draft.actionPoints > 0) {
    return;
  }
  note(`${user.name} is out of action points.`, { tile: user.tile, brief: true });
  passTurn(draft, user.id, note);
}

function turnRefusal(state: FightState, playerId: string): string | undefined {
  if (state.outcome !== undefined) {
    return "The fight is over.";
  }
  return state.activeId === playerId ? undefined : "It isn't your turn.";
}

function spendingRefusal(
  state: FightState,
  user: Fighter,
  ability: Ability | undefined,
): string | undefined {
  if (ability !== undefined && ability.classId !== user.classId) {
    return "That isn't one of your abilities.";
  }
  if (state.abilityUsed) {
    return "You already used an ability this turn.";
  }
  if (state.actionPoints < FIGHT_SETTINGS.abilityCost) {
    return `An ability needs ${FIGHT_SETTINGS.abilityCost} action points.`;
  }
  return undefined;
}

function targetRefusal(
  state: FightState,
  user: Fighter,
  rule: AbilityRule,
  targetId: string | undefined,
): string | undefined {
  switch (rule.target) {
    case "nobody":
      return undefined;
    case "dragon":
      return dragonRangeRefusal(state, user, rule);
    case "enemy":
      return enemyRefusal(state, user, rule, targetId);
    case "ally":
    case "teammate":
      return allyRefusal(state, user, rule, targetId);
  }
}

function dragonRangeRefusal(
  state: FightState,
  user: Fighter,
  rule: AbilityRule,
): string | undefined {
  return distanceToDragon(state.dragon.corner, user.tile) <= rule.range
    ? undefined
    : `The dragon is out of range. It must be within ${tilesText(rule.range)}.`;
}

function enemyRefusal(
  state: FightState,
  user: Fighter,
  rule: AbilityRule,
  targetId: string | undefined,
): string | undefined {
  if (targetId === undefined || targetId === DRAGON_TARGET_ID) {
    return dragonRangeRefusal(state, user, rule);
  }
  const imp = state.imps.find((candidate) => candidate.id === targetId);
  if (imp === undefined) {
    return "That imp is gone.";
  }
  return tileDistance(user.tile, imp.tile) <= rule.range
    ? undefined
    : `That imp is out of range. It must be within ${tilesText(rule.range)}.`;
}

function allyRefusal(
  state: FightState,
  user: Fighter,
  rule: AbilityRule,
  targetId: string | undefined,
): string | undefined {
  const target = fighterById(state, targetId);
  if (target === undefined || target.downed || (rule.target === "teammate" && target === user)) {
    return "Pick a teammate who is still standing.";
  }
  return tileDistance(user.tile, target.tile) <= rule.range
    ? undefined
    : `${target.name} is out of range. They must be within ${tilesText(rule.range)}.`;
}

function passTurn(draft: FightState, playerId: string, note: Note) {
  const next = nextFighterAfter(draft, playerId);
  if (next !== undefined) {
    beginTurn(draft, next, note);
    return;
  }
  runEnemyPhase(draft, note);
  if (draft.outcome !== undefined) {
    return;
  }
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
  draft.actionPoints = FIGHT_SETTINGS.actionPoints;
  draft.abilityUsed = false;
  note(`Round ${draft.round}: ${fighter.name}'s turn.`, { tile: fighter.tile });
  mendAtTurnStart(draft, fighter, note);
}

function requireFighter(state: FightState, playerId: string): Fighter {
  const fighter = fighterById(state, playerId);
  if (fighter === undefined) {
    throw new Error(`no fighter ${playerId}`);
  }
  return fighter;
}

function tilesText(count: number): string {
  return count === 1 ? "1 tile" : `${count} tiles`;
}
