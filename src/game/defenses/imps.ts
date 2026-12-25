import { ARENA } from "../arena.ts";
import { distanceBetween, interpolate, type Point } from "../geometry.ts";
import { createRandom, type Random } from "../random.ts";
import {
  DEFENSE_FLOOR,
  byTime,
  easeOf,
  movesOf,
  paceOf,
  type DefenseGame,
  type DefenseMove,
  type DefenseSetup,
  type MovesByDefender,
  type Verdict,
} from "./defense.ts";

export type FlyingImp = {
  atMs: number;
  flightMs: number;
  from: Point;
  target: number;
  wobble: number;
};

export type ImpSwatter = { id: string; x: number; reach: number };

export type ImpsLayout = {
  swatters: ImpSwatter[];
  imps: FlyingImp[];
};

export type ImpFate = { swattedAtMs: number } | { landedAtMs: number } | undefined;

type Swing = { atMs: number; at: Point; swatter: ImpSwatter };

const FIRST_IMP_MS = 700;
const FLIGHT_MS = 2300;
const IMP_EVERY_MS = 620;
const IMPS = { calm: 11, fierce: 14 };
const REACH = 46;
const MISS_STUN_MS = 300;
const SWATTER_GAP = 240;
const WOBBLE_TURNS = 3;
const DAMAGE = 10;

export const IMPS_DIVE: DefenseGame<ImpsLayout> = {
  layout: impsLayout,
  durationMs(layout) {
    return Math.max(...layout.imps.map(({ atMs, flightMs }) => atMs + flightMs)) + 500;
  },
  judge(layout, moves, untilMs) {
    const verdicts: Verdict[] = [];
    const swatted = new Set<number>();
    const stunnedUntilMs = new Map<string, number>();
    for (const { atMs, at, swatter } of swingsOf(layout, moves, untilMs)) {
      if (atMs < (stunnedUntilMs.get(swatter.id) ?? 0)) {
        continue;
      }
      const beat = impInReach(layout, swatted, atMs, at, swatter.reach);
      const shared = { defenderId: swatter.id, atMs, damage: 0 };
      if (beat === undefined) {
        stunnedUntilMs.set(swatter.id, atMs + MISS_STUN_MS);
        verdicts.push({ ...shared, beat: -1, tone: "slip", text: "Whiff!" });
        continue;
      }
      swatted.add(beat);
      verdicts.push({ ...shared, beat, tone: "good", text: "Splat!" });
    }
    return [...verdicts, ...landings(layout, swatted, untilMs)].toSorted(byTime);
  },
};

export function impsLayout(setup: DefenseSetup): ImpsLayout {
  const random = createRandom(setup.seed);
  const pace = paceOf(setup);
  const imps = Array.from(
    { length: setup.fierce ? IMPS.fierce : IMPS.calm },
    (_, index): FlyingImp => ({
      atMs: FIRST_IMP_MS + index * IMP_EVERY_MS * pace,
      flightMs: FLIGHT_MS * pace,
      from: entryPoint(random),
      target: index % setup.defenderIds.length,
      wobble: random.between(25, 60),
    }),
  );
  return { imps, swatters: placeSwatters(setup) };
}

export function impPosition(layout: ImpsLayout, imp: FlyingImp, nowMs: number): Point {
  const along = Math.max(0, (nowMs - imp.atMs) / imp.flightMs);
  const swatter = layout.swatters[imp.target];
  const goal = { x: swatter?.x ?? ARENA.width / 2, y: DEFENSE_FLOOR - 50 };
  const straight = interpolate(imp.from, goal, along);
  const sway = Math.sin(along * Math.PI * WOBBLE_TURNS) * imp.wobble;
  return { x: straight.x + sway, y: straight.y + sway * 0.5 };
}

export function impFate(verdicts: readonly Verdict[], beat: number): ImpFate {
  const verdict = verdicts.find((candidate) => candidate.beat === beat);
  if (verdict === undefined) {
    return undefined;
  }
  return verdict.tone === "good" ? { swattedAtMs: verdict.atMs } : { landedAtMs: verdict.atMs };
}

function swingsOf(layout: ImpsLayout, moves: MovesByDefender, untilMs: number): Swing[] {
  return layout.swatters
    .flatMap((swatter) =>
      movesOf(moves, swatter.id)
        .filter((move): move is DefenseMove & { kind: "press" } => move.kind === "press")
        .filter(({ atMs }) => atMs <= untilMs)
        .map(({ atMs, at }) => ({ atMs, at, swatter })),
    )
    .toSorted(byTime);
}

function impInReach(
  layout: ImpsLayout,
  swatted: ReadonlySet<number>,
  atMs: number,
  at: Point,
  reach: number,
): number | undefined {
  let nearest: { beat: number; distance: number } | undefined;
  layout.imps.forEach((imp, beat) => {
    const flying = atMs >= imp.atMs && atMs < imp.atMs + imp.flightMs;
    const distance = distanceBetween(impPosition(layout, imp, atMs), at);
    if (!flying || swatted.has(beat) || distance > reach) {
      return;
    }
    if (nearest === undefined || distance < nearest.distance) {
      nearest = { beat, distance };
    }
  });
  return nearest?.beat;
}

function landings(layout: ImpsLayout, swatted: ReadonlySet<number>, untilMs: number): Verdict[] {
  return layout.imps.flatMap((imp, beat): Verdict[] => {
    const atMs = imp.atMs + imp.flightMs;
    const defenderId = layout.swatters[imp.target]?.id;
    if (swatted.has(beat) || atMs > untilMs || defenderId === undefined) {
      return [];
    }
    return [{ defenderId, atMs, beat, tone: "hit", text: "Scratch!", damage: DAMAGE }];
  });
}

function placeSwatters(setup: DefenseSetup): ImpSwatter[] {
  const first = ARENA.width / 2 - (SWATTER_GAP * (setup.defenderIds.length - 1)) / 2;
  return setup.defenderIds.map((id, index) => ({
    id,
    x: first + SWATTER_GAP * index,
    reach: REACH * easeOf(setup, id),
  }));
}

function entryPoint(random: Random): Point {
  const side = random.next();
  if (side < 0.35) {
    return { x: -40, y: random.between(80, 300) };
  }
  if (side < 0.7) {
    return { x: ARENA.width + 40, y: random.between(80, 300) };
  }
  return { x: random.between(120, ARENA.width - 120), y: -40 };
}
