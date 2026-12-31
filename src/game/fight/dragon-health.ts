import { FIGHT_SETTINGS } from "./rules.ts";
import { DRAGON_ID, type Fighter, type FightState, type Motion, type Note } from "./state.ts";
import { creditDamageDealt } from "./stats.ts";

export function damageDragon(
  draft: FightState,
  attackers: readonly Fighter[],
  amount: number,
  note: Note,
  text: string,
) {
  const dragon = draft.dragon;
  const dealt = Math.min(amount, dragon.health);
  for (const attacker of attackers) {
    creditDamageDealt(draft, attacker.id, Math.round(dealt / attackers.length));
    attacker.threat += dealt / attackers.length;
  }
  dragon.health -= dealt;
  note(text, {
    tone: "gain",
    at: DRAGON_ID,
    popup: `-${amount}`,
    sound: "hit",
    motions: [...attackers.map(lunge), { who: DRAGON_ID, how: "flinch" }],
  });
  if (dragon.health === 0) {
    draft.outcome = "won";
    draft.activeId = undefined;
    draft.defense = undefined;
    note("The dragon falls. Victory!", { tone: "gain", at: DRAGON_ID, sound: "victory" });
    return;
  }
  enrageAtHalfHealth(draft, note);
}

export function hitBackAtDragon(draft: FightState, fighter: Fighter, note: Note) {
  if (fighter.hitBack === 0 || fighter.downed || draft.outcome !== undefined) {
    return;
  }
  const text = `${fighter.name}'s bumper hits back for ${fighter.hitBack} damage.`;
  damageDragon(draft, [fighter], fighter.hitBack, note, text);
}

function lunge(fighter: Fighter): Motion {
  return { who: fighter.id, how: "lunge" };
}

function enrageAtHalfHealth(draft: FightState, note: Note) {
  const dragon = draft.dragon;
  if (
    dragon.enraged ||
    dragon.health > dragon.maxHealth * FIGHT_SETTINGS.dragon.phaseTwoAtFraction
  ) {
    return;
  }
  dragon.enraged = true;
  draft.enragedAtRound = draft.round;
  note("The dragon turns red and roars. Its attacks get faster and longer. Phase two!", {
    tone: "loss",
    at: DRAGON_ID,
    popup: "ENRAGED",
    sound: "roar",
    motions: [{ who: DRAGON_ID, how: "rear" }],
  });
}
