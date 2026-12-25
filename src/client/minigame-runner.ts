import type { Application, Ticker } from "pixi.js";
import type { MinigameResult, PointerInput } from "../game/minigames/minigame.ts";
import { LANE_KEYS } from "../game/minigames/rhythm.ts";
import { isTypedCharacter } from "../game/minigames/typing.ts";
import { fitArena, viewToArena } from "./arena-layout.ts";
import { mountArena } from "./arena-mount.ts";
import type { MinigameSession } from "./minigame-session.ts";

export type RunningMinigame = { stop(): void };

const PAUSE_AFTER_FINISH_MS = 1800;
const PRIMARY_BUTTON = 0;

export function runMinigame(
  app: Application,
  session: MinigameSession,
  onFinish: (result: MinigameResult) => void,
): RunningMinigame {
  const canvas = app.canvas;
  let finishTimer: ReturnType<typeof setTimeout> | undefined;

  function toInput(kind: PointerInput["kind"], event: PointerEvent): PointerInput {
    const bounds = canvas.getBoundingClientRect();
    const fit = fitArena(app.screen.width, app.screen.height);
    const viewPoint = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    return { kind, atMs: event.timeStamp, position: viewToArena(fit, viewPoint) };
  }

  function onKeyDown(event: KeyboardEvent) {
    const modified = event.ctrlKey || event.metaKey || event.altKey;
    const key = playedKey(event);
    if (event.repeat || modified || !isMinigameKey(key)) {
      return;
    }
    event.preventDefault();
    session.input({ kind: "key", atMs: event.timeStamp, key });
  }

  function onPointerMove(event: PointerEvent) {
    for (const sample of event.getCoalescedEvents?.() ?? [event]) {
      session.input(toInput("move", sample));
    }
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button === PRIMARY_BUTTON) {
      session.input(toInput("press", event));
    }
  }

  function onTick(_ticker: Ticker) {
    const nowMs = performance.now();
    session.advanceTo(nowMs);
    session.render(nowMs);
    document.body.dataset.phase = session.phase();
    const result = session.result();
    if (result !== undefined && finishTimer === undefined) {
      finishTimer = setTimeout(() => {
        stop();
        onFinish(result);
      }, PAUSE_AFTER_FINISH_MS);
    }
  }

  function stop() {
    clearTimeout(finishTimer);
    app.ticker.remove(onTick);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("keydown", onKeyDown);
    session.dispose();
    arena.unmount();
    delete document.body.dataset.phase;
  }

  const arena = mountArena(app, session.view);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("keydown", onKeyDown);
  app.ticker.add(onTick);
  return { stop };
}

function playedKey(event: KeyboardEvent): string {
  const numpadDigit = /^Numpad(\d)$/.exec(event.code)?.[1];
  return numpadDigit ?? event.key;
}

function isMinigameKey(key: string): boolean {
  return isTypedCharacter(key) || LANE_KEYS.some((laneKey) => laneKey === key);
}
