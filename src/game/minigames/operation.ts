import { aimPoint } from "../arena.ts";
import type { Effects } from "../effects.ts";
import {
  clampToUnit,
  distanceBetween,
  polylineLength,
  pointAlongPolyline,
  projectOntoPolyline,
  startOfPolyline,
  stepsBetween,
  type Point,
} from "../geometry.ts";
import { generateOperationPath, type PathShape } from "./operation-path.ts";
import {
  createScoringLog,
  failure,
  secondsText,
  success,
  toEfficiency,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
  type ScoringEvent,
} from "./minigame.ts";
import { surgeonScore } from "./surgeon-score.ts";
import { createTrail } from "./trail.ts";

export type OperationRoute = "one-way" | "there-and-back";

export type OperationSettings = {
  shape: PathShape;
  corridorWidth: number;
  route: OperationRoute;
  allowedTouches: number;
  touchPenalty: number;
  carryRadius: number;
  parSpeed: number;
  timeLimitFactor: number;
};

export type OperationLayout = {
  path: Point[];
  deadEnds: Point[][];
  route: OperationRoute;
  legs: Point[][];
  corridorWidth: number;
  carryRadius: number;
  padRadius: number;
  length: number;
  parTimeMs: number;
  timeLimitMs: number;
};

export type OperationPhase = "waiting" | "operating" | "finished";

export type OperationState = {
  phase: OperationPhase;
  layout: OperationLayout;
  needle: Point | undefined;
  touching: boolean;
  onTrack: boolean;
  resumePoint: Point;
  carrying: boolean;
  goal: Point;
  touches: number;
  allowedTouches: number;
  progress: number;
  trail: readonly Point[];
  elapsedMs: number;
  timeLimitMs: number;
  efficiency: number;
  events: readonly ScoringEvent[];
};

const SAMPLE_STEP = 4;
const MINIMUM_PROGRESS_SLACK = 40;
const PROGRESS_SLACK_IN_CORRIDOR_WIDTHS = 1.5;
const TRAIL_SPACING = 12;

export function operationLayout(settings: OperationSettings, seed: number): OperationLayout {
  const { path, deadEnds } = generateOperationPath(settings.shape, settings.corridorWidth, seed);
  const legs = settings.route === "there-and-back" ? [path, [...path].reverse()] : [path];
  const length = polylineLength(path);
  const parTimeMs = Math.round(((length * legs.length) / settings.parSpeed) * 1000);
  return {
    path,
    deadEnds,
    route: settings.route,
    legs,
    corridorWidth: settings.corridorWidth,
    carryRadius: settings.carryRadius,
    padRadius: Math.max(20, settings.corridorWidth / 2 + 6),
    length,
    parTimeMs,
    timeLimitMs: Math.round(parTimeMs * settings.timeLimitFactor),
  };
}

export function createOperation(
  settings: OperationSettings,
  seed: number,
  effects: Effects,
): Minigame<OperationState> {
  const layout = operationLayout(settings, seed);
  const progressSlack = Math.max(
    MINIMUM_PROGRESS_SLACK,
    settings.corridorWidth * PROGRESS_SLACK_IN_CORRIDOR_WIDTHS,
  );
  let phase: OperationPhase = "waiting";
  let needle: Point | undefined;
  let touching = false;
  let onTrack = true;
  let touches = 0;
  let progressLength = 0;
  let legIndex = 0;
  let startedAtMs = 0;
  let latestMs = 0;
  let finishedAtMs: number | undefined;
  let result: MinigameResult | undefined;
  let parAnnounced = false;
  const scoring = createScoringLog();
  const trail = createTrail(TRAIL_SPACING);

  function input(event: MinigameInput) {
    if (result !== undefined || event.kind === "key") {
      return;
    }
    latestMs = Math.max(latestMs, event.atMs);
    const position = aimPoint(event.position, effects);
    if (phase === "waiting") {
      needle = position;
      if (event.kind === "press" && isInPad(position, firstPoint(layout.path))) {
        startOperating(event.atMs);
      }
      return;
    }
    if (hasRunOutOfTime(event.atMs)) {
      runOutOfTime(event.atMs);
      return;
    }
    announceParIfPassed(event.atMs);
    moveNeedleTo(position, event.atMs);
  }

  function announceParIfPassed(nowMs: number) {
    if (!parAnnounced && phase === "operating" && nowMs - startedAtMs > layout.parTimeMs) {
      parAnnounced = true;
      scoring.add(nowMs, "Past par time", "neutral");
    }
  }

  function runOutOfTime(nowMs: number) {
    scoring.add(nowMs, "Out of time!", "loss");
    finishWith(failure("Ran out of time."));
  }

  function startOperating(atMs: number) {
    phase = "operating";
    startedAtMs = atMs;
    touching = false;
  }

  function moveNeedleTo(target: Point, atMs: number) {
    const from = needle ?? target;
    for (const step of stepsBetween(from, target, SAMPLE_STEP)) {
      visit(step, atMs);
      if (result !== undefined) {
        break;
      }
    }
    needle = target;
  }

  function visit(point: Point, atMs: number) {
    trail.add(point);
    if (!isInsideWalls(point)) {
      onTrack = false;
      touchWall(point, atMs);
      return;
    }
    touching = false;
    const reachable = startOfPolyline(currentLeg(), progressLength + progressSlack);
    const { distance, alongLength } = projectOntoPolyline(reachable, point);
    if (distance > layout.padRadius) {
      onTrack = onTrack && !isNear(currentLeg(), point, layout.padRadius);
      return;
    }
    onTrack = true;
    progressLength = Math.max(progressLength, alongLength);
    if (isInPad(point, legEnd()) && hasCoveredLeg()) {
      completeLeg(atMs);
    }
  }

  function isInsideWalls(point: Point): boolean {
    const clearance = layout.corridorWidth / 2 - (isCarrying() ? layout.carryRadius : 0);
    return (
      isInPad(point, firstPoint(layout.path)) ||
      isInPad(point, lastPoint(layout.path)) ||
      [layout.path, ...layout.deadEnds].some((corridor) => isNear(corridor, point, clearance))
    );
  }

  function completeLeg(atMs: number) {
    if (legIndex === layout.legs.length - 1) {
      finishTrace(atMs);
      return;
    }
    scoring.add(atMs, "Got it! Bring it back", "gain", legEnd());
    legIndex += 1;
    progressLength = 0;
  }

  function finishTrace(atMs: number) {
    const elapsed = atMs - startedAtMs;
    const score = scoreAt(elapsed);
    scoring.add(atMs, `Efficiency ${toEfficiency(score)}`, "gain", legEnd());
    finishWith(success(score, `Finished in ${secondsText(elapsed)} with ${touchesText()}.`));
  }

  function isCarrying(): boolean {
    return layout.route === "there-and-back" && legIndex > 0;
  }

  function currentLeg(): readonly Point[] {
    const leg = layout.legs[legIndex];
    if (leg === undefined) {
      throw new Error(`operation has no leg ${legIndex}`);
    }
    return leg;
  }

  function legEnd(): Point {
    return lastPoint(currentLeg());
  }

  function touchWall(at: Point, atMs: number) {
    if (touching) {
      return;
    }
    touching = true;
    touches += 1;
    if (touches > settings.allowedTouches) {
      scoring.add(atMs, "Wall touch! Failed", "loss", at);
      finishWith(failure(tooManyTouchesText()));
      return;
    }
    scoring.add(atMs, `-${toEfficiency(settings.touchPenalty)} Wall touch`, "loss", at);
  }

  function tooManyTouchesText(): string {
    if (settings.allowedTouches === 0) {
      return "Touched the wall.";
    }
    return `Touched the wall ${touches} times. Only ${settings.allowedTouches} are allowed.`;
  }

  function hasCoveredLeg(): boolean {
    return progressLength >= layout.length - layout.padRadius - progressSlack;
  }

  function scoreAt(elapsedMs: number): number {
    return surgeonScore({
      elapsedMs,
      parTimeMs: layout.parTimeMs,
      timeLimitMs: layout.timeLimitMs,
      mistakes: touches,
      mistakePenalty: settings.touchPenalty,
    });
  }

  function efficiency(): number {
    if (result !== undefined) {
      return toEfficiency(result.score);
    }
    return toEfficiency(scoreAt(elapsedMs()));
  }

  function touchesText(): string {
    if (touches === 0) {
      return "no wall touches";
    }
    return touches === 1 ? "1 wall touch" : `${touches} wall touches`;
  }

  function hasRunOutOfTime(nowMs: number): boolean {
    return phase === "operating" && nowMs - startedAtMs > layout.timeLimitMs;
  }

  function finishWith(finalResult: MinigameResult) {
    result = finalResult;
    phase = "finished";
    finishedAtMs = latestMs;
  }

  function isInPad(point: Point, pad: Point): boolean {
    return distanceBetween(point, pad) <= layout.padRadius;
  }

  function elapsedMs(): number {
    if (phase === "waiting") {
      return 0;
    }
    const endMs = finishedAtMs ?? latestMs;
    return Math.min(layout.timeLimitMs, Math.max(0, endMs - startedAtMs));
  }

  return {
    input,
    advanceTo(nowMs) {
      latestMs = Math.max(latestMs, nowMs);
      if (result !== undefined) {
        return;
      }
      if (hasRunOutOfTime(nowMs)) {
        runOutOfTime(nowMs);
        return;
      }
      announceParIfPassed(nowMs);
    },
    state: () => ({
      phase,
      layout,
      needle,
      touching,
      onTrack: phase !== "operating" || onTrack,
      resumePoint: pointAlongPolyline(currentLeg(), progressLength),
      carrying: isCarrying(),
      goal: legEnd(),
      touches,
      allowedTouches: settings.allowedTouches,
      progress: clampToUnit((legIndex + progressLength / layout.length) / layout.legs.length),
      trail: trail.points(),
      elapsedMs: elapsedMs(),
      timeLimitMs: layout.timeLimitMs,
      efficiency: efficiency(),
      events: scoring.events(),
    }),
    result: () => result,
  };
}

function isNear(corridor: readonly Point[], point: Point, distance: number): boolean {
  return projectOntoPolyline(corridor, point).distance <= distance;
}

function firstPoint(points: readonly Point[]): Point {
  const point = points[0];
  if (point === undefined) {
    throw new Error("operation path is empty");
  }
  return point;
}

function lastPoint(points: readonly Point[]): Point {
  const point = points[points.length - 1];
  if (point === undefined) {
    throw new Error("operation path is empty");
  }
  return point;
}
