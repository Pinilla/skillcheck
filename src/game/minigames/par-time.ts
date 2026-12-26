import { clampToUnit } from "../geometry.ts";
import { speedScore } from "./minigame.ts";

export type ParTimes = { parTimeMs: number; timeLimitMs: number };

export type TimedWork = ParTimes & { elapsedMs: number; penalty: number };

const BASE_SCORE_FOR_FINISHING = 0.4;

export function parTimes(amount: number, perSecond: number, timeLimitFactor: number): ParTimes {
  const parTimeMs = Math.round((amount / perSecond) * 1000);
  return { parTimeMs, timeLimitMs: Math.round(parTimeMs * timeLimitFactor) };
}

export function timedScore({ elapsedMs, parTimeMs, timeLimitMs, penalty }: TimedWork): number {
  const speed = speedScore(elapsedMs, parTimeMs, timeLimitMs);
  return clampToUnit(BASE_SCORE_FOR_FINISHING + (1 - BASE_SCORE_FOR_FINISHING) * speed - penalty);
}
