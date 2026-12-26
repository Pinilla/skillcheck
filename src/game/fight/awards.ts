import { countText } from "../wording.ts";
import type { FightState } from "./state.ts";
import { averageScore, totalDamageTaken, type FighterStats } from "./stats.ts";

export type Award = {
  fighterId: string;
  title: string;
  detail: string;
};

type AwardRule = {
  title: string;
  measure(stats: FighterStats): number;
  detail(value: number): string;
};

const AWARD_RULES: readonly AwardRule[] = [
  {
    title: "Most damage",
    measure: (stats) => stats.damageDealt,
    detail: (value) => `${value} damage dealt`,
  },
  {
    title: "Top healer",
    measure: (stats) => stats.healing + stats.shielding,
    detail: (value) => `${value} healed or shielded`,
  },
  {
    title: "Bodyguard",
    measure: (stats) => stats.damagePrevented,
    detail: (value) => `${value} damage prevented`,
  },
  {
    title: "Crit streak",
    measure: (stats) => stats.bestCritStreak,
    detail: (value) => `${countText(value, "crit")} in a row`,
  },
  {
    title: "Imp exterminator",
    measure: (stats) => stats.impsKilled,
    detail: (value) => `${countText(value, "imp")} swatted`,
  },
  {
    title: "Untouchable",
    measure: (stats) => stats.perfectDefenses,
    detail: (value) => countText(value, "perfect defense"),
  },
  {
    title: "Trick shot",
    measure: (stats) => stats.chokes,
    detail: (value) => `cost the dragon ${countText(value, "attack")}`,
  },
  {
    title: "Medic",
    measure: (stats) => stats.revives,
    detail: (value) => countText(value, "revive"),
  },
  {
    title: "Crowd pleaser",
    measure: (stats) => stats.inspired,
    detail: (value) => `inspired allies ${countText(value, "time")}`,
  },
  {
    title: "Steady hands",
    measure: (stats) => Math.round(averageScore(stats) * 100),
    detail: (value) => `${value}% average score`,
  },
  {
    title: "Damage sponge",
    measure: totalDamageTaken,
    detail: (value) => `${value} damage taken`,
  },
];

export function fightAwards(fight: FightState): Award[] {
  return fight.fighters.map((fighter) => awardFor(fight, fighter.id));
}

function awardFor(fight: FightState, fighterId: string): Award {
  const stats = fight.stats[fighterId];
  const won =
    stats === undefined
      ? undefined
      : AWARD_RULES.find((rule) => isTopAt(fight, rule, rule.measure(stats)));
  if (won === undefined || stats === undefined) {
    return { fighterId, title: "Gave it a go", detail: "there's always a rematch" };
  }
  return { fighterId, title: won.title, detail: won.detail(won.measure(stats)) };
}

function isTopAt(fight: FightState, rule: AwardRule, own: number): boolean {
  if (own <= 0) {
    return false;
  }
  return fight.fighters.every((other) => {
    const stats = fight.stats[other.id];
    return stats === undefined || rule.measure(stats) <= own;
  });
}
