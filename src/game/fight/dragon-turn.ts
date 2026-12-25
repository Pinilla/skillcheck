import { ATTACKS, damageFrom, isPerfect, startDefense } from "../defenses/attacks.ts";
import type { AttackKind, MovesByDefender, Verdict } from "../defenses/defense.ts";
import { ALL_EFFECTS, type Effect } from "../effects.ts";
import { damageDragon, hitBackAtDragon } from "./dragon-health.ts";
import { FIGHT_SETTINGS } from "./rules.ts";
import {
  DRAGON_ID,
  dropProtection,
  hurtFighter,
  livingFighters,
  type Fighter,
  type FightState,
  type Note,
  type PendingDefense,
} from "./state.ts";
import { statsOf } from "./stats.ts";

const HIT_TEXT: Record<AttackKind, (name: string, amount: number) => string> = {
  bite: (name, amount) => `The dragon bites ${name} for ${amount}.`,
  tail: (name, amount) => `The tail knocks ${name} over for ${amount}.`,
  rocks: (name, amount) => `Rocks land on ${name} for ${amount}.`,
  imps: (name, amount) => `Imps scratch ${name} for ${amount} and leave them confused.`,
  flame: (name, amount) => `The fire burns ${name} for ${amount}, and the smoke blinds them.`,
};

const HIT_DEBUFFS: Partial<Record<AttackKind, Effect>> = {
  imps: "confused",
  flame: "blind",
};

const ALREADY_DEFENDED = 10_000;
const OVERDUE = 5000;
const SEED_STEP = 7919;

export function beginDragonTurn(draft: FightState, note: Note) {
  const dragon = draft.dragon;
  const turns = FIGHT_SETTINGS.dragon.turns;
  draft.activeId = undefined;
  dragon.attacksLeft = [...(turns[dragon.turnsTaken % turns.length] ?? [])];
  dragon.turnsTaken += 1;
  note("The dragon's turn.", {
    at: DRAGON_ID,
    sound: "stomp",
    motions: [{ who: DRAGON_ID, how: "rear" }],
  });
  wearDebuffs(draft);
  loseAttackIfStaggered(draft, note);
  beginNextAttack(draft, note);
}

export function beginNextAttack(draft: FightState, note: Note): boolean {
  const attack = draft.dragon.attacksLeft.shift();
  if (attack === undefined || draft.outcome !== undefined) {
    return false;
  }
  const defenders = pickDefenders(draft, ATTACKS[attack].people);
  draft.defensesStarted += 1;
  draft.defense = {
    id: draft.defensesStarted,
    attack,
    seed: (draft.seed + draft.defensesStarted * SEED_STEP) >>> 0,
    defenderIds: defenders.map(({ id }) => id),
    eases: Object.fromEntries(defenders.map((fighter) => [fighter.id, spendBoost(fighter)])),
    fierce: draft.dragon.enraged,
  };
  note(`${ATTACKS[attack].name}! ${listNames(defenders)} must defend.`, { at: DRAGON_ID });
  return true;
}

export function finishAttack(
  draft: FightState,
  defense: PendingDefense,
  moves: MovesByDefender,
  note: Note,
) {
  draft.defense = undefined;
  const defenders = presentDefenders(draft, defense);
  const verdicts = startDefense(defense).judge(moves, Infinity);
  for (const fighter of defenders) {
    const own = verdicts.filter(({ defenderId }) => defenderId === fighter.id);
    creditSwats(draft, fighter, defense.attack, own);
    takeHits(draft, fighter, defense.attack, own, note);
    if (draft.outcome !== undefined) {
      return;
    }
  }
  const standing = defenders.filter((fighter) => !fighter.downed);
  if (standing.length > 0 && isPerfect(verdicts)) {
    counterattack(draft, standing, note);
  }
}

export function endDragonTurn(draft: FightState) {
  draft.dragon.weakening = 0;
  draft.dragon.weakenedBy = undefined;
  for (const fighter of draft.fighters) {
    dropProtection(fighter);
    fighter.threat = 0;
    fighter.satOutLastTurn = !fighter.defendedThisTurn;
    fighter.defendedThisTurn = false;
  }
}

function wearDebuffs(draft: FightState) {
  for (const fighter of draft.fighters) {
    for (const effect of ALL_EFFECTS) {
      fighter.debuffs[effect] = Math.max(0, fighter.debuffs[effect] - 1);
    }
  }
}

function loseAttackIfStaggered(draft: FightState, note: Note) {
  const dragon = draft.dragon;
  if (!dragon.staggered) {
    return;
  }
  const lost = dragon.attacksLeft.pop();
  if (dragon.staggeredBy !== undefined) {
    statsOf(draft, dragon.staggeredBy).chokes += 1;
  }
  dragon.staggered = false;
  dragon.staggeredBy = undefined;
  if (lost !== undefined) {
    note(`The dragon is still reeling, so it skips an attack: ${ATTACKS[lost].name}.`, {
      tone: "gain",
      at: DRAGON_ID,
      popup: "Staggered",
      sound: "choke",
      motions: [{ who: DRAGON_ID, how: "flinch" }],
    });
  }
}

function pickDefenders(draft: FightState, people: number): Fighter[] {
  const living = livingFighters(draft);
  const present = living.filter((fighter) => !fighter.away);
  const chosen = (present.length > 0 ? present : living)
    .toSorted((one, other) => pickingOrder(one) - pickingOrder(other))
    .slice(0, people);
  for (const fighter of chosen) {
    fighter.defendedThisTurn = true;
  }
  return chosen;
}

function pickingOrder(fighter: Fighter): number {
  const alreadyDefended = fighter.defendedThisTurn ? ALREADY_DEFENDED : 0;
  const overdue = fighter.satOutLastTurn ? OVERDUE : 0;
  return alreadyDefended - overdue - fighter.threat;
}

function spendBoost(fighter: Fighter): number {
  const ease = 1 + FIGHT_SETTINGS.defense.easePerBoost * fighter.boost;
  fighter.boost = 0;
  return ease;
}

function presentDefenders(draft: FightState, defense: PendingDefense): Fighter[] {
  return livingFighters(draft).filter(
    (fighter) => !fighter.away && defense.defenderIds.includes(fighter.id),
  );
}

function creditSwats(
  draft: FightState,
  fighter: Fighter,
  attack: AttackKind,
  own: readonly Verdict[],
) {
  if (attack === "imps") {
    statsOf(draft, fighter.id).impsKilled += own.filter(({ tone }) => tone === "good").length;
  }
}

function takeHits(
  draft: FightState,
  fighter: Fighter,
  attack: AttackKind,
  own: readonly Verdict[],
  note: Note,
) {
  const harm = { base: damageFrom(attack, own), source: attack };
  if (isPerfect(own)) {
    statsOf(draft, fighter.id).perfectDefenses += 1;
    hurtFighter(draft, fighter, harm, note, (amount) => heldOffText(attack, fighter.name, amount));
  } else {
    addHitDebuff(fighter, attack);
    hurtFighter(draft, fighter, harm, note, (amount) => HIT_TEXT[attack](fighter.name, amount));
  }
  hitBackAtDragon(draft, fighter, note);
}

function heldOffText(attack: AttackKind, name: string, amount: number): string {
  return `${name} holds off the ${ATTACKS[attack].name.toLowerCase()} and takes only ${amount}.`;
}

function addHitDebuff(fighter: Fighter, attack: AttackKind) {
  const debuff = HIT_DEBUFFS[attack];
  if (debuff !== undefined) {
    fighter.debuffs[debuff] = FIGHT_SETTINGS.defense.debuffTurns;
  }
}

function counterattack(draft: FightState, defenders: readonly Fighter[], note: Note) {
  const amount = FIGHT_SETTINGS.defense.counterattack;
  const verb = defenders.length === 1 ? "strikes" : "strike";
  const text = `Perfect defense! ${listNames(defenders)} ${verb} back for ${amount} damage.`;
  damageDragon(draft, defenders, amount, note, text);
}

function listNames(fighters: readonly Fighter[]): string {
  const names = fighters.map(({ name }) => name);
  const last = names.pop() ?? "Nobody";
  return names.length === 0 ? last : `${names.join(", ")} and ${last}`;
}
