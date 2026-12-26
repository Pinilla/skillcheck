import { polylineLength, type Point } from "../geometry.ts";
import { createRandom, type Random } from "../random.ts";

export type StitchingSettings = {
  stitches: number;
  holeRadius: number;
  eyeRadius: number;
  allowedSlips: number;
  slipPenalty: number;
  parSpeed: number;
  timeLimitFactor: number;
};

export type GateKind = "eye" | "in" | "out";

export type Gate = { kind: GateKind; center: Point; radius: number };

export type Flesh = { left: number; right: number; top: number; bottom: number };

export type StitchingLayout = {
  start: Point;
  padRadius: number;
  gates: Gate[];
  needleTip: Point;
  flesh: Flesh;
  heading: 1 | -1;
  guide: Point[][];
  parTimeMs: number;
  timeLimitMs: number;
};

type Flip = (point: Point) => Point;

const CENTER = { x: 480, y: 285 };
const START = { x: 66, y: 285 };
const EYE = { x: 150, y: 140 };
const NEEDLE_TIP = { x: 150, y: 440 };
const FLESH = { left: 222, right: 882, top: 170, bottom: 400 };
const HOLES = { first: 268, last: 836, jitter: 15 };
const TURN_DEPTH = 50;
const PAD_RADIUS = 26;

export function stitchingLayout(settings: StitchingSettings, seed: number): StitchingLayout {
  const random = createRandom(seed);
  const gates = [eyeGate(settings), ...holeGates(settings, random)];
  const heading = random.next() < 0.5 ? 1 : -1;
  const flip = flipFor(heading, random.next() < 0.5 ? 1 : -1);
  const guide = guideThrough(gates).map((stretch) => stretch.map(flip));
  const length = guide.reduce((total, stretch) => total + polylineLength(stretch), 0);
  const parTimeMs = Math.round((length / settings.parSpeed) * 1000);
  return {
    start: flip(START),
    padRadius: PAD_RADIUS,
    gates: gates.map((gate) => ({ ...gate, center: flip(gate.center) })),
    needleTip: flip(NEEDLE_TIP),
    flesh: flippedFlesh(flip),
    heading,
    guide,
    parTimeMs,
    timeLimitMs: Math.round(parTimeMs * settings.timeLimitFactor),
  };
}

function eyeGate({ eyeRadius }: StitchingSettings): Gate {
  return { kind: "eye", center: EYE, radius: eyeRadius };
}

function holeGates({ stitches, holeRadius }: StitchingSettings, random: Random): Gate[] {
  const spacing = (HOLES.last - HOLES.first) / (stitches - 1);
  return Array.from({ length: stitches }, (_, index) => {
    const holeAt = (y: number) => ({
      x: HOLES.first + spacing * index + random.between(-HOLES.jitter, HOLES.jitter),
      y,
    });
    const top = holeAt(FLESH.top);
    const bottom = holeAt(FLESH.bottom);
    const [entry, exit] = index % 2 === 0 ? [top, bottom] : [bottom, top];
    return [
      { kind: "in" as const, center: entry, radius: holeRadius },
      { kind: "out" as const, center: exit, radius: holeRadius },
    ];
  }).flat();
}

function guideThrough(gates: readonly Gate[]): Point[][] {
  let from: Point = START;
  return gates.map(({ kind, center }) => {
    const stretch = kind === "in" ? [from, turnBetween(from, center), center] : [from, center];
    from = center;
    return stretch;
  });
}

function turnBetween(from: Point, to: Point): Point {
  const outward = to.y < CENTER.y ? -1 : 1;
  return { x: (from.x + to.x) / 2, y: to.y + outward * TURN_DEPTH };
}

function flipFor(sideways: 1 | -1, upright: 1 | -1): Flip {
  return ({ x, y }) => ({
    x: CENTER.x + (x - CENTER.x) * sideways,
    y: CENTER.y + (y - CENTER.y) * upright,
  });
}

function flippedFlesh(flip: Flip): Flesh {
  const one = flip({ x: FLESH.left, y: FLESH.top });
  const other = flip({ x: FLESH.right, y: FLESH.bottom });
  return {
    left: Math.min(one.x, other.x),
    right: Math.max(one.x, other.x),
    top: Math.min(one.y, other.y),
    bottom: Math.max(one.y, other.y),
  };
}
