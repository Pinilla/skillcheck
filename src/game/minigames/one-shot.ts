import { aimPoint } from "../arena.ts";
import type { Effects } from "../effects.ts";
import type { Point } from "../geometry.ts";
import {
  failure,
  toEfficiency,
  type MinigameInput,
  type MinigameResult,
  type ScoringLog,
} from "./minigame.ts";

export type OneShotRules = {
  effects: Effects;
  scoring: ScoringLog;
  opensAtMs: number;
  windowMs: number;
  tooSlowSummary: string;
  judgeShot(at: Point, atMs: number, msOpen: number): MinigameResult;
  bestScoreAt(msOpen: number): number;
};

export type OneShot = {
  input(event: MinigameInput): void;
  advanceTo(nowMs: number): void;
  msOpen(): number;
  crosshair(): Point | undefined;
  shot(): Point | undefined;
  efficiency(): number;
  result(): MinigameResult | undefined;
};

export function createOneShot(rules: OneShotRules, startMs: number): OneShot {
  const { effects, scoring, opensAtMs, windowMs } = rules;
  let crosshair: Point | undefined;
  let shot: Point | undefined;
  let latestMs = startMs;
  let finishedAtMs: number | undefined;
  let result: MinigameResult | undefined;

  function shoot(at: Point, atMs: number) {
    shot = at;
    finishedAtMs = atMs;
    result = hasClosed(atMs) ? tooSlow(atMs) : rules.judgeShot(at, atMs, atMs - opensAtMs);
  }

  function hasClosed(nowMs: number): boolean {
    return nowMs - opensAtMs > windowMs;
  }

  function tooSlow(atMs: number): MinigameResult {
    scoring.add(atMs, "Too slow!", "loss");
    return failure(rules.tooSlowSummary);
  }

  function msOpen(): number {
    return (finishedAtMs ?? latestMs) - opensAtMs;
  }

  return {
    input(event) {
      if (result !== undefined || event.kind === "key") {
        return;
      }
      latestMs = Math.max(latestMs, event.atMs);
      crosshair = aimPoint(event.position, effects);
      if (event.kind === "press") {
        shoot(crosshair, event.atMs);
      }
    },
    advanceTo(nowMs) {
      latestMs = Math.max(latestMs, nowMs);
      if (result === undefined && hasClosed(nowMs)) {
        finishedAtMs = opensAtMs + windowMs;
        result = tooSlow(nowMs);
      }
    },
    msOpen,
    crosshair: () => crosshair,
    shot: () => shot,
    efficiency: () => toEfficiency(result?.score ?? rules.bestScoreAt(msOpen())),
    result: () => result,
  };
}
