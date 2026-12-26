import type { DefenseMove, DefenseSetup, MovesByDefender } from "../../game/defenses/defense.ts";
import { catchersFor, flameAt, flameLayout, holderAt } from "../../game/defenses/flame.ts";
import { impsLayout, rolesAt } from "../../game/defenses/imps.ts";
import { blanketAt, rocksLayout, startingX, walkWithBlanket } from "../../game/defenses/rocks.ts";
import type { Point } from "../../game/geometry.ts";
import { arenaPointOf } from "../arena-screen.ts";
import { isPlainKey } from "../dom.ts";
import type { Screen } from "../screen.ts";

export type DefenseControls = {
  sample(nowMs: number): void;
  stop(): void;
};

export type ControlsOptions = {
  screen: Screen;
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
const TEAMMATE_REACH = 80;
const AIM_EVERY_MS = 30;

export function createDefenseControls(options: ControlsOptions): DefenseControls {
  const handlers = handlersFor(options);
  const { screen, startedAtMs } = options;

  function onKey(event: KeyboardEvent) {
    if (!isPlainKey(event)) {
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
      arenaPointOf(screen, event),
      event.type === "pointerdown",
      event.timeStamp - startedAtMs,
    );
  }

  function onPointerMove(event: PointerEvent) {
    handlers.onPointerMove(arenaPointOf(screen, event));
  }

  document.addEventListener("keydown", onKey);
  document.addEventListener("keyup", onKey);
  screen.canvas.addEventListener("pointerdown", onPointer);
  window.addEventListener("pointerup", onPointer);
  screen.canvas.addEventListener("pointermove", onPointerMove);
  return {
    sample: (nowMs) => handlers.sample(nowMs),
    stop() {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("keyup", onKey);
      screen.canvas.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("pointerup", onPointer);
      screen.canvas.removeEventListener("pointermove", onPointerMove);
    },
  };
}

function handlersFor(options: ControlsOptions): Handlers {
  switch (options.setup.attack) {
    case "bite":
    case "tail":
      return buttonHandlers(options);
    case "flame":
      return shieldHandlers(options);
    case "imps":
      return huntHandlers(options);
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

function shieldHandlers(options: ControlsOptions): Handlers {
  const { setup, myId, movesSoFar, record } = options;
  const layout = flameLayout(setup);
  const myLane = layout.blockers.findIndex(({ id }) => id === myId);
  const button = buttonHandlers(options);

  function amHolding(atMs: number): boolean {
    return holderAt(flameAt(layout, movesSoFar(), atMs).shield, atMs) === myLane;
  }

  function throwTo(lane: number | undefined, atMs: number) {
    const toId = layout.blockers[lane ?? -1]?.id;
    if (toId !== undefined) {
      record({ kind: "throw", atMs, toId });
    }
  }

  return {
    ...button,
    onKey(code, down, atMs) {
      const side = sideOf(code);
      if (side === undefined) {
        return button.onKey(code, down, atMs);
      }
      if (down) {
        throwTo(catchersFor(layout, myLane)?.[side], atMs);
      }
      return true;
    },
    onPointer(at, down, atMs) {
      const lane = layout.blockers.findIndex(({ x }) => Math.abs(x - at.x) < TEAMMATE_REACH);
      if (down && lane >= 0 && lane !== myLane && amHolding(atMs)) {
        throwTo(lane, atMs);
      } else {
        button.onPointer(at, down, atMs);
      }
    },
  };
}

function sideOf(code: string): "left" | "right" | undefined {
  if (LEFT_KEYS.includes(code)) {
    return "left";
  }
  return RIGHT_KEYS.includes(code) ? "right" : undefined;
}

function huntHandlers({ setup, myId, record }: ControlsOptions): Handlers {
  const layout = impsLayout(setup);
  let pointer: Point | undefined;
  let aimed: Point | undefined;
  let aimedAtMs = -Infinity;
  return {
    onKey: () => false,
    onPointer(at, down, atMs) {
      if (down && rolesAt(layout, atMs)?.swatter.id === myId) {
        record({ kind: "press", atMs, at });
      }
    },
    onPointerMove(at) {
      pointer = at;
    },
    sample(nowMs) {
      const bearing = nowMs >= 0 && rolesAt(layout, nowMs)?.bearer.id === myId;
      if (!bearing || pointer === undefined || pointer === aimed) {
        return;
      }
      if (nowMs - aimedAtMs >= AIM_EVERY_MS) {
        aimed = pointer;
        aimedAtMs = nowMs;
        record({ kind: "aim", atMs: nowMs, at: pointer });
      }
    },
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
