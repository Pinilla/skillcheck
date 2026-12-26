import { startDefense } from "../game/defenses/attacks.ts";
import {
  DEFENSE_INTRO_MS,
  DEFENSE_OUTRO_MS,
  type DefenseMove,
  type MovesByDefender,
} from "../game/defenses/defense.ts";
import type { PendingDefense } from "../game/fight/state.ts";

export type DefenseHost = {
  presentDefenders(): string[];
  isAnyoneFighting(): boolean;
  onStart(): void;
  onFinish(moves: MovesByDefender): void;
};

export type DefenseRun = {
  id: number;
  progress(): DefenseProgress | undefined;
  markReady(defenderId: string): void;
  addMoves(defenderId: string, moves: readonly DefenseMove[]): boolean;
  markDone(defenderId: string): void;
  settle(): void;
  stop(): void;
};

export type DefenseProgress = {
  elapsedMs: number;
  moves: MovesByDefender;
};

const LONGEST_WAIT_FOR_READY_MS = 30_000;
const GRACE_AFTER_END_MS = 4000;
const MAX_MOVES_PER_DEFENDER = 5000;

export function createDefenseRun(defense: PendingDefense, host: DefenseHost): DefenseRun {
  const moves: Record<string, DefenseMove[]> = {};
  const ready = new Set<string>();
  const done = new Set<string>();
  let startedAtMs: number | undefined;
  let finished = false;
  let deadline = stopWaitingAfter(LONGEST_WAIT_FOR_READY_MS, ready);

  function stopWaitingAfter(delayMs: number, answered: Set<string>) {
    const timer = setTimeout(() => {
      defense.defenderIds.forEach((id) => answered.add(id));
      settle();
    }, delayMs);
    timer.unref();
    return timer;
  }

  function settle() {
    if (finished || !host.isAnyoneFighting()) {
      return;
    }
    if (startedAtMs === undefined && haveAllAnswered(ready)) {
      start();
    }
    if (startedAtMs !== undefined && haveAllAnswered(done)) {
      stop();
      host.onFinish(moves);
    }
  }

  function haveAllAnswered(answered: ReadonlySet<string>): boolean {
    return host.presentDefenders().every((id) => answered.has(id));
  }

  function start() {
    clearTimeout(deadline);
    startedAtMs = performance.now();
    const shownMs = DEFENSE_INTRO_MS + startDefense(defense).durationMs + DEFENSE_OUTRO_MS;
    deadline = stopWaitingAfter(shownMs + GRACE_AFTER_END_MS, done);
    host.onStart();
  }

  function stop() {
    finished = true;
    clearTimeout(deadline);
  }

  function answer(answered: Set<string>, defenderId: string) {
    if (defense.defenderIds.includes(defenderId)) {
      answered.add(defenderId);
      settle();
    }
  }

  return {
    id: defense.id,
    progress: () =>
      startedAtMs === undefined ? undefined : { elapsedMs: performance.now() - startedAtMs, moves },
    markReady: (defenderId) => answer(ready, defenderId),
    markDone(defenderId) {
      if (startedAtMs !== undefined) {
        answer(done, defenderId);
      }
    },
    addMoves(defenderId, added) {
      const own = moves[defenderId] ?? [];
      const allowed =
        startedAtMs !== undefined &&
        defense.defenderIds.includes(defenderId) &&
        own.length + added.length <= MAX_MOVES_PER_DEFENDER;
      if (allowed) {
        moves[defenderId] = [...own, ...added];
      }
      return allowed;
    },
    settle,
    stop,
  };
}
