import { aimPoint } from "../arena.ts";
import type { Effects } from "../effects.ts";
import { distanceBetween, stepsBetween, type Point } from "../geometry.ts";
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
import {
  stitchingLayout,
  type Gate,
  type StitchingLayout,
  type StitchingSettings,
} from "./stitching-layout.ts";
import { surgeonScore } from "./surgeon-score.ts";
import { createTrail, type Trail } from "./trail.ts";

export type StitchingPhase = "waiting" | "sewing" | "finished";

export type ThreadSection = { underSkin: boolean; points: readonly Point[] };

export type StitchingState = {
  phase: StitchingPhase;
  needle: Point | undefined;
  threaded: boolean;
  strayed: boolean;
  passedGates: number;
  thread: readonly ThreadSection[];
  slips: number;
  allowedSlips: number;
  elapsedMs: number;
  timeLimitMs: number;
  efficiency: number;
  events: readonly ScoringEvent[];
};

const SAMPLE_STEP = 4;
const THREAD_SPACING = 4;

export function createStitching(
  settings: StitchingSettings,
  seed: number,
  effects: Effects,
): Minigame<StitchingState> {
  const layout = stitchingLayout(settings, seed);
  const scoring = createScoringLog();
  const sections: { underSkin: boolean; trail: Trail }[] = [];
  let phase: StitchingPhase = "waiting";
  let needle: Point | undefined;
  let strayed = false;
  let passedGates = 0;
  let slips = 0;
  let startedAtMs = 0;
  let latestMs = 0;
  let result: MinigameResult | undefined;

  function input(event: MinigameInput) {
    if (result !== undefined || event.kind === "key") {
      return;
    }
    advanceTo(event.atMs);
    const position = aimPoint(event.position, effects);
    if (phase === "sewing") {
      moveNeedleTo(position, event.atMs);
    } else if (event.kind === "press" && isOnStartPad(position)) {
      startSewing(position, event.atMs);
    }
    needle = position;
  }

  function advanceTo(nowMs: number) {
    if (result !== undefined) {
      return;
    }
    latestMs = Math.max(latestMs, nowMs);
    if (phase === "sewing" && nowMs - startedAtMs > layout.timeLimitMs) {
      scoring.add(nowMs, "Out of time!", "loss");
      finishWith(failure("Ran out of time."));
    }
  }

  function isOnStartPad(point: Point): boolean {
    return distanceBetween(point, layout.start) <= layout.padRadius;
  }

  function startSewing(position: Point, atMs: number) {
    phase = "sewing";
    startedAtMs = atMs;
    startSection(position, false);
  }

  function moveNeedleTo(target: Point, atMs: number) {
    for (const point of stepsBetween(needle ?? target, target, SAMPLE_STEP)) {
      const gate = layout.gates[passedGates];
      if (gate === undefined || result !== undefined) {
        return;
      }
      visit(point, gate, atMs);
    }
  }

  function visit(point: Point, gate: Gate, atMs: number) {
    if (isBefore(gate, point, layout)) {
      strayed = false;
      extendThread(point);
      return;
    }
    if (strayed) {
      return;
    }
    if (isThrough(gate, point)) {
      passThrough(gate, point, atMs);
      return;
    }
    strayed = true;
    if (!isBackingOut(point)) {
      slip(gate, point, atMs);
    }
  }

  function isBackingOut(point: Point): boolean {
    const previous = layout.gates[passedGates - 1];
    return previous !== undefined && isThrough(previous, point);
  }

  function passThrough(gate: Gate, point: Point, atMs: number) {
    extendThread(point);
    startSection(point, gate.kind === "in");
    passedGates += 1;
    if (passedGates === layout.gates.length) {
      finishSewing(point, atMs);
    } else if (gate.kind === "eye") {
      scoring.add(atMs, "Threaded!", "gain", point);
    } else if (gate.kind === "out") {
      scoring.add(atMs, `${(passedGates - 1) / 2}/${settings.stitches}`, "gain", point);
    }
  }

  function startSection(point: Point, underSkin: boolean) {
    sections.push({ underSkin, trail: createTrail(THREAD_SPACING) });
    extendThread(point);
  }

  function extendThread(point: Point) {
    sections[sections.length - 1]?.trail.add(point);
  }

  function slip(gate: Gate, point: Point, atMs: number) {
    slips += 1;
    const mistake = gate.kind === "eye" ? "Missed the eye" : "Slipped";
    if (slips > settings.allowedSlips) {
      scoring.add(atMs, `${mistake}! Failed`, "loss", point);
      finishWith(failure(`Slipped ${slips} times. Only ${settings.allowedSlips} are allowed.`));
      return;
    }
    scoring.add(atMs, `-${toEfficiency(settings.slipPenalty)} ${mistake}`, "loss", point);
  }

  function finishSewing(point: Point, atMs: number) {
    const score = scoreNow();
    scoring.add(atMs, `Efficiency ${toEfficiency(score)}`, "gain", point);
    finishWith(success(score, `Sewn up in ${secondsText(elapsedMs())} with ${slipsText(slips)}.`));
  }

  function finishWith(finalResult: MinigameResult) {
    result = finalResult;
    phase = "finished";
  }

  function scoreNow(): number {
    return surgeonScore({
      elapsedMs: elapsedMs(),
      parTimeMs: layout.parTimeMs,
      timeLimitMs: layout.timeLimitMs,
      mistakes: slips,
      mistakePenalty: settings.slipPenalty,
    });
  }

  function elapsedMs(): number {
    return phase === "waiting" ? 0 : Math.min(layout.timeLimitMs, latestMs - startedAtMs);
  }

  return {
    input,
    advanceTo,
    state: () => ({
      phase,
      needle,
      threaded: passedGates > 0,
      strayed,
      passedGates,
      thread: sections.map(({ underSkin, trail }) => ({ underSkin, points: trail.points() })),
      slips,
      allowedSlips: settings.allowedSlips,
      elapsedMs: elapsedMs(),
      timeLimitMs: layout.timeLimitMs,
      efficiency: toEfficiency(result?.score ?? scoreNow()),
      events: scoring.events(),
    }),
    result: () => result,
  };
}

function isBefore(gate: Gate, point: Point, layout: StitchingLayout): boolean {
  switch (gate.kind) {
    case "eye":
      return (point.x - gate.center.x) * layout.heading < 0;
    case "in":
      return !isInFlesh(point, layout);
    case "out":
      return isInFlesh(point, layout);
  }
}

function isInFlesh({ x, y }: Point, { flesh }: StitchingLayout): boolean {
  return x > flesh.left && x < flesh.right && y > flesh.top && y < flesh.bottom;
}

function isThrough({ center, radius }: Gate, point: Point): boolean {
  return distanceBetween(point, center) <= radius;
}

function slipsText(slips: number): string {
  if (slips === 0) {
    return "no slips";
  }
  return slips === 1 ? "1 slip" : `${slips} slips`;
}
