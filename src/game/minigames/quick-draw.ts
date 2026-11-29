import { mirroredHorizontally } from "../arena.ts";
import type { Effects } from "../effects.ts";
import { clampToUnit, distanceBetween, type Point } from "../geometry.ts";
import { createRandom } from "../random.ts";
import {
  failure,
  success,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
} from "./minigame.ts";

export type QuickDrawSettings = {
  targetRadius: number;
  minDelayMs: number;
  maxDelayMs: number;
  bestReactionMs: number;
  worstReactionMs: number;
};

export type QuickDrawLayout = {
  drawDelayMs: number;
  target: Point;
  targetRadius: number;
};

export type QuickDrawPhase = "steady" | "draw" | "finished";

export type QuickDrawState = {
  phase: QuickDrawPhase;
  layout: QuickDrawLayout;
  crosshair: Point | undefined;
  shot: Point | undefined;
  msSinceDraw: number;
  reactionWindowMs: number;
};

export type TargetRing = {
  name: string;
  radiusFraction: number;
  multiplier: number;
};

export const TARGET_RINGS: readonly TargetRing[] = [
  { name: "Bullseye", radiusFraction: 1 / 3, multiplier: 1 },
  { name: "Middle ring", radiusFraction: 2 / 3, multiplier: 0.85 },
  { name: "Outer ring", radiusFraction: 1, multiplier: 0.7 },
];

const TARGET_AREA = { left: 80, right: 880, top: 120, bottom: 480 };

export function quickDrawLayout(settings: QuickDrawSettings, seed: number): QuickDrawLayout {
  const random = createRandom(seed);
  return {
    drawDelayMs: random.between(settings.minDelayMs, settings.maxDelayMs),
    target: {
      x: random.between(TARGET_AREA.left, TARGET_AREA.right),
      y: random.between(TARGET_AREA.top, TARGET_AREA.bottom),
    },
    targetRadius: settings.targetRadius,
  };
}

export function createQuickDraw(
  settings: QuickDrawSettings,
  seed: number,
  effects: Effects,
  startMs: number,
): Minigame<QuickDrawState> {
  const layout = quickDrawLayout(settings, seed);
  const confused = effects.has("confused");
  const drawAtMs = startMs + layout.drawDelayMs;
  let crosshair: Point | undefined;
  let shot: Point | undefined;
  let latestMs = startMs;
  let finishedAtMs: number | undefined;
  let result: MinigameResult | undefined;

  function input(event: MinigameInput) {
    if (result !== undefined) {
      return;
    }
    latestMs = Math.max(latestMs, event.atMs);
    crosshair = confused ? mirroredHorizontally(event.position) : event.position;
    if (event.kind === "press") {
      shoot(crosshair, event.atMs);
    }
  }

  function shoot(at: Point, atMs: number) {
    shot = at;
    finishedAtMs = atMs;
    result = judgeShot(at, atMs - drawAtMs);
  }

  function judgeShot(at: Point, reactionMs: number): MinigameResult {
    if (reactionMs < 0) {
      return failure("Drew before the signal.");
    }
    if (reactionMs > settings.worstReactionMs) {
      return tooSlow();
    }
    const ring = ringAt(distanceBetween(at, layout.target) / layout.targetRadius);
    if (ring === undefined) {
      return failure("Missed the target.");
    }
    return success(
      scoreForReaction(reactionMs) * ring.multiplier,
      `${ring.name} in ${Math.round(reactionMs)} ms.`,
    );
  }

  function scoreForReaction(reactionMs: number): number {
    return clampToUnit(
      (settings.worstReactionMs - reactionMs) /
        (settings.worstReactionMs - settings.bestReactionMs),
    );
  }

  function phase(): QuickDrawPhase {
    if (result !== undefined) {
      return "finished";
    }
    return latestMs >= drawAtMs ? "draw" : "steady";
  }

  return {
    input,
    advanceTo(nowMs) {
      latestMs = Math.max(latestMs, nowMs);
      if (result === undefined && nowMs - drawAtMs > settings.worstReactionMs) {
        finishedAtMs = drawAtMs + settings.worstReactionMs;
        result = tooSlow();
      }
    },
    state: () => ({
      phase: phase(),
      layout,
      crosshair,
      shot,
      msSinceDraw: Math.max(0, (finishedAtMs ?? latestMs) - drawAtMs),
      reactionWindowMs: settings.worstReactionMs,
    }),
    result: () => result,
  };
}

function ringAt(distanceFraction: number): TargetRing | undefined {
  return TARGET_RINGS.find((ring) => distanceFraction <= ring.radiusFraction);
}

function tooSlow(): MinigameResult {
  return failure("Too slow. The target got away.");
}
