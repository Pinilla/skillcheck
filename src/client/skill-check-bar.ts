import { Container, Graphics } from "pixi.js";
import { PALETTE } from "./palette.ts";

export type SkillCheckBar = {
  view: Container;
  advance(elapsedMs: number): void;
};

const WIDTH = 320;
const HEIGHT = 20;
const NEEDLE_WIDTH = 4;
const SWEEP_PERIOD_MS = 1600;
const SWEET_SPOT = { start: 0.55, end: 0.75 };
const CRIT_SPOT = { start: 0.62, end: 0.68 };

export function createSkillCheckBar(): SkillCheckBar {
  const view = new Container();
  const needle = drawNeedle();
  view.addChild(drawTrack(), needle);
  view.pivot.set(WIDTH / 2, HEIGHT / 2);
  let totalMs = 0;
  return {
    view,
    advance(elapsedMs) {
      totalMs += elapsedMs;
      needle.x = sweepFraction(totalMs) * (WIDTH - NEEDLE_WIDTH);
    },
  };
}

function drawTrack(): Graphics {
  return new Graphics()
    .rect(0, 0, WIDTH, HEIGHT)
    .fill(PALETTE.barTrack)
    .rect(SWEET_SPOT.start * WIDTH, 0, spanWidth(SWEET_SPOT), HEIGHT)
    .fill(PALETTE.barSweetSpot)
    .rect(CRIT_SPOT.start * WIDTH, 0, spanWidth(CRIT_SPOT), HEIGHT)
    .fill(PALETTE.barCritSpot);
}

function drawNeedle(): Graphics {
  return new Graphics().rect(0, -6, NEEDLE_WIDTH, HEIGHT + 12).fill(PALETTE.needle);
}

function spanWidth(span: { start: number; end: number }): number {
  return (span.end - span.start) * WIDTH;
}

function sweepFraction(totalMs: number): number {
  const phase = (totalMs % SWEEP_PERIOD_MS) / SWEEP_PERIOD_MS;
  return phase < 0.5 ? phase * 2 : 2 - phase * 2;
}
