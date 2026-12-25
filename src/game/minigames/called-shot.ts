import { ARENA } from "../arena.ts";
import type { Effects } from "../effects.ts";
import type { Point } from "../geometry.ts";
import { createRandom } from "../random.ts";
import {
  createScoringLog,
  failure,
  speedScore,
  success,
  toEfficiency,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
  type ScoringEvent,
} from "./minigame.ts";
import { aimPoint } from "../arena.ts";
import { approachingRadius, ringHit, ringText, ringTone, type TargetRing } from "./targets.ts";

export type CalledShotSettings = {
  weakSpotRadius: number;
  fastHitMs: number;
  windowMs: number;
  swingX: number;
  swingY: number;
  cyclesPerSecond: number;
};

export type CalledShotLayout = {
  center: Point;
  swingX: number;
  swingY: number;
  frequencyX: number;
  frequencyY: number;
  phaseX: number;
  phaseY: number;
  weakSpotRadius: number;
};

export type CalledShotState = {
  phase: "aiming" | "finished";
  layout: CalledShotLayout;
  weakSpot: Point;
  msSinceStart: number;
  windowMs: number;
  crosshair: Point | undefined;
  shot: Point | undefined;
  efficiency: number;
  events: readonly ScoringEvent[];
};

const MINIMUM_HIT_SCORE = 0.5;
const APPROACH_MS = 2000;

export function calledShotLayout(settings: CalledShotSettings, seed: number): CalledShotLayout {
  const random = createRandom(seed);
  return {
    center: {
      x: random.between(ARENA.width * 0.35, ARENA.width * 0.65),
      y: random.between(ARENA.height * 0.45, ARENA.height * 0.6),
    },
    swingX: settings.swingX,
    swingY: settings.swingY,
    frequencyX: settings.cyclesPerSecond * random.between(0.8, 1.2),
    frequencyY: settings.cyclesPerSecond * random.between(1.3, 1.9),
    phaseX: random.between(0, Math.PI * 2),
    phaseY: random.between(0, Math.PI * 2),
    weakSpotRadius: settings.weakSpotRadius,
  };
}

export function weakSpotAt(layout: CalledShotLayout, msSinceStart: number): Point {
  const seconds = msSinceStart / 1000;
  return {
    x:
      layout.center.x +
      layout.swingX * Math.sin(Math.PI * 2 * layout.frequencyX * seconds + layout.phaseX),
    y:
      layout.center.y +
      layout.swingY * Math.sin(Math.PI * 2 * layout.frequencyY * seconds + layout.phaseY),
  };
}

export function weakSpotRadiusAt(layout: CalledShotLayout, msSinceStart: number): number {
  return approachingRadius(layout.weakSpotRadius, msSinceStart % APPROACH_MS, APPROACH_MS);
}

export function createCalledShot(
  settings: CalledShotSettings,
  seed: number,
  effects: Effects,
  startMs: number,
): Minigame<CalledShotState> {
  const layout = calledShotLayout(settings, seed);
  const scoring = createScoringLog();
  let crosshair: Point | undefined;
  let shot: Point | undefined;
  let latestMs = startMs;
  let finishedAtMs: number | undefined;
  let result: MinigameResult | undefined;

  function input(event: MinigameInput) {
    if (result !== undefined || event.kind === "key") {
      return;
    }
    latestMs = Math.max(latestMs, event.atMs);
    crosshair = aimPoint(event.position, effects);
    if (event.kind === "press") {
      shoot(crosshair, event.atMs);
    }
  }

  function shoot(at: Point, atMs: number) {
    shot = at;
    finishedAtMs = atMs;
    const takenMs = atMs - startMs;
    if (takenMs > settings.windowMs) {
      result = tooSlow(atMs);
      return;
    }
    const ring = ringHit(at, weakSpotAt(layout, takenMs), weakSpotRadiusAt(layout, takenMs));
    if (ring === undefined) {
      scoring.add(atMs, "Missed!", "loss", at);
      result = failure("Missed the weak spot.");
      return;
    }
    result = scoreHit(at, atMs, takenMs, ring);
  }

  function scoreHit(at: Point, atMs: number, takenMs: number, ring: TargetRing) {
    const speed = shotSpeed(takenMs);
    const score = (MINIMUM_HIT_SCORE + (1 - MINIMUM_HIT_SCORE) * speed) * ring.multiplier;
    scoring.add(atMs, `Speed ${toEfficiency(speed)}`, "gain", at);
    scoring.add(atMs, ringText(ring), ringTone(ring), at);
    scoring.add(atMs, "Staggered!", "gain", at);
    scoring.add(atMs, `Efficiency ${toEfficiency(score)}`, "gain", at);
    return success(score, `${ring.name} after ${(takenMs / 1000).toFixed(2)} s.`);
  }

  function shotSpeed(takenMs: number): number {
    return speedScore(takenMs, settings.fastHitMs, settings.windowMs);
  }

  function tooSlow(atMs: number): MinigameResult {
    scoring.add(atMs, "Too slow!", "loss");
    return failure("Too slow. The weak spot closed.");
  }

  function efficiency(): number {
    if (result !== undefined) {
      return toEfficiency(result.score);
    }
    const speed = shotSpeed(latestMs - startMs);
    return toEfficiency(MINIMUM_HIT_SCORE + (1 - MINIMUM_HIT_SCORE) * speed);
  }

  return {
    input,
    advanceTo(nowMs) {
      latestMs = Math.max(latestMs, nowMs);
      if (result === undefined && nowMs - startMs > settings.windowMs) {
        finishedAtMs = startMs + settings.windowMs;
        result = tooSlow(nowMs);
      }
    },
    state: () => {
      const msSinceStart = (finishedAtMs ?? latestMs) - startMs;
      return {
        phase: result === undefined ? "aiming" : "finished",
        layout,
        weakSpot: weakSpotAt(layout, msSinceStart),
        msSinceStart,
        windowMs: settings.windowMs,
        crosshair,
        shot,
        efficiency: efficiency(),
        events: scoring.events(),
      };
    },
    result: () => result,
  };
}
