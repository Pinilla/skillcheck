import type { Point } from "../geometry.ts";

export type AttackKind = "bite" | "tail" | "rocks" | "imps" | "flame";

export type DefenseSetup = {
  attack: AttackKind;
  seed: number;
  defenderIds: readonly string[];
  eases: Readonly<Record<string, number>>;
  fierce: boolean;
};

export type DefenseMove =
  | { kind: "press"; atMs: number; at: Point }
  | { kind: "release"; atMs: number }
  | { kind: "steer"; atMs: number; x: number };

export type MovesByDefender = Readonly<Record<string, readonly DefenseMove[]>>;

export type Verdict = {
  defenderId: string;
  atMs: number;
  tone: "hit" | "good" | "slip";
  text: string;
  damage: number;
  beat: number;
};

export type DefenseGame<Layout> = {
  layout(setup: DefenseSetup): Layout;
  durationMs(layout: Layout): number;
  judge(layout: Layout, moves: MovesByDefender, untilMs: number): Verdict[];
};

export const DEFENSE_FLOOR = 440;
export const DEFENSE_INTRO_MS = 2800;
export const DEFENSE_OUTRO_MS = 1400;

const FIERCE_PACE = 1 / 1.12;

export function paceOf(setup: DefenseSetup): number {
  return setup.fierce ? FIERCE_PACE : 1;
}

export function easeOf(setup: DefenseSetup, defenderId: string): number {
  return setup.eases[defenderId] ?? 1;
}

export function movesOf(moves: MovesByDefender, defenderId: string): readonly DefenseMove[] {
  return moves[defenderId] ?? [];
}

export function pressTimes(moves: readonly DefenseMove[], untilMs: number): number[] {
  return moves
    .filter((move) => move.kind === "press" && move.atMs <= untilMs)
    .map((move) => move.atMs);
}

export function byTime(one: { atMs: number }, other: { atMs: number }): number {
  return one.atMs - other.atMs;
}
