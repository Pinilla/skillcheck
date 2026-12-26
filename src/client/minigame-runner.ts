import type { MinigameResult, PointerInput } from "../game/minigames/minigame.ts";
import { LANE_KEYS } from "../game/minigames/rhythm.ts";
import { isTypedCharacter } from "../game/minigames/typing.ts";
import { arenaPointOf, showInArena } from "./arena-screen.ts";
import type { Canvas } from "./art/brush.ts";
import type { MinigameSession } from "./minigame-session.ts";
import type { Screen } from "./screen.ts";

export type RunningMinigame = { stop(): void };

const PAUSE_AFTER_FINISH_MS = 1800;
const PRIMARY_BUTTON = 0;

export function runMinigame(
  screen: Screen,
  session: MinigameSession,
  onFinish: (result: MinigameResult) => void,
): RunningMinigame {
  const { canvas } = screen;
  let finishTimer: ReturnType<typeof setTimeout> | undefined;

  function toInput(kind: PointerInput["kind"], event: PointerEvent): PointerInput {
    return { kind, atMs: event.timeStamp, position: arenaPointOf(screen, event) };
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

  function playFrame(ctx: Canvas, nowMs: number) {
    session.advanceTo(nowMs);
    session.draw(ctx, nowMs);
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
    hide();
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("keydown", onKeyDown);
    session.dispose();
    delete document.body.dataset.phase;
  }

  const hide = showInArena(screen, playFrame);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("keydown", onKeyDown);
  return { stop };
}

function playedKey(event: KeyboardEvent): string {
  const numpadDigit = /^Numpad(\d)$/.exec(event.code)?.[1];
  return numpadDigit ?? event.key;
}

function isMinigameKey(key: string): boolean {
  return isTypedCharacter(key) || LANE_KEYS.some((laneKey) => laneKey === key);
}
