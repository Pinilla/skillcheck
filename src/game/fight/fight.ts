import { abilityById, type Ability, type ClassId } from "../abilities.ts";
import type { Point } from "../geometry.ts";
import type { MinigameResult } from "../minigames/minigame.ts";
import { judge, type Outcome } from "../outcome.ts";
import {
  distanceToDragon,
  isUnderDragon,
  sameTile,
  tileDistance,
  tileKey,
  walkingCosts,
} from "./board.ts";
import { runEnemyPhase } from "./dragon-turn.ts";
import { ABILITY_RULES, FIGHT_SETTINGS, type AbilityRule } from "./rules.ts";
import {
  dragonCenter,
  fighterById,
  knockOut,
  livingFighters,
  recordChanges,
  type Fighter,
  type FightRefusal,
  type FightState,
  type FightUpdate,
  type Note,
} from "./state.ts";

export type FightMember = {
  id: string;
  name: string;
  classId: ClassId;
};

export function startFight(members: readonly FightMember[]): FightState {
  const fighters = members.map((member, index) => newFighter(member, index));
  const dragon = FIGHT_SETTINGS.dragon;
  return {
    round: 1,
    activeId: fighters[0]?.id,
    actionPoints: FIGHT_SETTINGS.actionPoints,
    abilityUsed: false,
    fighters,
    dragon: {
      corner: dragon.corner,
      facing: dragon.facing,
      health: dragon.health,
      maxHealth: dragon.health,
      weakening: 0,
    },
    outcome: undefined,
  };
}

export function walkableTiles(state: FightState, playerId: string): Map<string, number> {
  const walker = fighterById(state, playerId);
  if (walker === undefined || state.activeId !== playerId) {
    return new Map();
  }
  return walkingCosts(walker.tile, state.actionPoints, (tile) => isBlocked(state, tile));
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
    note(`${walker.name} moves.`, { tile: to, brief: true });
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
    notYetRefusal(rule) ??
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
  const general =
    turnRefusal(state, playerId) ?? spendingRefusal(state, user, ability) ?? notYetRefusal(rule);
  if (general !== undefined || !needsTarget(abilityId)) {
    return general ?? targetRefusal(state, user, rule, undefined);
  }
  return targetsInRange(state, playerId, abilityId).length > 0
    ? undefined
    : `Nobody to target within ${rule.range} tiles.`;
}

export function needsTarget(abilityId: string): boolean {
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

export function boostOf(state: FightState, playerId: string): number {
  return fighterById(state, playerId)?.boost ?? 0;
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
    draft.actionPoints -= FIGHT_SETTINGS.abilityCost;
    draft.abilityUsed = true;
    user.boost = 0;
    const outcome = judge(result, ability.critThreshold);
    const label = `${user.name}'s ${ability.name}${outcome.tier === "crit" ? " crits" : ""}`;
    if (outcome.tier === "failed") {
      note(`${user.name}'s ${ability.name} fails.`, {
        tone: "loss",
        tile: user.tile,
        popup: "Failed",
      });
      return;
    }
    applyEffect({ draft, note, user, rule, outcome, label, target: fighterById(draft, targetId) });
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
    boost: 0,
  };
}

function isBlocked(state: FightState, tile: Point): boolean {
  return (
    isUnderDragon(state.dragon.corner, tile) ||
    state.fighters.some((fighter) => sameTile(fighter.tile, tile))
  );
}

function turnRefusal(state: FightState, playerId: string): string | undefined {
  if (state.outcome !== undefined) {
    return "The fight is over.";
  }
  return state.activeId === playerId ? undefined : "It isn't your turn.";
}

function spendingRefusal(state: FightState, user: Fighter, ability: Ability): string | undefined {
  if (ability.classId !== user.classId) {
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

function notYetRefusal(rule: AbilityRule): string | undefined {
  return rule.effect.kind === "not-yet" ? rule.effect.reason : undefined;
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
      return distanceToDragon(state.dragon.corner, user.tile) <= rule.range
        ? undefined
        : `The dragon is out of range. It must be within ${rule.range} tiles.`;
    case "ally":
    case "teammate":
      return allyRefusal(state, user, rule, targetId);
  }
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
    : `${target.name} is out of range. They must be within ${rule.range} tiles.`;
}

type EffectContext = {
  draft: FightState;
  note: Note;
  user: Fighter;
  rule: AbilityRule;
  outcome: Outcome;
  label: string;
  target: Fighter | undefined;
};

function applyEffect(context: EffectContext) {
  const { draft, note, user, outcome, label, target } = context;
  const effect = context.rule.effect;
  switch (effect.kind) {
    case "damage":
      damageDragon(draft, note, label, Math.round(effect.base * outcome.power));
      return;
    case "heal":
      heal(note, label, target, Math.round(effect.base * outcome.power));
      return;
    case "taunt":
      user.taunting = outcome.tier === "crit" ? 2 : 1;
      note(
        `${label}. The dragon will go for ${user.name}${outcome.tier === "crit" ? " for two rounds" : ""}.`,
        {
          tone: "gain",
          tile: dragonCenter(draft.dragon),
          popup: "Taunted!",
        },
      );
      return;
    case "guard":
      guard(
        note,
        label,
        target,
        Math.min(FIGHT_SETTINGS.maxBlock, effect.baseBlock * outcome.power),
      );
      return;
    case "inspire":
      inspire(draft, note, label, user, effect.radius, outcome.power);
      return;
    case "weaken":
      draft.dragon.weakening = Math.min(
        FIGHT_SETTINGS.maxWeakening,
        effect.baseWeakening * outcome.power,
      );
      note(`${label}. The dragon's next attacks deal ${percent(draft.dragon.weakening)}% less.`, {
        tone: "gain",
        tile: dragonCenter(draft.dragon),
        popup: "Weakened",
      });
      return;
    case "not-yet":
      return;
  }
}

function damageDragon(draft: FightState, note: Note, label: string, amount: number) {
  draft.dragon.health = Math.max(0, draft.dragon.health - amount);
  note(`${label} for ${amount} damage.`, {
    tone: "gain",
    tile: dragonCenter(draft.dragon),
    popup: `-${amount}`,
  });
  if (draft.dragon.health === 0) {
    draft.outcome = "won";
    draft.activeId = undefined;
    note("The dragon falls. Victory!", { tone: "gain", tile: dragonCenter(draft.dragon) });
  }
}

function heal(note: Note, label: string, target: Fighter | undefined, amount: number) {
  if (target === undefined) {
    return;
  }
  const healed = Math.min(target.maxHealth - target.health, amount);
  target.health += healed;
  note(`${label} heals ${target.name} for ${healed}.`, {
    tone: "gain",
    tile: target.tile,
    popup: `+${healed}`,
  });
}

function guard(note: Note, label: string, target: Fighter | undefined, block: number) {
  if (target === undefined) {
    return;
  }
  target.block = block;
  note(`${label}. ${target.name} takes ${percent(block)}% less damage next dragon turn.`, {
    tone: "gain",
    tile: target.tile,
    popup: "Guarded",
  });
}

function inspire(
  draft: FightState,
  note: Note,
  label: string,
  user: Fighter,
  radius: number,
  power: number,
) {
  const listeners = livingFighters(draft).filter(
    (fighter) => fighter !== user && tileDistance(fighter.tile, user.tile) <= radius,
  );
  for (const listener of listeners) {
    listener.boost = power;
  }
  if (listeners.length === 0) {
    note(`${label}, but nobody is close enough to hear it.`, { tile: user.tile });
    return;
  }
  const names = listeners.map((listener) => listener.name).join(", ");
  note(`${label}. ${names} will find their next minigame easier.`, {
    tone: "gain",
    tile: user.tile,
    popup: "Inspired",
  });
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
}

function requireFighter(state: FightState, playerId: string): Fighter {
  const fighter = fighterById(state, playerId);
  if (fighter === undefined) {
    throw new Error(`no fighter ${playerId}`);
  }
  return fighter;
}

function percent(fraction: number): number {
  return Math.round(fraction * 100);
}
