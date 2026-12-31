import type { MinigameResult, MinigameStep } from "../game/minigames/minigame.ts";
import { showInArena } from "./arena-screen.ts";
import type { Canvas } from "./art/brush.ts";
import type { MinigameSession, SessionClock } from "./minigame-session.ts";
import { createReplay } from "./replay.ts";
import type { Screen } from "./screen.ts";

export type WatchedMinigame = {
  receive(steps: readonly MinigameStep[]): void;
  finish(result: MinigameResult): void;
  stop(): void;
};

const WATCH_DELAY_MS = 200;

export function watchClock(startMs: number, backlog: readonly MinigameStep[]): SessionClock {
  const latestKnownMs = backlog.reduce((latest, step) => Math.max(latest, step.atMs), startMs);
  return { startMs, localOffsetMs: performance.now() + WATCH_DELAY_MS - latestKnownMs };
}

export function watchMinigame(
  screen: Screen,
  session: MinigameSession,
  clock: SessionClock,
  onDone: (result: MinigameResult) => void,
): WatchedMinigame {
  const replay = createReplay(session);
  let finalResult: MinigameResult | undefined;

  function playFrame(ctx: Canvas, nowMs: number) {
    const watchedMs = nowMs - clock.localOffsetMs;
    replay.playUntil(watchedMs);
    session.draw(ctx, watchedMs);
    document.body.dataset.phase = session.phase();
    if (finalResult !== undefined && replay.isDrained()) {
      const result = finalResult;
      stop();
      onDone(result);
    }
  }

  function stop() {
    hide();
    session.dispose();
    delete document.body.dataset.phase;
  }

  const hide = showInArena(screen, playFrame);
  return {
    receive: (steps) => replay.receive(steps),
    finish(result) {
      finalResult = result;
    },
    stop,
  };
}
