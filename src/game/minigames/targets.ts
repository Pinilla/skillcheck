import { mirroredHorizontally } from "../arena.ts";
import type { Effects } from "../effects.ts";
import { distanceBetween, type Point } from "../geometry.ts";
import type { Random } from "../random.ts";

const TARGET_AREA = { left: 80, right: 880, top: 120, bottom: 480 };

export function randomTargetPosition(random: Random): Point {
  return {
    x: random.between(TARGET_AREA.left, TARGET_AREA.right),
    y: random.between(TARGET_AREA.top, TARGET_AREA.bottom),
  };
}

export function aimPoint(position: Point, effects: Effects): Point {
  return effects.has("confused") ? mirroredHorizontally(position) : position;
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
