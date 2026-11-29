import type { Application, Ticker } from "pixi.js";
import type { MinigameResult, MinigameStep } from "../game/minigames/minigame.ts";
import { mountArena } from "./arena-mount.ts";
import type { MinigameSession, SessionClock } from "./minigame-session.ts";
import { createReplay } from "./replay.ts";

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
  app: Application,
  session: MinigameSession,
  clock: SessionClock,
  onDone: (result: MinigameResult) => void,
): WatchedMinigame {
  const replay = createReplay(session);
  let finalResult: MinigameResult | undefined;

  function onTick(_ticker: Ticker) {
    const watchedMs = performance.now() - clock.localOffsetMs;
    replay.playUntil(watchedMs);
    session.render(watchedMs);
    document.body.dataset.phase = session.phase();
    if (finalResult !== undefined && replay.isDrained()) {
      const result = finalResult;
      stop();
      onDone(result);
    }
  }

  function stop() {
    app.ticker.remove(onTick);
    session.dispose();
    arena.unmount();
    delete document.body.dataset.phase;
  }

  const arena = mountArena(app, session.view);
  app.ticker.add(onTick);
  return {
    receive: (steps) => replay.receive(steps),
    finish(result) {
      finalResult = result;
    },
    stop,
  };
}
