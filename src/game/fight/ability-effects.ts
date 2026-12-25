import { ALL_EFFECTS } from "../effects.ts";
import type { Outcome } from "../outcome.ts";
import { tileDistance } from "./board.ts";
import { damageDragon } from "./dragon-health.ts";
import { damageImp } from "./imps.ts";
import { FIGHT_SETTINGS, type AbilityRule } from "./rules.ts";
import {
  dragonCenter,
  healFighter,
  livingFighters,
  noDebuffs,
  type Fighter,
  type FightState,
  type Note,
} from "./state.ts";
import { creditDamageDealt, statsOf } from "./stats.ts";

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
    case "mend":
      mend(context, ally, Math.round(effect.perTurn * outcome.power), effect.turns);
      return;
    case "heal-and-shield":
      healAndShield(context, ally, Math.round(effect.base * outcome.power));
      return;
    case "taunt":
      taunt(context, Math.round(effect.shield * outcome.power));
      return;
    case "bumper":
      bumper(
        context,
        Math.round(effect.shield * outcome.power),
        Math.round(effect.hitBack * outcome.power),
      );
      return;
    case "guard":
      guard(context, ally, Math.min(FIGHT_SETTINGS.maxBlock, effect.baseBlock * outcome.power));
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
      cure(context, ally);
      return;
    case "cleanse":
      cleanse(context, Math.max(1, Math.round(effect.baseRadius * outcome.power)));
      return;
  }
}

export function mendAtTurnStart(draft: FightState, fighter: Fighter, note: Note) {
  const mending = fighter.mending;
  if (mending === undefined) {
    return;
  }
  mending.turnsLeft -= 1;
  if (mending.turnsLeft === 0) {
    fighter.mending = undefined;
  }
  const healed = healFighter(draft, mending.from, fighter, mending.perTurn);
  statsOf(draft, mending.from).overhealing += mending.perTurn - healed;
  if (healed === 0) {
    return;
  }
  note(`The stitches heal ${fighter.name} for ${healed}.`, {
    tone: "gain",
    tile: fighter.tile,
    popup: `+${healed}`,
    sound: "heal",
  });
}

function damageEnemy(context: EffectContext, amount: number) {
  const { draft, note, label, targetId, user } = context;
  const imp = draft.imps.find((candidate) => candidate.id === targetId);
  if (imp !== undefined) {
    creditDamageDealt(draft, user.id, "imp", Math.min(amount, imp.health));
    if (damageImp(draft, imp, amount, note, `${label} hits an imp for ${amount}.`)) {
      statsOf(draft, user.id).impsKilled += 1;
    }
    return;
  }
  damageDragon(draft, user, amount, note, `${label} for ${amount} damage.`);
}

function mend(
  { note, label, user }: EffectContext,
  target: Fighter | undefined,
  perTurn: number,
  turns: number,
) {
  if (target === undefined) {
    return;
  }
  target.mending = { perTurn, turnsLeft: turns, from: user.id };
  note(
    `${label}. ${target.name} heals ${perTurn} at the start of each of their next ${turns} turns.`,
    { tone: "gain", tile: target.tile, popup: "Stitched", sound: "heal" },
  );
}

function healAndShield(
  { draft, note, label, user }: EffectContext,
  target: Fighter | undefined,
  amount: number,
) {
  if (target === undefined) {
    return;
  }
  const healed = healFighter(draft, user.id, target, amount);
  const extra = amount - healed;
  if (extra === 0) {
    note(`${label} heals ${target.name} for ${healed}.`, {
      tone: "gain",
      tile: target.tile,
      popup: `+${healed}`,
      sound: "heal",
    });
    return;
  }
  raiseShield(target, extra, user.id);
  statsOf(draft, user.id).shielding += extra;
  note(
    `${label} heals ${target.name} for ${healed}, and the rest becomes a ${extra} point shield until the dragon's turn ends.`,
    { tone: "gain", tile: target.tile, popup: `Shield ${extra}`, sound: "shield" },
  );
}

function raiseShield(target: Fighter, amount: number, fromId: string) {
  if (amount > target.shield) {
    target.shield = amount;
    target.shieldFrom = fromId;
  }
}

function taunt({ draft, note, user, outcome, label }: EffectContext, shield: number) {
  const crit = outcome.tier === "crit";
  for (const fighter of draft.fighters) {
    fighter.taunting = 0;
  }
  user.taunting = crit ? 2 : 1;
  raiseShield(user, shield, user.id);
  statsOf(draft, user.id).taunts += 1;
  const rounds = crit ? " for two rounds" : "";
  const shielded = shield > 0 ? `, who has a ${shield} point shield` : "";
  note(`${label}. The dragon will go for ${user.name}${rounds}${shielded}.`, {
    tone: "gain",
    tile: dragonCenter(draft.dragon),
    popup: "Taunted!",
    sound: "jeer",
  });
}

function bumper({ note, user, label }: EffectContext, shield: number, hitBack: number) {
  raiseShield(user, shield, user.id);
  user.hitBack = hitBack;
  note(
    `${label}. ${user.name} has a ${shield} point shield and hits back for ${hitBack} until the dragon's turn ends.`,
    { tone: "gain", tile: user.tile, popup: `Shield ${shield}`, sound: "shield" },
  );
}

function guard({ note, label, user }: EffectContext, target: Fighter | undefined, block: number) {
  if (target === undefined) {
    return;
  }
  target.block = block;
  target.guardedBy = user.id;
  note(`${label}. ${target.name} takes ${percent(block)}% less damage next dragon turn.`, {
    tone: "gain",
    tile: target.tile,
    popup: "Guarded",
    sound: "shield",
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
  statsOf(draft, user.id).inspired += listeners.length;
  if (listeners.length === 0) {
    note(`${label}, but nobody is close enough to hear it.`, { tile: user.tile });
    return;
  }
  const names = listeners.map((listener) => listener.name).join(", ");
  note(`${label}. ${names} will find their next minigame easier.`, {
    tone: "gain",
    tile: user.tile,
    popup: "Inspired",
    sound: "cheer",
  });
}

function weaken({ draft, note, label, user }: EffectContext, weakening: number) {
  draft.dragon.weakening = weakening;
  draft.dragon.weakenedBy = user.id;
  note(`${label}. The dragon's next attacks deal ${percent(weakening)}% less.`, {
    tone: "gain",
    tile: dragonCenter(draft.dragon),
    popup: "Weakened",
    sound: "weaken",
  });
}

function stagger({ draft, note, label, user }: EffectContext) {
  draft.dragon.staggered = true;
  draft.dragon.staggeredBy = user.id;
  note(`${label}. The dragon reels and will choke on its next flame.`, {
    tone: "gain",
    tile: dragonCenter(draft.dragon),
    popup: "Staggered",
    sound: "hit",
  });
}

function cure({ draft, note, label, user }: EffectContext, target: Fighter | undefined) {
  if (target === undefined) {
    return;
  }
  const removed = ALL_EFFECTS.filter((effect) => target.debuffs[effect] > 0).length;
  target.debuffs = noDebuffs();
  statsOf(draft, user.id).cures += removed;
  note(`${label} pulls every debuff out of ${target.name}.`, {
    tone: "gain",
    tile: target.tile,
    popup: "Cured",
    sound: "cheer",
  });
}

function cleanse({ draft, note, label, user }: EffectContext, radius: number) {
  const reached = livingFighters(draft).filter(
    (fighter) => tileDistance(fighter.tile, user.tile) <= radius,
  );
  const cleansed = reached.filter((fighter) => removeLongestDebuff(fighter));
  statsOf(draft, user.id).cleanses += cleansed.length;
  const names = cleansed.map((fighter) => fighter.name).join(", ");
  note(
    cleansed.length === 0
      ? `${label} rings out ${radius} tiles, but nobody nearby has a debuff.`
      : `${label} rings out ${radius} tiles and cleanses ${names}.`,
    { tone: "gain", tile: user.tile, popup: "Cleansed", sound: "cheer" },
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
