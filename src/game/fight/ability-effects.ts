import { ALL_EFFECTS } from "../effects.ts";
import type { Outcome } from "../outcome.ts";
import { tileDistance } from "./board.ts";
import { damageImp } from "./imps.ts";
import { FIGHT_SETTINGS, type AbilityRule } from "./rules.ts";
import {
  dragonCenter,
  livingFighters,
  noDebuffs,
  type Fighter,
  type FightState,
  type Note,
} from "./state.ts";

export const DRAGON_TARGET_ID = "dragon";

export type EffectContext = {
  draft: FightState;
  note: Note;
  user: Fighter;
  rule: AbilityRule;
  outcome: Outcome;
  label: string;
  targetId: string | undefined;
};

export function applyEffect(context: EffectContext) {
  const { draft, note, user, outcome, label } = context;
  const effect = context.rule.effect;
  const ally = livingFighters(draft).find((fighter) => fighter.id === context.targetId);
  switch (effect.kind) {
    case "damage":
      damageEnemy(context, Math.round(effect.base * outcome.power));
      return;
    case "heal":
      heal(note, label, ally, Math.round(effect.base * outcome.power));
      return;
    case "taunt":
      taunt(context);
      return;
    case "guard":
      guard(note, label, ally, Math.min(FIGHT_SETTINGS.maxBlock, effect.baseBlock * outcome.power));
      return;
    case "inspire":
      inspire(draft, note, label, user, effect.radius, outcome.power);
      return;
    case "weaken":
      weaken(context, Math.min(FIGHT_SETTINGS.maxWeakening, effect.baseWeakening * outcome.power));
      return;
    case "stagger":
      stagger(context);
      return;
    case "cure":
      cure(note, label, ally);
      return;
    case "cleanse":
      cleanse(context, Math.max(1, Math.round(effect.baseRadius * outcome.power)));
      return;
  }
}

function damageEnemy(context: EffectContext, amount: number) {
  const { draft, note, label, targetId } = context;
  const imp = draft.imps.find((candidate) => candidate.id === targetId);
  if (imp !== undefined) {
    damageImp(draft, imp, amount, note, `${label} hits an imp for ${amount}.`);
    return;
  }
  damageDragon(draft, note, label, amount);
}

function damageDragon(draft: FightState, note: Note, label: string, amount: number) {
  const dragon = draft.dragon;
  dragon.health = Math.max(0, dragon.health - amount);
  note(`${label} for ${amount} damage.`, {
    tone: "gain",
    tile: dragonCenter(dragon),
    popup: `-${amount}`,
  });
  if (dragon.health === 0) {
    draft.outcome = "won";
    draft.activeId = undefined;
    note("The dragon falls. Victory!", { tone: "gain", tile: dragonCenter(dragon) });
    return;
  }
  if (
    !dragon.enraged &&
    dragon.health <= dragon.maxHealth * FIGHT_SETTINGS.dragon.phaseTwoAtFraction
  ) {
    dragon.enraged = true;
    note("The dragon roars and the ceiling starts to crack. Phase two!", {
      tone: "loss",
      tile: dragonCenter(dragon),
      popup: "ENRAGED",
    });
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

function taunt({ draft, note, user, outcome, label }: EffectContext) {
  const crit = outcome.tier === "crit";
  user.taunting = crit ? 2 : 1;
  note(`${label}. The dragon will go for ${user.name}${crit ? " for two rounds" : ""}.`, {
    tone: "gain",
    tile: dragonCenter(draft.dragon),
    popup: "Taunted!",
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

function weaken({ draft, note, label }: EffectContext, weakening: number) {
  draft.dragon.weakening = weakening;
  note(`${label}. The dragon's next attacks deal ${percent(weakening)}% less.`, {
    tone: "gain",
    tile: dragonCenter(draft.dragon),
    popup: "Weakened",
  });
}

function stagger({ draft, note, label }: EffectContext) {
  draft.dragon.staggered = true;
  note(`${label}. The dragon reels and will choke on its next flame.`, {
    tone: "gain",
    tile: dragonCenter(draft.dragon),
    popup: "Staggered",
  });
}

function cure(note: Note, label: string, target: Fighter | undefined) {
  if (target === undefined) {
    return;
  }
  target.debuffs = noDebuffs();
  note(`${label} pulls every debuff out of ${target.name}.`, {
    tone: "gain",
    tile: target.tile,
    popup: "Cured",
  });
}

function cleanse({ draft, note, label, user }: EffectContext, radius: number) {
  const reached = livingFighters(draft).filter(
    (fighter) => tileDistance(fighter.tile, user.tile) <= radius,
  );
  const cleansed = reached.filter((fighter) => removeLongestDebuff(fighter));
  const names = cleansed.map((fighter) => fighter.name).join(", ");
  note(
    cleansed.length === 0
      ? `${label} rings out ${radius} tiles, but nobody nearby has a debuff.`
      : `${label} rings out ${radius} tiles and cleanses ${names}.`,
    { tone: "gain", tile: user.tile, popup: "Cleansed" },
  );
}

function removeLongestDebuff(fighter: Fighter): boolean {
  const longest = ALL_EFFECTS.reduce((best, effect) =>
    fighter.debuffs[effect] > fighter.debuffs[best] ? effect : best,
  );
  if (fighter.debuffs[longest] === 0) {
    return false;
  }
  fighter.debuffs[longest] = 0;
  return true;
}

function percent(fraction: number): number {
  return Math.round(fraction * 100);
}
