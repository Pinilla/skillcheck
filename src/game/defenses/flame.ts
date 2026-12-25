import { ARENA } from "../arena.ts";
import { clampToUnit } from "../geometry.ts";
import { createRandom, type Random } from "../random.ts";
import {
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

export type Burst = { atMs: number; endMs: number; lanes: number[] };

export type FlameBlocker = { id: string; x: number; ease: number };

export type FlameLayout = {
  blockers: FlameBlocker[];
  bursts: Burst[];
};

export type Bracing = { breath: number; blocking: boolean };

const TICK_MS = 1000 / 60;
const FIRST_BURST_MS = 1000;
const LANE_GAP = 215;
const BURN_MS = 400;
const BREATH_USE_PER_MS = 0.5 / 1000;
const BREATH_REST_PER_MS = 0.7 / 1000;
const BREATH_TO_START = 0.15;
const BURSTS = { calm: 8, fierce: 9 };
const FIERCE_WALL = 3;
const REST_MS = { afterBurst: 400, afterWall: 700, alone: 1300 };
const DAMAGE = 10;

export const FLAME: DefenseGame<FlameLayout> = {
  layout: flameLayout,
  durationMs(layout) {
    return Math.max(...layout.bursts.map(({ endMs }) => endMs)) + 500;
  },
  judge(layout, moves, untilMs) {
    return layout.blockers
      .flatMap((_, lane) => simulateBlocker(layout, lane, moves, untilMs).verdicts)
      .toSorted(byTime);
  },
};

export function flameLayout(setup: DefenseSetup): FlameLayout {
  const random = createRandom(setup.seed);
  const pace = paceOf(setup);
  const lanes = setup.defenderIds.length;
  const total = setup.fierce ? BURSTS.fierce : BURSTS.calm;
  const bursts: Burst[] = [];
  let atMs = FIRST_BURST_MS;
  let lane = Math.floor(random.next() * lanes);
  for (let index = 0; index < total; index++) {
    const everyone = index === total - 1 || (setup.fierce && index === FIERCE_WALL);
    const endMs = atMs + random.between(750, 1250) * pace;
    bursts.push({ atMs, endMs, lanes: everyone ? allLanes(lanes) : [lane] });
    atMs = endMs + restAfter(everyone, lanes) * pace;
    lane = anotherLane(random, lane, lanes);
  }
  return { bursts, blockers: placeBlockers(setup) };
}

export function currentBurst(layout: FlameLayout, nowMs: number): Burst | undefined {
  return layout.bursts.find(({ atMs, endMs }) => nowMs >= atMs && nowMs < endMs);
}

export function comingBurst(
  layout: FlameLayout,
  nowMs: number,
  noticeMs: number,
): Burst | undefined {
  return layout.bursts.find(({ atMs }) => nowMs < atMs && atMs - nowMs < noticeMs);
}

export function bracingAt(
  layout: FlameLayout,
  lane: number,
  moves: MovesByDefender,
  nowMs: number,
): Bracing {
  return simulateBlocker(layout, lane, moves, nowMs).bracing;
}

function simulateBlocker(
  layout: FlameLayout,
  lane: number,
  moves: MovesByDefender,
  untilMs: number,
): { bracing: Bracing; verdicts: Verdict[] } {
  const blocker = layout.blockers[lane];
  const verdicts: Verdict[] = [];
  const bracing: Bracing = { breath: 1, blocking: false };
  if (blocker === undefined) {
    return { bracing, verdicts };
  }
  const own = movesOf(moves, blocker.id);
  const lastMs = Math.min(untilMs, FLAME.durationMs(layout));
  let burntMs = 0;
  for (let nowMs = 0; nowMs <= lastMs; nowMs += TICK_MS) {
    brace(bracing, isHolding(own, nowMs), blocker.ease);
    const burst = currentBurst(layout, nowMs);
    if (burst?.lanes.includes(lane) !== true || bracing.blocking) {
      continue;
    }
    burntMs += TICK_MS;
    if (burntMs > BURN_MS * blocker.ease) {
      burntMs = 0;
      verdicts.push({
        defenderId: blocker.id,
        atMs: nowMs,
        tone: "hit",
        text: "Hot!",
        damage: DAMAGE,
        beat: verdicts.length,
      });
    }
  }
  return { bracing, verdicts };
}

function brace(bracing: Bracing, holding: boolean, ease: number) {
  bracing.blocking = holding && bracing.breath > (bracing.blocking ? 0 : BREATH_TO_START);
  const change = bracing.blocking ? -BREATH_USE_PER_MS / ease : BREATH_REST_PER_MS;
  bracing.breath = clampToUnit(bracing.breath + change * TICK_MS);
}

function isHolding(moves: readonly DefenseMove[], nowMs: number): boolean {
  return moves.findLast(({ atMs }) => atMs <= nowMs)?.kind === "press";
}

function placeBlockers(setup: DefenseSetup): FlameBlocker[] {
  const first = ARENA.width / 2 - (LANE_GAP * (setup.defenderIds.length - 1)) / 2;
  return setup.defenderIds.map((id, lane) => ({
    id,
    x: first + LANE_GAP * lane,
    ease: easeOf(setup, id),
  }));
}

function restAfter(everyone: boolean, lanes: number): number {
  if (lanes === 1) {
    return REST_MS.alone;
  }
  return everyone ? REST_MS.afterWall : REST_MS.afterBurst;
}

function allLanes(count: number): number[] {
  return Array.from({ length: count }, (_, lane) => lane);
}

function anotherLane(random: Random, lane: number, lanes: number): number {
  if (lanes === 1) {
    return 0;
  }
  return (lane + 1 + Math.floor(random.next() * (lanes - 1))) % lanes;
}
