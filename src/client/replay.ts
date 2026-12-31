import type { MinigameInput, MinigameStep } from "../game/minigames/minigame.ts";

export type StepTarget = {
  input(event: MinigameInput): void;
  advanceTo(nowMs: number): void;
};

export type Replay = {
  receive(steps: readonly MinigameStep[]): void;
  playUntil(nowMs: number): void;
  isDrained(): boolean;
};

export function createReplay(target: StepTarget): Replay {
  const queue: MinigameStep[] = [];
  let next = 0;

  function apply(step: MinigameStep) {
    if (step.kind === "advance") {
      target.advanceTo(step.atMs);
    } else {
      target.input(step);
    }
  }

  return {
    receive(steps) {
      for (const step of steps) {
        queue.push(step);
      }
    },
    playUntil(nowMs) {
      for (let step = queue[next]; step !== undefined && step.atMs <= nowMs; step = queue[next]) {
        apply(step);
        next += 1;
      }
    },
    isDrained: () => next >= queue.length,
  };
}
