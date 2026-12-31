import { distanceBetween, type Point } from "../geometry.ts";

export type Trail = {
  add(point: Point): void;
  points(): readonly Point[];
};

export function createTrail(spacing: number): Trail {
  const points: Point[] = [];
  return {
    add(point) {
      const latest = points[points.length - 1];
      if (latest === undefined || distanceBetween(latest, point) >= spacing) {
        points.push(point);
      }
    },
    points: () => points,
  };
}
