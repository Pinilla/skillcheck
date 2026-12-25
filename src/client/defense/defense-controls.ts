import type { Application } from "pixi.js";
import type { DefenseMove, DefenseSetup, MovesByDefender } from "../../game/defenses/defense.ts";
import { blanketAt, rocksLayout, startingX, walkWithBlanket } from "../../game/defenses/rocks.ts";
import type { Point } from "../../game/geometry.ts";
import { fitArena, viewToArena } from "../arena-layout.ts";

export type DefenseControls = {
  sample(nowMs: number): void;
  stop(): void;
};

export type ControlsOptions = {
  app: Application;
  setup: DefenseSetup;
  myId: string;
  startedAtMs: number;
  movesSoFar(): MovesByDefender;
  record(move: DefenseMove): void;
};

type Handlers = {
  onKey(code: string, down: boolean, atMs: number): boolean;
  onPointer(at: Point, down: boolean, atMs: number): void;
  onPointerMove(at: Point): void;
  sample(nowMs: number): void;
};

const BUTTON_KEYS = ["Space", "Enter", "KeyW", "ArrowUp"];
const LEFT_KEYS = ["KeyA", "ArrowLeft"];
const RIGHT_KEYS = ["KeyD", "ArrowRight"];
const POINTER = "pointer";
const POINTER_REACH = 8;

export function createDefenseControls(options: ControlsOptions): DefenseControls {
  const handlers = handlersFor(options);
  const { app, startedAtMs } = options;

  function arenaPoint(event: PointerEvent): Point {
    const bounds = app.canvas.getBoundingClientRect();
    const fit = fitArena(app.screen.width, app.screen.height);
    return viewToArena(fit, { x: event.clientX - bounds.left, y: event.clientY - bounds.top });
  }

  function onKey(event: KeyboardEvent) {
    const modified = event.ctrlKey || event.metaKey || event.altKey;
    if (event.repeat || modified) {
      return;
    }
    const used = handlers.onKey(
      event.code,
      event.type === "keydown",
      event.timeStamp - startedAtMs,
    );
    if (used) {
      event.preventDefault();
    }
  }

  function onPointer(event: PointerEvent) {
    handlers.onPointer(
      arenaPoint(event),
      event.type === "pointerdown",
      event.timeStamp - startedAtMs,
    );
  }

  function onPointerMove(event: PointerEvent) {
    handlers.onPointerMove(arenaPoint(event));
  }

  document.addEventListener("keydown", onKey);
  document.addEventListener("keyup", onKey);
  app.canvas.addEventListener("pointerdown", onPointer);
  window.addEventListener("pointerup", onPointer);
  app.canvas.addEventListener("pointermove", onPointerMove);
  return {
    sample: (nowMs) => handlers.sample(nowMs),
    stop() {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("keyup", onKey);
      app.canvas.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("pointerup", onPointer);
      app.canvas.removeEventListener("pointermove", onPointerMove);
    },
  };
}

function handlersFor(options: ControlsOptions): Handlers {
  switch (options.setup.attack) {
    case "bite":
    case "tail":
    case "flame":
      return buttonHandlers(options);
    case "imps":
      return aimHandlers(options);
    case "rocks":
      return steeringHandlers(options);
  }
}

function buttonHandlers({ record }: ControlsOptions): Handlers {
  const held = new Set<string>();

  function change(source: string, down: boolean, atMs: number, at: Point) {
    if (down) {
      held.add(source);
      record({ kind: "press", atMs, at });
      return;
    }
    if (held.delete(source) && held.size === 0) {
      record({ kind: "release", atMs });
    }
  }

  return {
    onKey(code, down, atMs) {
      if (!BUTTON_KEYS.includes(code)) {
        return false;
      }
      change(code, down, atMs, { x: 0, y: 0 });
      return true;
    },
    onPointer: (at, down, atMs) => change(POINTER, down, atMs, at),
    onPointerMove: () => {},
    sample: () => {},
  };
}

function aimHandlers({ record }: ControlsOptions): Handlers {
  return {
    onKey: () => false,
    onPointer(at, down, atMs) {
      if (down) {
        record({ kind: "press", atMs, at });
      }
    },
    onPointerMove: () => {},
    sample: () => {},
  };
}

function steeringHandlers({ setup, myId, movesSoFar, record }: ControlsOptions): Handlers {
  const layout = rocksLayout(setup);
  const held = new Set<string>();
  let pointerX: number | undefined;
  let x = startingX(layout, myId);
  let sampledAtMs = 0;
  let recordedAtMs = 0;

  function direction(): number {
    if (pointerX !== undefined) {
      return Math.abs(pointerX - x) < POINTER_REACH ? 0 : Math.sign(pointerX - x);
    }
    const left = LEFT_KEYS.some((code) => held.has(code)) ? 1 : 0;
    const right = RIGHT_KEYS.some((code) => held.has(code)) ? 1 : 0;
    return right - left;
  }

  function partnerX(nowMs: number): number | undefined {
    if (layout.holderIds.length === 1) {
      return undefined;
    }
    const { left, right } = blanketAt(layout, movesSoFar(), nowMs);
    return layout.holderIds[0] === myId ? right : left;
  }

  function walkTo(nextX: number, nowMs: number) {
    if (nextX === x) {
      return;
    }
    if (recordedAtMs < sampledAtMs) {
      record({ kind: "steer", atMs: sampledAtMs, x });
    }
    x = nextX;
    recordedAtMs = nowMs;
    record({ kind: "steer", atMs: nowMs, x });
  }

  return {
    onKey(code, down) {
      if (![...LEFT_KEYS, ...RIGHT_KEYS].includes(code)) {
        return false;
      }
      if (down) {
        held.add(code);
      } else {
        held.delete(code);
      }
      return true;
    },
    onPointer(at, down) {
      pointerX = down ? at.x : undefined;
    },
    onPointerMove(at) {
      if (pointerX !== undefined) {
        pointerX = at.x;
      }
    },
    sample(nowMs) {
      if (nowMs <= sampledAtMs) {
        return;
      }
      const elapsedMs = nowMs - sampledAtMs;
      walkTo(walkWithBlanket(x, partnerX(nowMs), direction(), elapsedMs), nowMs);
      sampledAtMs = nowMs;
    },
  };
}
