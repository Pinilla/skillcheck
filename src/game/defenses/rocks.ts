import { ARENA } from "../arena.ts";
import { clamp } from "../geometry.ts";
import { createRandom } from "../random.ts";
import {
  byFierceness,
  easeOf,
  movesOf,
  paceOf,
  type DefenseGame,
  type DefenseMove,
  type DefenseSetup,
  type MovesByDefender,
  type Verdict,
} from "./defense.ts";

export type FallingRock = { atMs: number; x: number };

export type RocksLayout = {
  holderIds: readonly string[];
  rocks: FallingRock[];
  fallMs: number;
  margin: number;
};

export type Blanket = { left: number; right: number };

const FIRST_ROCK_MS = 500;
const FALL_MS = 1700;
const ROCK_EVERY_MS = 850;
const ROCKS = { calm: 12, fierce: 15 };
const TWIN_EVERY = 4;
const TWIN_GAP = 185;
const TWIN_DELAY_MS = 120;
const MAX_STRIDE = 250;
const EDGE = 130;
const MARGIN = 26;
const DAMAGE = 8;

const START_HALF_WIDTH = 100;
const SHORTEST = 90;
const LONGEST = 320;
const STRETCH = 60;
const WALL = 65;
const RUN_PER_MS = 0.42;

export const ROCKS_FALL: DefenseGame<RocksLayout> = {
  layout: rocksLayout,
  durationMs(layout) {
    return Math.max(...layout.rocks.map(({ atMs }) => atMs)) + layout.fallMs + 500;
  },
  judge(layout, moves, untilMs) {
    return layout.rocks.flatMap((rock, beat) => {
      const atMs = rock.atMs + layout.fallMs;
      return atMs > untilMs ? [] : judgeRock(layout, moves, rock, beat, atMs);
    });
  },
};

export function rocksLayout(setup: DefenseSetup): RocksLayout {
  const random = createRandom(setup.seed);
  const pace = paceOf(setup);
  const rocks: FallingRock[] = [];
  let atMs = FIRST_ROCK_MS;
  let x = ARENA.width / 2;
  for (let index = 0; index < byFierceness(setup, ROCKS); index++) {
    x = insideEdges(x + random.between(-MAX_STRIDE, MAX_STRIDE));
    rocks.push({ atMs, x });
    if (index % TWIN_EVERY === TWIN_EVERY - 1) {
      const side = x + TWIN_GAP > ARENA.width - EDGE ? -1 : 1;
      rocks.push({ atMs: atMs + TWIN_DELAY_MS, x: x + TWIN_GAP * side });
    }
    atMs += ROCK_EVERY_MS * pace;
  }
  return {
    holderIds: setup.defenderIds,
    rocks,
    fallMs: FALL_MS * pace,
    margin: MARGIN * Math.max(...setup.defenderIds.map((id) => easeOf(setup, id))),
  };
}

export function blanketAt(layout: RocksLayout, moves: MovesByDefender, nowMs: number): Blanket {
  const [leftId, rightId] = layout.holderIds;
  if (rightId === undefined) {
    const middle = positionAt(movesOf(moves, leftId ?? ""), nowMs, ARENA.width / 2);
    return { left: middle - START_HALF_WIDTH, right: middle + START_HALF_WIDTH };
  }
  return {
    left: positionAt(movesOf(moves, leftId ?? ""), nowMs, startOf(-1)),
    right: positionAt(movesOf(moves, rightId), nowMs, startOf(1)),
  };
}

export function startingX(layout: RocksLayout, holderId: string): number {
  if (layout.holderIds.length === 1) {
    return ARENA.width / 2;
  }
  return startOf(layout.holderIds[0] === holderId ? -1 : 1);
}

export function walkWithBlanket(
  x: number,
  partnerX: number | undefined,
  direction: number,
  elapsedMs: number,
): number {
  const stride = RUN_PER_MS * elapsedMs;
  if (partnerX === undefined) {
    return keptInside(x + direction * stride, WALL + START_HALF_WIDTH);
  }
  const outward = x < partnerX ? -1 : 1;
  const gap = Math.abs(partnerX - x);
  if (gap > LONGEST && direction !== outward) {
    const inward = direction === 0 ? Math.min(stride, gap - LONGEST) : stride;
    return keptInside(x - outward * inward, WALL);
  }
  const effort = direction === outward && gap > LONGEST ? 1 - (gap - LONGEST) / STRETCH : 1;
  const wanted = x + direction * stride * Math.max(0, effort);
  const nearest = partnerX + outward * SHORTEST;
  return keptInside(outward < 0 ? Math.min(wanted, nearest) : Math.max(wanted, nearest), WALL);
}

function judgeRock(
  layout: RocksLayout,
  moves: MovesByDefender,
  rock: FallingRock,
  beat: number,
  atMs: number,
): Verdict[] {
  const { left, right } = blanketAt(layout, moves, atMs);
  const caught = rock.x > left - layout.margin && rock.x < right + layout.margin;
  return layout.holderIds.map((defenderId) => ({
    defenderId,
    atMs,
    beat,
    tone: caught ? "good" : "hit",
    text: caught ? "Boing!" : "Bonk!",
    damage: caught ? 0 : DAMAGE,
  }));
}

function positionAt(moves: readonly DefenseMove[], nowMs: number, startX: number): number {
  let before = { atMs: 0, x: startX };
  for (const move of moves) {
    if (move.kind !== "steer") {
      continue;
    }
    if (move.atMs > nowMs) {
      const along = (nowMs - before.atMs) / (move.atMs - before.atMs);
      return before.x + (move.x - before.x) * along;
    }
    before = move;
  }
  return before.x;
}

function startOf(side: number): number {
  return ARENA.width / 2 + START_HALF_WIDTH * side;
}

function insideEdges(x: number): number {
  return keptInside(x, EDGE);
}

function keptInside(x: number, margin: number): number {
  return clamp(x, margin, ARENA.width - margin);
}
