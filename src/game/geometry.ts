export type Point = { x: number; y: number };

export type PolylineProjection = {
  distance: number;
  alongLength: number;
};

export function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function polylineLength(points: readonly Point[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index++) {
    length += distanceBetween(pointAt(points, index - 1), pointAt(points, index));
  }
  return length;
}

export function projectOntoPolyline(points: readonly Point[], point: Point): PolylineProjection {
  let best: PolylineProjection = { distance: Infinity, alongLength: 0 };
  let lengthBefore = 0;
  for (let index = 1; index < points.length; index++) {
    const start = pointAt(points, index - 1);
    const end = pointAt(points, index);
    const fraction = closestFractionOnSegment(start, end, point);
    const closest = interpolate(start, end, fraction);
    const distance = distanceBetween(closest, point);
    const segmentLength = distanceBetween(start, end);
    if (distance < best.distance) {
      best = { distance, alongLength: lengthBefore + fraction * segmentLength };
    }
    lengthBefore += segmentLength;
  }
  return best;
}

export function pointAlongPolyline(points: readonly Point[], length: number): Point {
  let remaining = Math.max(0, length);
  for (let index = 1; index < points.length; index++) {
    const start = pointAt(points, index - 1);
    const end = pointAt(points, index);
    const segmentLength = distanceBetween(start, end);
    if (remaining <= segmentLength && segmentLength > 0) {
      return interpolate(start, end, remaining / segmentLength);
    }
    remaining -= segmentLength;
  }
  return pointAt(points, points.length - 1);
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

export function clampToUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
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

function pointAt(points: readonly Point[], index: number): Point {
  const point = points[index];
  if (point === undefined) {
    throw new Error(`polyline has no point ${index}`);
  }
  return point;
}
