import { aimPoint } from "../arena.ts";
import type { Effects } from "../effects.ts";
import { distanceBetween, type Point } from "../geometry.ts";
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
import {
  WHOLE_RANGE,
  approachingRadius,
  randomTargetPosition,
  ringHit,
  ringText,
  ringTone,
} from "./targets.ts";

export type FanTheHammerSettings = {
  targets: number;
  leadInMs: number;
  spawnIntervalMs: number;
  targetLifetimeMs: number;
  targetRadius: number;
};

export type FanTarget = {
  position: Point;
  appearAfterMs: number;
};

export type FanTheHammerLayout = {
  targets: FanTarget[];
  targetRadius: number;
  targetLifetimeMs: number;
};

export type FanTargetStatus = "waiting" | "showing" | "hit" | "escaped";

export type FanTheHammerState = {
  phase: "steady" | "firing" | "finished";
  layout: FanTheHammerLayout;
  statuses: readonly FanTargetStatus[];
  msSinceStart: number;
  bulletsLeft: number;
  crosshair: Point | undefined;
  shots: readonly Point[];
  efficiency: number;
  events: readonly ScoringEvent[];
};

export function fanTheHammerLayout(
  settings: FanTheHammerSettings,
  seed: number,
): FanTheHammerLayout {
  const random = createRandom(seed);
  const targets: FanTarget[] = [];
  for (let index = 0; index < settings.targets; index++) {
    targets.push({
      position: randomTargetPosition(random, WHOLE_RANGE),
      appearAfterMs: settings.leadInMs + index * settings.spawnIntervalMs,
    });
  }
  return {
    targets,
    targetRadius: settings.targetRadius,
    targetLifetimeMs: settings.targetLifetimeMs,
  };
}

export function fanTargetRadius(
  layout: FanTheHammerLayout,
  target: FanTarget,
  msSinceStart: number,
): number {
  const ageMs = msSinceStart - target.appearAfterMs;
  return approachingRadius(layout.targetRadius, ageMs, layout.targetLifetimeMs);
}

export function createFanTheHammer(
  settings: FanTheHammerSettings,
  seed: number,
  effects: Effects,
  startMs: number,
): Minigame<FanTheHammerState> {
  const layout = fanTheHammerLayout(settings, seed);
  const hitValues: (number | undefined)[] = layout.targets.map(() => undefined);
  const escaped = new Set<number>();
  const shots: Point[] = [];
  const scoring = createScoringLog();
  let bulletsLeft = settings.targets;
  let crosshair: Point | undefined;
  let latestMs = startMs;
  let result: MinigameResult | undefined;

  function input(event: MinigameInput) {
    if (result !== undefined || event.kind === "key") {
      return;
    }
    advanceTo(event.atMs);
    crosshair = aimPoint(event.position, effects);
    if (event.kind === "press" && bulletsLeft > 0 && result === undefined) {
      fire(crosshair, event.atMs);
    }
  }

  function fire(at: Point, atMs: number) {
    bulletsLeft -= 1;
    shots.push(at);
    const target = targetUnder(at, atMs);
    if (target === undefined) {
      scoring.add(atMs, "Miss", "loss", at);
    } else {
      scoreHit(target, at, atMs);
    }
    finishIfDone(atMs);
  }

  function targetUnder(at: Point, atMs: number): number | undefined {
    const candidates = layout.targets
      .map((target, index) => ({ index, distance: distanceBetween(at, target.position) }))
      .filter(({ index, distance }) => isShowing(index, atMs) && distance <= radiusOf(index, atMs))
      .sort((first, second) => first.distance - second.distance);
    return candidates[0]?.index;
  }

  function radiusOf(index: number, atMs: number): number {
    return fanTargetRadius(layout, targetAt(index), atMs - startMs);
  }

  function scoreHit(index: number, at: Point, atMs: number) {
    const target = targetAt(index);
    const ring = ringHit(at, target.position, radiusOf(index, atMs));
    if (ring === undefined) {
      return;
    }
    hitValues[index] = ring.multiplier;
    scoring.add(atMs, ringText(ring), ringTone(ring), target.position);
  }

  function escapeExpiredTargets(nowMs: number) {
    layout.targets.forEach((target, index) => {
      const expired = nowMs - startMs > target.appearAfterMs + layout.targetLifetimeMs;
      if (expired && hitValues[index] === undefined && !escaped.has(index)) {
        escaped.add(index);
        scoring.add(nowMs, "Got away", "loss", target.position);
      }
    });
  }

  function finishIfDone(nowMs: number) {
    const unresolved = layout.targets.length - hitCount() - escaped.size;
    if (unresolved > 0 && bulletsLeft > 0) {
      return;
    }
    const score = totalHitValue() / layout.targets.length;
    if (hitCount() === 0) {
      result = failure("Hit nothing.");
      return;
    }
    scoring.add(nowMs, `Efficiency ${toEfficiency(score)}`, "gain");
    result = success(score, `Hit ${hitCount()} of ${layout.targets.length} targets.`);
  }

  function advanceTo(nowMs: number) {
    latestMs = Math.max(latestMs, nowMs);
    if (result !== undefined) {
      return;
    }
    escapeExpiredTargets(nowMs);
    finishIfDone(nowMs);
  }

  function isShowing(index: number, atMs: number): boolean {
    const age = atMs - startMs - targetAt(index).appearAfterMs;
    return (
      age >= 0 &&
      age <= layout.targetLifetimeMs &&
      hitValues[index] === undefined &&
      !escaped.has(index)
    );
  }

  function status(index: number): FanTargetStatus {
    if (hitValues[index] !== undefined) {
      return "hit";
    }
    if (escaped.has(index)) {
      return "escaped";
    }
    return isShowing(index, latestMs) ? "showing" : "waiting";
  }

  function hitCount(): number {
    return hitValues.filter((value) => value !== undefined).length;
  }

  function totalHitValue(): number {
    return hitValues.reduce<number>((total, value) => total + (value ?? 0), 0);
  }

  function efficiency(): number {
    if (result !== undefined) {
      return toEfficiency(result.score);
    }
    const unresolved = layout.targets.length - hitCount() - escaped.size;
    const stillPossible = Math.min(unresolved, bulletsLeft);
    return toEfficiency((totalHitValue() + stillPossible) / layout.targets.length);
  }

  function targetAt(index: number): FanTarget {
    const target = layout.targets[index];
    if (target === undefined) {
      throw new Error(`no target ${index}`);
    }
    return target;
  }

  function phase(): FanTheHammerState["phase"] {
    if (result !== undefined) {
      return "finished";
    }
    return latestMs - startMs >= settings.leadInMs ? "firing" : "steady";
  }

  return {
    input,
    advanceTo,
    state: () => ({
      phase: phase(),
      layout,
      statuses: layout.targets.map((_, index) => status(index)),
      msSinceStart: latestMs - startMs,
      bulletsLeft,
      crosshair,
      shots,
      efficiency: efficiency(),
      events: scoring.events(),
    }),
    result: () => result,
  };
}
