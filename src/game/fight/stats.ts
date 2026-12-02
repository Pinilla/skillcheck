import type { Tier } from "../outcome.ts";
import type { FightState } from "./state.ts";

export type DamageSource = "bite" | "tail" | "flame" | "debris" | "imps";

export const DAMAGE_SOURCES: readonly DamageSource[] = ["bite", "tail", "flame", "debris", "imps"];

export type FighterStats = {
  damageToDragon: number;
  damageToImps: number;
  damageByRound: number[];
  impsKilled: number;
  healing: number;
  overhealing: number;
  shielding: number;
  damageTaken: Record<DamageSource, number>;
  damagePrevented: number;
  minigamesPlayed: number;
  scoreTotal: number;
  bestScore: number;
  crits: number;
  fails: number;
  critStreak: number;
  bestCritStreak: number;
  taunts: number;
  cures: number;
  cleanses: number;
  revives: number;
  chokes: number;
  inspired: number;
  timesDowned: number;
};

export type DamageTarget = "dragon" | "imp";

export function emptyStats(): FighterStats {
  return {
    damageToDragon: 0,
    damageToImps: 0,
    damageByRound: [],
    impsKilled: 0,
    healing: 0,
    overhealing: 0,
    shielding: 0,
    damageTaken: { bite: 0, tail: 0, flame: 0, debris: 0, imps: 0 },
    damagePrevented: 0,
    minigamesPlayed: 0,
    scoreTotal: 0,
    bestScore: 0,
    crits: 0,
    fails: 0,
    critStreak: 0,
    bestCritStreak: 0,
    taunts: 0,
    cures: 0,
    cleanses: 0,
    revives: 0,
    chokes: 0,
    inspired: 0,
    timesDowned: 0,
  };
}

export function statsOf(state: FightState, fighterId: string): FighterStats {
  const existing = state.stats[fighterId];
  if (existing !== undefined) {
    return existing;
  }
  const created = emptyStats();
  state.stats[fighterId] = created;
  return created;
}

export function creditDamageDealt(
  draft: FightState,
  fighterId: string,
  target: DamageTarget,
  amount: number,
) {
  const stats = statsOf(draft, fighterId);
  if (target === "dragon") {
    stats.damageToDragon += amount;
  } else {
    stats.damageToImps += amount;
  }
  while (stats.damageByRound.length < draft.round) {
    stats.damageByRound.push(0);
  }
  stats.damageByRound[draft.round - 1] = (stats.damageByRound[draft.round - 1] ?? 0) + amount;
}

export function creditPrevention(draft: FightState, fighterId: string | undefined, amount: number) {
  if (fighterId === undefined || amount <= 0) {
    return;
  }
  statsOf(draft, fighterId).damagePrevented += Math.round(amount);
}

export function creditMinigame(draft: FightState, fighterId: string, tier: Tier, score: number) {
  const stats = statsOf(draft, fighterId);
  stats.minigamesPlayed += 1;
  stats.scoreTotal += score;
  stats.bestScore = Math.max(stats.bestScore, score);
  if (tier === "failed") {
    stats.fails += 1;
  }
  stats.critStreak = tier === "crit" ? stats.critStreak + 1 : 0;
  stats.crits += tier === "crit" ? 1 : 0;
  stats.bestCritStreak = Math.max(stats.bestCritStreak, stats.critStreak);
}

export function averageScore(stats: FighterStats): number {
  return stats.minigamesPlayed === 0 ? 0 : stats.scoreTotal / stats.minigamesPlayed;
}

export function totalDamageDealt(stats: FighterStats): number {
  return stats.damageToDragon + stats.damageToImps;
}

export function totalDamageTaken(stats: FighterStats): number {
  return DAMAGE_SOURCES.reduce((sum, source) => sum + stats.damageTaken[source], 0);
}
