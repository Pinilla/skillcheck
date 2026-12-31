import { itemAt, lastOf } from "./lists.ts";

export type Point = { x: number; y: number };

type Segment = { start: Point; end: Point; length: number };

export type PolylineProjection = {
  distance: number;
  alongLength: number;
};

export function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function polylineLength(points: readonly Point[]): number {
  return segmentsOf(points).reduce((total, { length }) => total + length, 0);
}

export function projectOntoPolyline(points: readonly Point[], point: Point): PolylineProjection {
  let best: PolylineProjection = { distance: Infinity, alongLength: 0 };
  let lengthBefore = 0;
  for (const { start, end, length } of segmentsOf(points)) {
    const fraction = closestFractionOnSegment(start, end, point);
    const distance = distanceBetween(interpolate(start, end, fraction), point);
    if (distance < best.distance) {
      best = { distance, alongLength: lengthBefore + fraction * length };
    }
    lengthBefore += length;
  }
  return best;
}

export function pointAlongPolyline(points: readonly Point[], length: number): Point {
  return lastOf(startOfPolyline(points, Math.max(0, length)));
}

export function startOfPolyline(points: readonly Point[], length: number): Point[] {
  const covered: Point[] = points.slice(0, 1);
  let remaining = length;
  for (const segment of segmentsOf(points)) {
    if (segment.length >= remaining) {
      const fraction = segment.length === 0 ? 0 : remaining / segment.length;
      return [...covered, interpolate(segment.start, segment.end, fraction)];
    }
    covered.push(segment.end);
    remaining -= segment.length;
  }
  return covered;
}

export function distanceBetweenSegments(a: Point, b: Point, c: Point, d: Point): number {
  if (segmentsCross(a, b, c, d)) {
    return 0;
  }
  return Math.min(
    distanceToSegment(a, c, d),
    distanceToSegment(b, c, d),
    distanceToSegment(c, a, b),
    distanceToSegment(d, a, b),
  );
}

export function interpolate(start: Point, end: Point, fraction: number): Point {
  return { x: start.x + (end.x - start.x) * fraction, y: start.y + (end.y - start.y) * fraction };
}

export function stepsBetween(start: Point, end: Point, stepLength: number): Point[] {
  const count = Math.max(1, Math.ceil(distanceBetween(start, end) / stepLength));
  const steps: Point[] = [];
  for (let index = 1; index <= count; index++) {
    steps.push(interpolate(start, end, index / count));
  }
  return steps;
}

export function clamp(value: number, least: number, most: number): number {
  return Math.min(most, Math.max(least, value));
}

export function clampToUnit(value: number): number {
  return clamp(value, 0, 1);
}

function segmentsOf(points: readonly Point[]): Segment[] {
  return points.slice(1).map((end, index) => {
    const start = itemAt(points, index);
    return { start, end, length: distanceBetween(start, end) };
  });
}

function distanceToSegment(point: Point, start: Point, end: Point): number {
  return distanceBetween(
    point,
    interpolate(start, end, closestFractionOnSegment(start, end, point)),
  );
}

function closestFractionOnSegment(start: Point, end: Point, point: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    return 0;
  }
  return clampToUnit(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared);
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const abC = turnDirection(a, b, c);
  const abD = turnDirection(a, b, d);
  const cdA = turnDirection(c, d, a);
  const cdB = turnDirection(c, d, b);
  return abC * abD < 0 && cdA * cdB < 0;
}

function turnDirection(from: Point, to: Point, point: Point): number {
  return Math.sign((to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x));
}
