import { FIGHT_SETTINGS } from "./rules.ts";
import { dragonCenter, type Fighter, type FightState, type Note } from "./state.ts";
import { creditDamageDealt } from "./stats.ts";

export function damageDragon(
  draft: FightState,
  attacker: Fighter,
  amount: number,
  note: Note,
  text: string,
) {
  const dragon = draft.dragon;
  creditDamageDealt(draft, attacker.id, "dragon", Math.min(amount, dragon.health));
  dragon.health = Math.max(0, dragon.health - amount);
  note(text, { tone: "gain", tile: dragonCenter(dragon), popup: `-${amount}`, sound: "hit" });
  if (dragon.health === 0) {
    draft.outcome = "won";
    draft.activeId = undefined;
    note("The dragon falls. Victory!", {
      tone: "gain",
      tile: dragonCenter(dragon),
      sound: "victory",
    });
    return;
  }
  enrageAtHalfHealth(draft, note);
}

export function hitBackAtDragon(draft: FightState, fighter: Fighter, note: Note) {
  if (fighter.hitBack === 0 || draft.outcome !== undefined) {
    return;
  }
  const text = `${fighter.name}'s bumper hits back for ${fighter.hitBack} damage.`;
  damageDragon(draft, fighter, fighter.hitBack, note, text);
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
  note("The dragon roars and the ceiling starts to crack. Phase two!", {
    tone: "loss",
    tile: dragonCenter(dragon),
    popup: "ENRAGED",
    sound: "roar",
  });
}
