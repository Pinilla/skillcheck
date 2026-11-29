import { distanceBetween, distanceBetweenSegments, type Point } from "../geometry.ts";
import { createRandom, type Random } from "../random.ts";

export type PathShape = {
  corridorWidth: number;
  lanes: number;
  wigglesPerLane: number;
};

export const WALL_THICKNESS = 10;

const PATH_LEFT = 110;
const PATH_RIGHT = 850;
const PATH_TOP = 110;
const PATH_BOTTOM = 480;
const BAND_MARGIN = 4;
const GAP_BETWEEN_WALLS = 16;
const ATTEMPTS = 12;
const SWING_SHRINK_PER_ATTEMPT = 0.85;
const FOLD_DISTANCE_IN_CLEARANCES = 2;

export function generateOperationPath(shape: PathShape, seed: number): Point[] {
  const random = createRandom(seed);
  let swing = widestSwing(shape);
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const path = snakingPath(shape, random, swing);
    if (narrowestFold(path, shape.corridorWidth) >= corridorClearance(shape.corridorWidth)) {
      return path;
    }
    swing *= SWING_SHRINK_PER_ATTEMPT;
  }
  return snakingPath(shape, random, 0);
}

export function narrowestFold(path: readonly Point[], corridorWidth: number): number {
  const along = cumulativeLengths(path);
  const farEnoughAlongPath = corridorClearance(corridorWidth) * FOLD_DISTANCE_IN_CLEARANCES;
  let narrowest = Infinity;
  for (let first = 1; first < path.length; first++) {
    for (let second = first + 1; second < path.length; second++) {
      if (lengthAt(along, second - 1) - lengthAt(along, first) >= farEnoughAlongPath) {
        narrowest = Math.min(narrowest, segmentGap(path, first, second));
      }
    }
  }
  return narrowest;
}

export function corridorClearance(corridorWidth: number): number {
  return corridorWidth + WALL_THICKNESS * 2 + GAP_BETWEEN_WALLS;
}

function widestSwing(shape: PathShape): number {
  return Math.max(0, bandHeight(shape) / 2 - shape.corridorWidth / 2 - BAND_MARGIN);
}

function bandHeight(shape: PathShape): number {
  return (PATH_BOTTOM - PATH_TOP) / shape.lanes;
}

function snakingPath(shape: PathShape, random: Random, swing: number): Point[] {
  const points: Point[] = [];
  for (let lane = 0; lane < shape.lanes; lane++) {
    points.push(...lanePoints(shape, lane, random, swing));
  }
  return points;
}

function lanePoints(shape: PathShape, lane: number, random: Random, swing: number): Point[] {
  const centerY = PATH_TOP + bandHeight(shape) * (lane + 0.5);
  const leftToRight = lane % 2 === 0;
  const stops = shape.wigglesPerLane + 2;
  const points: Point[] = [];
  for (let stop = 0; stop < stops; stop++) {
    const fraction = stop / (stops - 1);
    const x = leftToRight
      ? PATH_LEFT + fraction * (PATH_RIGHT - PATH_LEFT)
      : PATH_RIGHT - fraction * (PATH_RIGHT - PATH_LEFT);
    const isLaneEnd = stop === 0 || stop === stops - 1;
    points.push({ x, y: isLaneEnd ? centerY : centerY + random.between(-swing, swing) });
  }
  return points;
}

function cumulativeLengths(path: readonly Point[]): number[] {
  const lengths = [0];
  for (let index = 1; index < path.length; index++) {
    lengths.push(
      lengthAt(lengths, index - 1) +
        distanceBetween(pointOf(path, index - 1), pointOf(path, index)),
    );
  }
  return lengths;
}

function lengthAt(lengths: readonly number[], index: number): number {
  const length = lengths[index];
  if (length === undefined) {
    throw new Error(`no length at point ${index}`);
  }
  return length;
}

function pointOf(path: readonly Point[], index: number): Point {
  const point = path[index];
  if (point === undefined) {
    throw new Error(`no point ${index} on the path`);
  }
  return point;
}

function segmentGap(path: readonly Point[], firstEnd: number, secondEnd: number): number {
  return distanceBetweenSegments(
    pointOf(path, firstEnd - 1),
    pointOf(path, firstEnd),
    pointOf(path, secondEnd - 1),
    pointOf(path, secondEnd),
  );
}
