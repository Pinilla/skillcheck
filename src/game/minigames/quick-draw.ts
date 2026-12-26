import type { Effects } from "../effects.ts";
import type { Point } from "../geometry.ts";
import { createRandom } from "../random.ts";
import {
  createScoringLog,
  failure,
  speedScore,
  toEfficiency,
  type Minigame,
  type MinigameResult,
  type ScoringEvent,
} from "./minigame.ts";
import { createOneShot } from "./one-shot.ts";
import {
  approachingRadius,
  randomTargetPosition,
  ringHit,
  ringText,
  ringTone,
  type TargetArea,
} from "./targets.ts";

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
  reactionWindowMs: number;
};

export type QuickDrawPhase = "steady" | "draw" | "finished";

export type QuickDrawState = {
  phase: QuickDrawPhase;
  layout: QuickDrawLayout;
  crosshair: Point | undefined;
  shot: Point | undefined;
  msSinceDraw: number;
  efficiency: number;
  events: readonly ScoringEvent[];
};

export const DRAW_AREA: TargetArea = { left: 300, right: 660, top: 180, bottom: 400 };

export function quickDrawLayout(settings: QuickDrawSettings, seed: number): QuickDrawLayout {
  const random = createRandom(seed);
  return {
    drawDelayMs: random.between(settings.minDelayMs, settings.maxDelayMs),
    target: randomTargetPosition(random, DRAW_AREA),
    targetRadius: settings.targetRadius,
    reactionWindowMs: settings.worstReactionMs,
  };
}

export function quickDrawRadius(layout: QuickDrawLayout, msSinceDraw: number): number {
  return approachingRadius(layout.targetRadius, msSinceDraw, layout.reactionWindowMs);
}

export function createQuickDraw(
  settings: QuickDrawSettings,
  seed: number,
  effects: Effects,
  startMs: number,
): Minigame<QuickDrawState> {
  const layout = quickDrawLayout(settings, seed);
  const scoring = createScoringLog();
  const oneShot = createOneShot(
    {
      effects,
      scoring,
      opensAtMs: startMs + layout.drawDelayMs,
      windowMs: settings.worstReactionMs,
      tooSlowSummary: "Too slow. The target got away.",
      judgeShot,
      bestScoreAt: reactionScore,
    },
    startMs,
  );

  function judgeShot(at: Point, atMs: number, reactionMs: number): MinigameResult {
    if (reactionMs < 0) {
      scoring.add(atMs, "Misfire!", "loss", at);
      return failure("Drew before the signal.");
    }
    const ring = ringHit(at, layout.target, quickDrawRadius(layout, reactionMs));
    if (ring === undefined) {
      scoring.add(atMs, "Missed!", "loss", at);
      return failure("Missed the target.");
    }
    const speed = reactionScore(reactionMs);
    const summary = `${ring.name} in ${Math.round(reactionMs)} ms.`;
    scoring.add(atMs, `Speed ${toEfficiency(speed)}`, "gain", at);
    scoring.add(atMs, ringText(ring), ringTone(ring), at);
    return scoring.succeed(atMs, speed * ring.multiplier, summary, layout.target);
  }

  function reactionScore(reactionMs: number): number {
    return speedScore(reactionMs, settings.bestReactionMs, settings.worstReactionMs);
  }

  function phase(): QuickDrawPhase {
    if (oneShot.result() !== undefined) {
      return "finished";
    }
    return oneShot.msOpen() >= 0 ? "draw" : "steady";
  }

  return {
    input: oneShot.input,
    advanceTo: oneShot.advanceTo,
    state: () => ({
      phase: phase(),
      layout,
      crosshair: oneShot.crosshair(),
      shot: oneShot.shot(),
      msSinceDraw: Math.max(0, oneShot.msOpen()),
      efficiency: oneShot.efficiency(),
      events: scoring.events(),
    }),
    result: oneShot.result,
  };
}
