import { ARENA } from "../arena.ts";
import { distanceBetween, interpolate, type Point } from "../geometry.ts";
import { createRandom, type Random } from "../random.ts";
import {
  DEFENSE_FLOOR,
  byFierceness,
  byTime,
  easeOf,
  movesOf,
  paceOf,
  pressesUntil,
  standInRow,
  type DefenseGame,
  type DefenseSetup,
  type MovesByDefender,
  type StandingDefender,
  type Verdict,
} from "./defense.ts";

export type FlyingImp = {
  atMs: number;
  flightMs: number;
  from: Point;
  target: number;
  wobble: number;
};

export type ImpHunter = StandingDefender & { reach: number; light: number };

export type ImpsLayout = {
  hunters: ImpHunter[];
  imps: FlyingImp[];
  swapAtMs: number;
};

export type Roles = { swatter: ImpHunter; bearer: ImpHunter };

export type ImpFate = { swattedAtMs: number } | { landedAtMs: number } | undefined;

type Swing = { atMs: number; at: Point; swatter: ImpHunter };

const FIRST_IMP_MS = 700;
const FLIGHT_MS = 2500;
const IMP_EVERY_MS = 740;
const IMPS_PER_HALF = { calm: 6, fierce: 7 };
const SWAP_PAUSE_MS = 200;
const REACH = 50;
const LIGHT = 125;
const FIRST_LIGHT: Point = { x: ARENA.width / 2, y: 230 };
const MISS_STUN_MS = 300;
const HUNTER_GAP = 460;
const WOBBLE_TURNS = 3;
const DAMAGE = 8;

export const IMPS_DIVE: DefenseGame<ImpsLayout> = {
  layout: impsLayout,
  durationMs(layout) {
    return lastLandingMs(layout.imps) + 500;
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
  const half = byFierceness(setup, IMPS_PER_HALF);
  const pace = paceOf(setup);
  const targets = setup.defenderIds.length;
  const firstHalf = waveOfImps(random, half, FIRST_IMP_MS, pace, targets);
  const swapAtMs = lastLandingMs(firstHalf) + SWAP_PAUSE_MS;
  const secondHalf = waveOfImps(random, half, swapAtMs + FIRST_IMP_MS, pace, targets);
  const hunters = standInRow(setup, HUNTER_GAP).map((place) => ({
    ...place,
    reach: REACH * easeOf(setup, place.id),
    light: LIGHT * easeOf(setup, place.id),
  }));
  return { imps: [...firstHalf, ...secondHalf], hunters, swapAtMs };
}

export function rolesAt({ hunters, swapAtMs }: ImpsLayout, nowMs: number): Roles | undefined {
  const [first] = hunters;
  const second = hunters.at(-1);
  if (first === undefined || second === undefined) {
    return undefined;
  }
  return nowMs < swapAtMs ? { swatter: first, bearer: second } : { swatter: second, bearer: first };
}

export function lightAt(layout: ImpsLayout, moves: MovesByDefender, nowMs: number): Point {
  const bearerId = rolesAt(layout, nowMs)?.bearer.id ?? "";
  const last = movesOf(moves, bearerId).findLast(
    ({ kind, atMs }) => kind === "aim" && atMs <= nowMs,
  );
  return last?.kind === "aim" ? last.at : FIRST_LIGHT;
}

export function impPosition(layout: ImpsLayout, imp: FlyingImp, nowMs: number): Point {
  const along = Math.max(0, (nowMs - imp.atMs) / imp.flightMs);
  const target = layout.hunters[imp.target];
  const goal = { x: target?.x ?? ARENA.width / 2, y: DEFENSE_FLOOR - 50 };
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

function waveOfImps(
  random: Random,
  count: number,
  firstAtMs: number,
  pace: number,
  targets: number,
): FlyingImp[] {
  const firstTarget = Math.floor(random.next() * targets);
  return Array.from({ length: count }, (_, index) => ({
    atMs: firstAtMs + index * IMP_EVERY_MS * pace,
    flightMs: FLIGHT_MS * pace,
    from: entryPoint(random),
    target: (firstTarget + index) % targets,
    wobble: random.between(25, 60),
  }));
}

function lastLandingMs(imps: readonly FlyingImp[]): number {
  return Math.max(...imps.map(({ atMs, flightMs }) => atMs + flightMs));
}

function swingsOf(layout: ImpsLayout, moves: MovesByDefender, untilMs: number): Swing[] {
  return layout.hunters
    .flatMap((hunter) =>
      pressesUntil(movesOf(moves, hunter.id), untilMs)
        .filter(({ atMs }) => rolesAt(layout, atMs)?.swatter === hunter)
        .map(({ atMs, at }) => ({ atMs, at, swatter: hunter })),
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
    const defenderId = layout.hunters[imp.target]?.id;
    if (swatted.has(beat) || atMs > untilMs || defenderId === undefined) {
      return [];
    }
    return [{ defenderId, atMs, beat, tone: "hit", text: "Scratch!", damage: DAMAGE }];
  });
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
