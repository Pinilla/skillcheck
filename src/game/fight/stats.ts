import type { AttackKind } from "../defenses/defense.ts";
import type { Tier } from "../outcome.ts";
import type { FightState } from "./state.ts";

export const DAMAGE_SOURCES: readonly AttackKind[] = ["bite", "tail", "flame", "rocks", "imps"];

export type FighterStats = {
  damageDealt: number;
  damageByRound: number[];
  impsKilled: number;
  healing: number;
  overhealing: number;
  shielding: number;
  damageTaken: Record<AttackKind, number>;
  damagePrevented: number;
  cleanDefenses: number;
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

export function emptyStats(): FighterStats {
  return {
    damageDealt: 0,
    damageByRound: [],
    impsKilled: 0,
    healing: 0,
    overhealing: 0,
    shielding: 0,
    damageTaken: { bite: 0, tail: 0, flame: 0, rocks: 0, imps: 0 },
    damagePrevented: 0,
    cleanDefenses: 0,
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

export function creditDamageDealt(draft: FightState, fighterId: string, amount: number) {
  const stats = statsOf(draft, fighterId);
  stats.damageDealt += amount;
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

export function totalDamageTaken(stats: FighterStats): number {
  return DAMAGE_SOURCES.reduce((sum, source) => sum + stats.damageTaken[source], 0);
}
