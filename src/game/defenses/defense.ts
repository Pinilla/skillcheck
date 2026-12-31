import { ARENA } from "../arena.ts";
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
  | { kind: "steer"; atMs: number; x: number }
  | { kind: "throw"; atMs: number; toId: string }
  | { kind: "aim"; atMs: number; at: Point };

export type Press = DefenseMove & { kind: "press" };

export type StandingDefender = { id: string; x: number };

export type ByFierceness<Value> = { calm: Value; fierce: Value };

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

const PACE = { calm: 1, fierce: 1 / 1.12 };

export function paceOf(setup: DefenseSetup): number {
  return byFierceness(setup, PACE);
}

export function easeOf(setup: DefenseSetup, defenderId: string): number {
  return setup.eases[defenderId] ?? 1;
}

export function easiestOf(setup: DefenseSetup): number {
  return Math.max(...setup.defenderIds.map((id) => easeOf(setup, id)));
}

export function movesOf(moves: MovesByDefender, defenderId: string): readonly DefenseMove[] {
  return moves[defenderId] ?? [];
}

export function withMoves(
  moves: MovesByDefender,
  defenderId: string,
  added: readonly DefenseMove[],
): MovesByDefender {
  return { ...moves, [defenderId]: [...movesOf(moves, defenderId), ...added] };
}

export function byFierceness<Value>(setup: DefenseSetup, options: ByFierceness<Value>): Value {
  return setup.fierce ? options.fierce : options.calm;
}

export function standInRow(setup: DefenseSetup, gap: number): StandingDefender[] {
  const first = ARENA.width / 2 - (gap * (setup.defenderIds.length - 1)) / 2;
  return setup.defenderIds.map((id, index) => ({ id, x: first + gap * index }));
}

export function pressesUntil(moves: readonly DefenseMove[], untilMs: number): Press[] {
  return moves.filter((move) => move.kind === "press").filter(({ atMs }) => atMs <= untilMs);
}

export function byTime(one: { atMs: number }, other: { atMs: number }): number {
  return one.atMs - other.atMs;
}
