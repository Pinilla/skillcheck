import { mirroredThroughCenter } from "../arena.ts";
import type { Effects } from "../effects.ts";
import {
  clampToUnit,
  distanceBetween,
  polylineLength,
  pointAlongPolyline,
  projectOntoPolyline,
  stepsBetween,
  type Point,
} from "../geometry.ts";
import { createRandom } from "../random.ts";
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

export type OperationSettings = {
  corridorWidth: number;
  bends: number;
  allowedTouches: number;
  touchPenalty: number;
  parTimeMs: number;
  timeLimitMs: number;
};

export type OperationLayout = {
  path: Point[];
  corridorWidth: number;
  padRadius: number;
  length: number;
};

export type OperationPhase = "waiting" | "operating" | "finished";

export type OperationState = {
  phase: OperationPhase;
  layout: OperationLayout;
  needle: Point | undefined;
  touching: boolean;
  onTrack: boolean;
  resumePoint: Point;
  touches: number;
  allowedTouches: number;
  progress: number;
  elapsedMs: number;
  timeLimitMs: number;
  efficiency: number;
  events: readonly ScoringEvent[];
};

const PATH_START_X = 110;
const PATH_END_X = 850;
const PATH_TOP = 130;
const PATH_BOTTOM = 450;
const MAX_RISE = 170;
const SAMPLE_STEP = 4;
const MINIMUM_PROGRESS_SLACK = 40;
const PROGRESS_SLACK_IN_CORRIDOR_WIDTHS = 1.5;
const BASE_SCORE_FOR_FINISHING = 0.4;

export function operationLayout(settings: OperationSettings, seed: number): OperationLayout {
  const path = generatePath(settings.bends, seed);
  return {
    path,
    corridorWidth: settings.corridorWidth,
    padRadius: Math.max(24, settings.corridorWidth / 2 + 6),
    length: polylineLength(path),
  };
}

export function createOperation(
  settings: OperationSettings,
  seed: number,
  effects: Effects,
): Minigame<OperationState> {
  const layout = operationLayout(settings, seed);
  const confused = effects.has("confused");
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
  let startedAtMs = 0;
  let latestMs = 0;
  let finishedAtMs: number | undefined;
  let result: MinigameResult | undefined;
  let parAnnounced = false;
  const scoring = createScoringLog();

  function input(event: MinigameInput) {
    if (result !== undefined) {
      return;
    }
    latestMs = Math.max(latestMs, event.atMs);
    const position = confused ? mirroredThroughCenter(event.position) : event.position;
    if (phase === "waiting") {
      needle = position;
      if (event.kind === "press" && isInPad(position, startPad())) {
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
    if (!parAnnounced && phase === "operating" && nowMs - startedAtMs > settings.parTimeMs) {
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
    const projection = projectOntoPolyline(layout.path, point);
    const inside =
      projection.distance <= layout.corridorWidth / 2 ||
      isInPad(point, startPad()) ||
      isInPad(point, endPad());
    if (!inside) {
      onTrack = false;
      touchWall(point, atMs);
      return;
    }
    touching = false;
    onTrack = projection.alongLength <= progressLength + progressSlack;
    if (!onTrack) {
      return;
    }
    progressLength = Math.max(progressLength, projection.alongLength);
    if (isInPad(point, endPad()) && hasCoveredPath()) {
      finishTrace(atMs);
    }
  }

  function finishTrace(atMs: number) {
    const elapsed = atMs - startedAtMs;
    const score = scoreAt(elapsed);
    scoring.add(atMs, `Efficiency ${toEfficiency(score)}`, "gain", endPad());
    finishWith(success(score, `Finished in ${secondsText(elapsed)} with ${touchesText()}.`));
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

  function hasCoveredPath(): boolean {
    return progressLength >= layout.length - layout.padRadius - progressSlack;
  }

  function scoreAt(elapsedMs: number): number {
    const speed = clampToUnit(
      (settings.timeLimitMs - elapsedMs) / (settings.timeLimitMs - settings.parTimeMs),
    );
    return clampToUnit(
      BASE_SCORE_FOR_FINISHING +
        (1 - BASE_SCORE_FOR_FINISHING) * speed -
        settings.touchPenalty * touches,
    );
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
    return phase === "operating" && nowMs - startedAtMs > settings.timeLimitMs;
  }

  function finishWith(finalResult: MinigameResult) {
    result = finalResult;
    phase = "finished";
    finishedAtMs = latestMs;
  }

  function startPad(): Point {
    return firstPoint(layout.path);
  }

  function endPad(): Point {
    return lastPoint(layout.path);
  }

  function isInPad(point: Point, pad: Point): boolean {
    return distanceBetween(point, pad) <= layout.padRadius;
  }

  function elapsedMs(): number {
    if (phase === "waiting") {
      return 0;
    }
    const endMs = finishedAtMs ?? latestMs;
    return Math.min(settings.timeLimitMs, Math.max(0, endMs - startedAtMs));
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
      resumePoint: pointAlongPolyline(layout.path, progressLength),
      touches,
      allowedTouches: settings.allowedTouches,
      progress: clampToUnit(progressLength / layout.length),
      elapsedMs: elapsedMs(),
      timeLimitMs: settings.timeLimitMs,
      efficiency: efficiency(),
      events: scoring.events(),
    }),
    result: () => result,
  };
}

function generatePath(bends: number, seed: number): Point[] {
  const random = createRandom(seed);
  const pointCount = bends + 2;
  const points: Point[] = [];
  let y = random.between(PATH_TOP + 50, PATH_BOTTOM - 50);
  for (let index = 0; index < pointCount; index++) {
    const x = PATH_START_X + ((PATH_END_X - PATH_START_X) * index) / (pointCount - 1);
    points.push({ x, y });
    y = Math.min(PATH_BOTTOM, Math.max(PATH_TOP, y + random.between(-MAX_RISE, MAX_RISE)));
  }
  return points;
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
