import type { Point } from "../geometry.ts";

export type MinigameInput = {
  kind: "move" | "press";
  atMs: number;
  position: Point;
};

export type MinigameResult = {
  failed: boolean;
  score: number;
  summary: string;
};

export type Minigame<State> = {
  input(event: MinigameInput): void;
  advanceTo(nowMs: number): void;
  state(): State;
  result(): MinigameResult | undefined;
};

export function failure(summary: string): MinigameResult {
  return { failed: true, score: 0, summary };
}

export function success(score: number, summary: string): MinigameResult {
  return { failed: false, score, summary };
}

export function secondsText(milliseconds: number): string {
  return `${(milliseconds / 1000).toFixed(2)} s`;
}
