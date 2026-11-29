import type { Application, Ticker } from "pixi.js";
import type { MinigameResult, PointerInput } from "../game/minigames/minigame.ts";
import { fitArena, viewToArena } from "./arena-layout.ts";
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

  function fitToScreen() {
    const fit = fitArena(app.screen.width, app.screen.height);
    session.view.position.set(fit.x, fit.y);
    session.view.scale.set(fit.scale);
  }

  function toInput(kind: PointerInput["kind"], event: PointerEvent): PointerInput {
    const bounds = canvas.getBoundingClientRect();
    const fit = fitArena(app.screen.width, app.screen.height);
    const viewPoint = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    return { kind, atMs: event.timeStamp, position: viewToArena(fit, viewPoint) };
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.repeat || event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    event.preventDefault();
    session.input({ kind: "key", atMs: event.timeStamp, key: event.key });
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
    app.renderer.off("resize", fitToScreen);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("keydown", onKeyDown);
    session.dispose();
    app.stage.removeChild(session.view);
    session.view.destroy({ children: true });
    delete document.body.dataset.phase;
  }

  app.stage.addChild(session.view);
  fitToScreen();
  app.renderer.on("resize", fitToScreen);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("keydown", onKeyDown);
  app.ticker.add(onTick);
  return { stop };
}
