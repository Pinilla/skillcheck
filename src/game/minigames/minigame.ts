import { clampToUnit, type Point } from "../geometry.ts";

export type PointerInput = {
  kind: "move" | "press";
  atMs: number;
  position: Point;
};

export type KeyInput = {
  kind: "key";
  atMs: number;
  key: string;
};

export type MinigameInput = PointerInput | KeyInput;

export type AdvanceStep = {
  kind: "advance";
  atMs: number;
};

export type MinigameStep = MinigameInput | AdvanceStep;

export type MinigameResult = {
  failed: boolean;
  score: number;
  summary: string;
};

export type ScoringTone = "gain" | "loss" | "neutral";

export type ScoringEvent = {
  atMs: number;
  text: string;
  tone: ScoringTone;
  at: Point | undefined;
};

export type MinigameState = {
  phase: string;
  efficiency: number;
  events: readonly ScoringEvent[];
};

export type Minigame<State extends MinigameState> = {
  input(event: MinigameInput): void;
  advanceTo(nowMs: number): void;
  state(): State;
  result(): MinigameResult | undefined;
};

export type ScoringLog = {
  add(atMs: number, text: string, tone: ScoringTone, at?: Point): void;
  penalize(atMs: number, penalty: number, text: string, at?: Point): void;
  succeed(atMs: number, score: number, summary: string, at?: Point): MinigameResult;
  runOutOfTime(atMs: number, at?: Point): MinigameResult;
  events(): readonly ScoringEvent[];
};

export function createScoringLog(): ScoringLog {
  const events: ScoringEvent[] = [];

  function add(atMs: number, text: string, tone: ScoringTone, at?: Point) {
    events.push({ atMs, text, tone, at });
  }

  return {
    add,
    penalize(atMs, penalty, text, at) {
      add(atMs, `-${toEfficiency(penalty)} ${text}`, "loss", at);
    },
    succeed(atMs, score, summary, at) {
      add(atMs, `Efficiency ${toEfficiency(score)}`, "gain", at);
      return { failed: false, score, summary };
    },
    runOutOfTime(atMs, at) {
      add(atMs, "Out of time!", "loss", at);
      return failure("Ran out of time.");
    },
    events: () => events,
  };
}

export function speedScore(takenMs: number, parMs: number, limitMs: number): number {
  return clampToUnit((limitMs - takenMs) / (limitMs - parMs));
}

export function toEfficiency(score: number): number {
  return Math.round(clampToUnit(score) * 100);
}

export function failure(summary: string): MinigameResult {
  return { failed: true, score: 0, summary };
}

export function secondsText(milliseconds: number): string {
  return `${(milliseconds / 1000).toFixed(2)} s`;
}
