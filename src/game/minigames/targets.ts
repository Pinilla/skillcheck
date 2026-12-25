import { clampToUnit, distanceBetween, type Point } from "../geometry.ts";
import type { Random } from "../random.ts";

export type TargetArea = { left: number; right: number; top: number; bottom: number };

export const WHOLE_RANGE: TargetArea = { left: 80, right: 880, top: 120, bottom: 480 };

export function randomTargetPosition(random: Random, area: TargetArea): Point {
  return {
    x: random.between(area.left, area.right),
    y: random.between(area.top, area.bottom),
  };
}

export type TargetRing = {
  name: string;
  radiusFraction: number;
  multiplier: number;
};

export const TARGET_RINGS: readonly TargetRing[] = [
  { name: "Bullseye", radiusFraction: 1 / 3, multiplier: 1 },
  { name: "Middle ring", radiusFraction: 2 / 3, multiplier: 0.85 },
  { name: "Outer ring", radiusFraction: 1, multiplier: 0.7 },
];

const FARTHEST_SIZE = 0.25;

export function approachingRadius(nearestRadius: number, ageMs: number, lifetimeMs: number) {
  const nearness = Math.sin(clampToUnit(ageMs / lifetimeMs) * Math.PI);
  return nearestRadius * (FARTHEST_SIZE + (1 - FARTHEST_SIZE) * nearness);
}

export function ringHit(shot: Point, center: Point, radius: number): TargetRing | undefined {
  const distanceFraction = distanceBetween(shot, center) / radius;
  return TARGET_RINGS.find((ring) => distanceFraction <= ring.radiusFraction);
}

export function ringText(ring: TargetRing): string {
  return `${ring.name} ×${ring.multiplier}`;
}

export function ringTone(ring: TargetRing): "gain" | "neutral" {
  return ring.multiplier === 1 ? "gain" : "neutral";
}
