import { mirroredHorizontally } from "../arena.ts";
import type { Effects } from "../effects.ts";
import { clampToUnit, distanceBetween, type Point } from "../geometry.ts";
import { createRandom } from "../random.ts";
import {
  createScoringLog,
  failure,
  success,
  toEfficiency,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
  type ScoringEvent,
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
  efficiency: number;
  events: readonly ScoringEvent[];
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
  const scoring = createScoringLog();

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
    result = judgeShot(at, atMs);
  }

  function judgeShot(at: Point, atMs: number): MinigameResult {
    const reactionMs = atMs - drawAtMs;
    if (reactionMs < 0) {
      scoring.add(atMs, "Misfire!", "loss", at);
      return failure("Drew before the signal.");
    }
    if (reactionMs > settings.worstReactionMs) {
      return tooSlow(atMs);
    }
    const ring = ringAt(distanceBetween(at, layout.target) / layout.targetRadius);
    if (ring === undefined) {
      scoring.add(atMs, "Missed!", "loss", at);
      return failure("Missed the target.");
    }
    return scoreHit(at, atMs, reactionMs, ring);
  }

  function scoreHit(at: Point, atMs: number, reactionMs: number, ring: TargetRing) {
    const speed = scoreForReaction(reactionMs);
    const score = speed * ring.multiplier;
    scoring.add(atMs, `Speed ${toEfficiency(speed)}`, "gain", at);
    scoring.add(
      atMs,
      `${ring.name} ×${ring.multiplier}`,
      ring.multiplier === 1 ? "gain" : "neutral",
      at,
    );
    scoring.add(atMs, `Efficiency ${toEfficiency(score)}`, "gain", layout.target);
    return success(score, `${ring.name} in ${Math.round(reactionMs)} ms.`);
  }

  function tooSlow(atMs: number): MinigameResult {
    scoring.add(atMs, "Too slow!", "loss");
    return failure("Too slow. The target got away.");
  }

  function efficiency(): number {
    if (result !== undefined) {
      return toEfficiency(result.score);
    }
    if (latestMs < drawAtMs) {
      return 100;
    }
    return toEfficiency(scoreForReaction(latestMs - drawAtMs));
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
        result = tooSlow(nowMs);
      }
    },
    state: () => ({
      phase: phase(),
      layout,
      crosshair,
      shot,
      msSinceDraw: Math.max(0, (finishedAtMs ?? latestMs) - drawAtMs),
      reactionWindowMs: settings.worstReactionMs,
      efficiency: efficiency(),
      events: scoring.events(),
    }),
    result: () => result,
  };
}

function ringAt(distanceFraction: number): TargetRing | undefined {
  return TARGET_RINGS.find((ring) => distanceFraction <= ring.radiusFraction);
}
