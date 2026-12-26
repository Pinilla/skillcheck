import { ALL_EFFECTS } from "../effects.ts";
import type { Outcome } from "../outcome.ts";
import { damageDragon } from "./dragon-health.ts";
import { FIGHT_SETTINGS, type AbilityRule } from "./rules.ts";
import {
  DRAGON_ID,
  activeDebuffs,
  healFighter,
  livingFighters,
  noDebuffs,
  type EventDetails,
  type Fighter,
  type FightSound,
  type FightState,
  type Motion,
  type Note,
} from "./state.ts";
import { statsOf } from "./stats.ts";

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
  const scaled = (base: number) => Math.round(base * outcome.power);
  const scaledBlock = (base: number) => Math.min(FIGHT_SETTINGS.maxBlock, base * outcome.power);
  switch (effect.kind) {
    case "damage":
      damageDragon(
        draft,
        [user],
        scaled(effect.base),
        note,
        `${label} for ${scaled(effect.base)} damage.`,
      );
      return;
    case "mend":
      mend(context, ally, scaled(effect.perTurn), effect.turns);
      return;
    case "heal-and-shield":
      healAndShield(context, ally, scaled(effect.base));
      return;
    case "bumper":
      bumper(context, scaled(effect.shield), scaled(effect.hitBack));
      return;
    case "guard":
      guard(context, ally, scaledBlock(effect.baseBlock));
      return;
    case "guard-others":
      guardOthers(context, scaledBlock(effect.baseBlock));
      return;
    case "shield-others":
      shieldOthers(context, scaled(effect.shield));
      return;
    case "inspire":
      inspire(context);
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
      cleanse(context);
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
  note(`The stitches heal ${fighter.name} for ${healed}.`, helped(fighter, `+${healed}`, "heal"));
}

function helped(target: Fighter, popup: string, sound: FightSound): EventDetails {
  return { tone: "gain", at: target.id, popup, sound, motions: hops([target]) };
}

function helpedBy(user: Fighter, target: Fighter, popup: string, sound: FightSound): EventDetails {
  const cheering = target === user ? [] : hops([target]);
  return { ...helped(target, popup, sound), motions: [help(user), ...cheering] };
}

function help({ id }: Fighter): Motion {
  return { who: id, how: "help" };
}

function hops(fighters: readonly Fighter[]): Motion[] {
  return fighters.map(({ id }) => ({ who: id, how: "hop" }));
}

function othersStanding(draft: FightState, user: Fighter): Fighter[] {
  return livingFighters(draft).filter((fighter) => fighter !== user);
}

function namesOf(fighters: readonly Fighter[]): string {
  return fighters.map(({ name }) => name).join(", ");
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
    helpedBy(user, target, "Stitched", "heal"),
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
    note(
      `${label} heals ${target.name} for ${healed}.`,
      helpedBy(user, target, `+${healed}`, "heal"),
    );
    return;
  }
  raiseShield(target, extra, user.id);
  statsOf(draft, user.id).shielding += extra;
  note(
    `${label} heals ${target.name} for ${healed}, and the rest becomes a ${extra} point shield until the dragon's turn ends.`,
    helpedBy(user, target, `Shield ${extra}`, "shield"),
  );
}

function raiseShield(target: Fighter, amount: number, fromId: string) {
  if (amount > target.shield) {
    target.shield = amount;
    target.shieldFrom = fromId;
  }
}

function guardOthers({ draft, note, user, label }: EffectContext, block: number) {
  const others = othersStanding(draft, user);
  for (const fighter of others) {
    fighter.block = block;
    fighter.guardedBy = user.id;
  }
  note(`${label}. Next dragon turn, ${percent(block)}% less damage to ${namesOf(others)}.`, {
    tone: "gain",
    at: DRAGON_ID,
    popup: "Insulted!",
    sound: "jeer",
    motions: [help(user), ...hops(others), { who: DRAGON_ID, how: "rear" }],
  });
}

function shieldOthers({ draft, note, user, label }: EffectContext, shield: number) {
  const others = othersStanding(draft, user);
  for (const fighter of others) {
    raiseShield(fighter, shield, user.id);
  }
  statsOf(draft, user.id).shielding += shield * others.length;
  note(`${label}. Until the dragon's turn ends, a ${shield} point shield for ${namesOf(others)}.`, {
    ...helped(user, "Shields up!", "shield"),
    motions: [help(user), ...hops(others)],
  });
}

function bumper({ note, user, label }: EffectContext, shield: number, hitBack: number) {
  raiseShield(user, shield, user.id);
  user.hitBack = hitBack;
  note(
    `${label}. ${user.name} has a ${shield} point shield, and each attack that hits them costs the dragon ${hitBack}.`,
    helped(user, `Shield ${shield}`, "shield"),
  );
}

function guard({ note, label, user }: EffectContext, target: Fighter | undefined, block: number) {
  if (target === undefined) {
    return;
  }
  target.block = block;
  target.guardedBy = user.id;
  note(
    `${label}. ${target.name} takes ${percent(block)}% less damage next dragon turn.`,
    helpedBy(user, target, "Guarded", "shield"),
  );
}

function inspire({ draft, note, label, user, outcome }: EffectContext) {
  const listeners = othersStanding(draft, user);
  for (const listener of listeners) {
    listener.boost = outcome.power;
  }
  statsOf(draft, user.id).inspired += listeners.length;
  if (listeners.length === 0) {
    note(`${label}, but nobody is left to hear it.`, { at: user.id });
    return;
  }
  note(`${label}. ${namesOf(listeners)} will find their next minigame easier.`, {
    ...helped(user, "Inspired", "cheer"),
    motions: [help(user), ...hops(listeners)],
  });
}

function weaken({ draft, note, label, user }: EffectContext, weakening: number) {
  draft.dragon.weakening = weakening;
  draft.dragon.weakenedBy = user.id;
  note(`${label}. The dragon's next attacks deal ${percent(weakening)}% less.`, {
    tone: "gain",
    at: DRAGON_ID,
    popup: "Weakened",
    sound: "weaken",
    motions: [help(user)],
  });
}

function stagger({ draft, note, label, user }: EffectContext) {
  draft.dragon.staggered = true;
  draft.dragon.staggeredBy = user.id;
  note(`${label}. The dragon reels and will skip its second attack.`, {
    tone: "gain",
    at: DRAGON_ID,
    popup: "Staggered",
    sound: "hit",
    motions: [
      { who: user.id, how: "lunge" },
      { who: DRAGON_ID, how: "flinch" },
    ],
  });
}

function cure({ draft, note, label, user }: EffectContext, target: Fighter | undefined) {
  if (target === undefined) {
    return;
  }
  statsOf(draft, user.id).cures += activeDebuffs(target).length;
  target.debuffs = noDebuffs();
  note(
    `${label} pulls every debuff out of ${target.name}.`,
    helpedBy(user, target, "Cured", "cheer"),
  );
}

function cleanse({ draft, note, label, user, outcome }: EffectContext) {
  const afflicted = livingFighters(draft).filter((fighter) => activeDebuffs(fighter).length > 0);
  for (const fighter of afflicted) {
    if (outcome.tier === "crit") {
      fighter.debuffs = noDebuffs();
    } else {
      removeLongestDebuff(fighter);
    }
  }
  statsOf(draft, user.id).cleanses += afflicted.length;
  note(
    afflicted.length === 0
      ? `${label} rings out, but nobody has a debuff.`
      : `${label} rings out and cleanses ${namesOf(afflicted)}.`,
    { ...helped(user, "Cleansed", "cheer"), motions: [help(user), ...hops(afflicted)] },
  );
}

function removeLongestDebuff(fighter: Fighter) {
  const longest = ALL_EFFECTS.reduce((best, effect) =>
    fighter.debuffs[effect] > fighter.debuffs[best] ? effect : best,
  );
  fighter.debuffs[longest] = 0;
}

function percent(fraction: number): number {
  return Math.round(fraction * 100);
}
