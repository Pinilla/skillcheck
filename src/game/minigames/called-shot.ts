import { ARENA } from "../arena.ts";
import type { Effects } from "../effects.ts";
import type { Point } from "../geometry.ts";
import { createRandom } from "../random.ts";
import {
  createScoringLog,
  failure,
  secondsText,
  speedScore,
  toEfficiency,
  type Minigame,
  type MinigameResult,
  type ScoringEvent,
} from "./minigame.ts";
import { createOneShot } from "./one-shot.ts";
import { approachingRadius, ringHit, ringText, ringTone } from "./targets.ts";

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
  const oneShot = createOneShot(
    {
      effects,
      scoring,
      opensAtMs: startMs,
      windowMs: settings.windowMs,
      tooSlowSummary: "Too slow. The weak spot closed.",
      judgeShot,
      bestScoreAt: (msOpen) => scoreFor(shotSpeed(msOpen)),
    },
    startMs,
  );

  function judgeShot(at: Point, atMs: number, takenMs: number): MinigameResult {
    const ring = ringHit(at, weakSpotAt(layout, takenMs), weakSpotRadiusAt(layout, takenMs));
    if (ring === undefined) {
      scoring.add(atMs, "Missed!", "loss", at);
      return failure("Missed the weak spot.");
    }
    const speed = shotSpeed(takenMs);
    const score = scoreFor(speed) * ring.multiplier;
    scoring.add(atMs, `Speed ${toEfficiency(speed)}`, "gain", at);
    scoring.add(atMs, ringText(ring), ringTone(ring), at);
    scoring.add(atMs, "Staggered!", "gain", at);
    return scoring.succeed(atMs, score, `${ring.name} after ${secondsText(takenMs)}.`, at);
  }

  function shotSpeed(takenMs: number): number {
    return speedScore(takenMs, settings.fastHitMs, settings.windowMs);
  }

  return {
    input: oneShot.input,
    advanceTo: oneShot.advanceTo,
    state: () => {
      const msSinceStart = oneShot.msOpen();
      return {
        phase: oneShot.result() === undefined ? "aiming" : "finished",
        layout,
        weakSpot: weakSpotAt(layout, msSinceStart),
        msSinceStart,
        windowMs: settings.windowMs,
        crosshair: oneShot.crosshair(),
        shot: oneShot.shot(),
        efficiency: oneShot.efficiency(),
        events: scoring.events(),
      };
    },
    result: oneShot.result,
  };
}

function scoreFor(speed: number): number {
  return MINIMUM_HIT_SCORE + (1 - MINIMUM_HIT_SCORE) * speed;
}
