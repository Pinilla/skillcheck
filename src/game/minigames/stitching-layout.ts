import { clampToUnit, interpolate, polylineLength, type Point } from "../geometry.ts";
import { firstOf, itemAt, lastOf } from "../lists.ts";
import { createRandom, type Random } from "../random.ts";
import { parTimes, type ParTimes } from "./par-time.ts";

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

export type Flesh = {
  left: number;
  right: number;
  topEdge: readonly Point[];
  bottomEdge: readonly Point[];
};

export type StitchingLayout = ParTimes & {
  start: Point;
  padRadius: number;
  gates: Gate[];
  needleTip: Point;
  flesh: Flesh;
  heading: 1 | -1;
  guide: Point[][];
};

type Flip = (point: Point) => Point;

type NeedlePlace = { eye: Point; tip: Point };

const CENTER = { x: 480, y: 285 };
const START = { x: 66, y: 285 };
const EYE_AREA = { left: 118, right: 172, top: 128, bottom: 176 };
const NEEDLE_LENGTH = 292;
const FLESH_SIDES = { left: 222, right: 882 };
const EDGE_STEPS = 44;
const ON_THE_EDGE = 0.5;
const WOUND = {
  thinnest: 82,
  thickest: 104,
  tallest: 142,
  leastWaves: 0.3,
  mostWaves: 1,
};
const HOLES = { first: 292, last: 820, closest: 62, mostLean: 24 };
const TURN_DEPTH = 50;
const PAD_RADIUS = 26;

export function stitchingLayout(settings: StitchingSettings, seed: number): StitchingLayout {
  const random = createRandom(seed);
  const flesh = curvedFlesh(random);
  const needle = needlePlace(random);
  const gates = [eyeGate(needle, settings), ...holeGates(settings, flesh, random)];
  const heading = random.next() < 0.5 ? 1 : -1;
  const flip = flipFor(heading, random.next() < 0.5 ? 1 : -1);
  const guide = guideThrough(gates).map((stretch) => stretch.map(flip));
  const length = guide.reduce((total, stretch) => total + polylineLength(stretch), 0);
  return {
    start: flip(START),
    padRadius: PAD_RADIUS,
    gates: gates.map((gate) => ({ ...gate, center: flip(gate.center) })),
    needleTip: flip(needle.tip),
    flesh: flippedFlesh(flesh, flip),
    heading,
    guide,
    ...parTimes(length, settings.parSpeed, settings.timeLimitFactor),
  };
}

export function isInFlesh({ x, y }: Point, { left, right, topEdge, bottomEdge }: Flesh): boolean {
  const isBetweenSides = x > left && x < right;
  const isBelowTop = y - edgeHeight(topEdge, x) > ON_THE_EDGE;
  const isAboveBottom = edgeHeight(bottomEdge, x) - y > ON_THE_EDGE;
  return isBetweenSides && isBelowTop && isAboveBottom;
}

export function middleOfFlesh({ topEdge, bottomEdge }: Flesh, x: number): number {
  return (edgeHeight(topEdge, x) + edgeHeight(bottomEdge, x)) / 2;
}

function edgeHeight(edge: readonly Point[], x: number): number {
  const start = firstOf(edge).x;
  const along = clampToUnit((x - start) / (lastOf(edge).x - start)) * EDGE_STEPS;
  const before = Math.min(EDGE_STEPS - 1, Math.floor(along));
  return interpolate(itemAt(edge, before), itemAt(edge, before + 1), along - before).y;
}

function curvedFlesh(random: Random): Flesh {
  const half = random.between(WOUND.thinnest, WOUND.thickest);
  const swing = WOUND.tallest - half;
  const waves = random.between(WOUND.leastWaves, WOUND.mostWaves);
  const shift = random.between(0, Math.PI * 2);
  const edge = (side: 1 | -1) =>
    Array.from({ length: EDGE_STEPS + 1 }, (_, step) => {
      const share = step / EDGE_STEPS;
      return {
        x: FLESH_SIDES.left + (FLESH_SIDES.right - FLESH_SIDES.left) * share,
        y: CENTER.y + Math.sin(share * waves * Math.PI * 2 + shift) * swing + side * half,
      };
    });
  return { ...FLESH_SIDES, topEdge: edge(-1), bottomEdge: edge(1) };
}

function needlePlace(random: Random): NeedlePlace {
  const eye = {
    x: random.between(EYE_AREA.left, EYE_AREA.right),
    y: random.between(EYE_AREA.top, EYE_AREA.bottom),
  };
  return { eye, tip: { x: eye.x, y: eye.y + NEEDLE_LENGTH } };
}

function eyeGate({ eye }: NeedlePlace, { eyeRadius }: StitchingSettings): Gate {
  return { kind: "eye", center: eye, radius: eyeRadius };
}

function holeGates(
  { stitches, holeRadius }: StitchingSettings,
  { topEdge, bottomEdge }: Flesh,
  random: Random,
): Gate[] {
  const lean = random.between(-HOLES.mostLean, HOLES.mostLean);
  return unevenColumns(stitches, random).flatMap((column, index) => {
    const top = { x: column - lean, y: edgeHeight(topEdge, column - lean) };
    const bottom = { x: column + lean, y: edgeHeight(bottomEdge, column + lean) };
    const [entry, exit] = index % 2 === 0 ? [top, bottom] : [bottom, top];
    return [
      { kind: "in" as const, center: entry, radius: holeRadius },
      { kind: "out" as const, center: exit, radius: holeRadius },
    ];
  });
}

function unevenColumns(count: number, random: Random): number[] {
  const gaps = count - 1;
  const spare = HOLES.last - HOLES.first - HOLES.closest * gaps;
  const weights = Array.from({ length: gaps }, () => random.next() ** 2);
  const totalWeight = weights.reduce((total, weight) => total + weight, 0) || 1;
  const columns = [HOLES.first];
  for (const weight of weights) {
    columns.push(lastOf(columns) + HOLES.closest + (weight / totalWeight) * spare);
  }
  return columns;
}

function guideThrough(gates: readonly Gate[]): Point[][] {
  let from: Point = START;
  return gates.map(({ kind, center }, index) => {
    const isFirstHole = gates[index - 1]?.kind === "eye";
    const stretch =
      kind === "in"
        ? [from, turnBetween(isFirstHole ? { ...center, x: from.x } : from, center), center]
        : [from, center];
    from = center;
    return stretch;
  });
}

function turnBetween(from: Point, to: Point): Point {
  const x = (from.x + to.x) / 2;
  const isAbove = to.y < CENTER.y;
  return isAbove
    ? { x, y: Math.min(from.y, to.y) - TURN_DEPTH }
    : { x, y: Math.max(from.y, to.y) + TURN_DEPTH };
}

function flipFor(sideways: 1 | -1, upright: 1 | -1): Flip {
  return ({ x, y }) => ({
    x: CENTER.x + (x - CENTER.x) * sideways,
    y: CENTER.y + (y - CENTER.y) * upright,
  });
}

function flippedFlesh({ topEdge, bottomEdge }: Flesh, flip: Flip): Flesh {
  const leftToRight = (edge: readonly Point[]) =>
    edge.map(flip).sort((one, other) => one.x - other.x);
  const [one, other] = [leftToRight(topEdge), leftToRight(bottomEdge)];
  const [top, bottom] = firstOf(one).y < firstOf(other).y ? [one, other] : [other, one];
  return { left: firstOf(top).x, right: lastOf(top).x, topEdge: top, bottomEdge: bottom };
}
