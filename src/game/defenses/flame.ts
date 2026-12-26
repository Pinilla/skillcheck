import { clampToUnit } from "../geometry.ts";
import { createRandom, type Random } from "../random.ts";
import {
  byFierceness,
  byTime,
  easeOf,
  movesOf,
  paceOf,
  standInRow,
  type DefenseGame,
  type DefenseMove,
  type DefenseSetup,
  type MovesByDefender,
  type StandingDefender,
  type Verdict,
} from "./defense.ts";

export type Burst = { atMs: number; endMs: number; lane: number };

export type FlameBlocker = StandingDefender & { ease: number };

export type FlameLayout = {
  blockers: FlameBlocker[];
  bursts: Burst[];
  firstHolder: number;
};

export type Shield = { from: number; to: number; thrownAtMs: number; landsAtMs: number };

export type Bracing = { breath: number; blocking: boolean };

export type FlameState = { shield: Shield; bracings: Bracing[]; verdicts: Verdict[] };

export type Catchers = { left: number; right: number };

type Throw = { atMs: number; from: number; to: number };

const TICK_MS = 1000 / 60;
const FIRST_BURST_MS = 1500;
const LANE_GAP = 215;
const FLIGHT_MS = 300;
const BURN_MS = 400;
const BREATH_USE_PER_MS = 0.5 / 1000;
const BREATH_REST_PER_MS = 0.7 / 1000;
const BREATH_TO_START = 0.15;
const BURSTS = { calm: 7, fierce: 8 };
const REST_MS = { alone: 1000, together: 700 };
const DAMAGE = 10;
const HITS_IN_A_BURST = 10;

export const FLAME: DefenseGame<FlameLayout> = {
  layout: flameLayout,
  durationMs(layout) {
    return Math.max(...layout.bursts.map(({ endMs }) => endMs)) + 500;
  },
  judge: (layout, moves, untilMs) => flameAt(layout, moves, untilMs).verdicts,
};

export function flameLayout(setup: DefenseSetup): FlameLayout {
  const random = createRandom(setup.seed);
  const pace = paceOf(setup);
  const lanes = setup.defenderIds.length;
  const restMs = (lanes === 1 ? REST_MS.alone : REST_MS.together) * pace;
  const firstHolder = Math.floor(random.next() * lanes);
  const bursts: Burst[] = [];
  let atMs = FIRST_BURST_MS;
  let lane = firstHolder;
  for (let index = 0; index < byFierceness(setup, BURSTS); index++) {
    lane = anotherLane(random, lane, lanes);
    const endMs = atMs + random.between(750, 1250) * pace;
    bursts.push({ atMs, endMs, lane });
    atMs = endMs + restMs;
  }
  const blockers = standInRow(setup, LANE_GAP).map((place) => ({
    ...place,
    ease: easeOf(setup, place.id),
  }));
  return { bursts, blockers, firstHolder };
}

export function currentBurst(layout: FlameLayout, nowMs: number): Burst | undefined {
  return layout.bursts.find(({ atMs, endMs }) => nowMs >= atMs && nowMs < endMs);
}

export function nextBurst(layout: FlameLayout, nowMs: number): Burst | undefined {
  return layout.bursts.find(({ atMs }) => nowMs < atMs);
}

export function holderAt({ to, landsAtMs }: Shield, nowMs: number): number | undefined {
  return nowMs >= landsAtMs ? to : undefined;
}

export function catchersFor(layout: FlameLayout, thrower: number): Catchers | undefined {
  const others = layout.blockers.map((_, lane) => lane).filter((lane) => lane !== thrower);
  const [left] = others;
  const right = others.at(-1);
  return left === undefined || right === undefined ? undefined : { left, right };
}

export function flameAt(layout: FlameLayout, moves: MovesByDefender, untilMs: number): FlameState {
  const verdicts: Verdict[] = [];
  const throws = throwsIn(layout, moves);
  const bracings = layout.blockers.map((): Bracing => ({ breath: 1, blocking: false }));
  const burntMs = layout.blockers.map(() => 0);
  const lastMs = Math.min(untilMs, FLAME.durationMs(layout));
  let shield: Shield = {
    from: layout.firstHolder,
    to: layout.firstHolder,
    thrownAtMs: 0,
    landsAtMs: 0,
  };
  let beat = 0;
  let hits = 0;

  function throwUntil(nowMs: number) {
    for (let next = throws[0]; next !== undefined && next.atMs <= nowMs; next = throws[0]) {
      throws.shift();
      if (holderAt(shield, next.atMs) === next.from) {
        const landsAtMs = next.atMs + FLIGHT_MS;
        shield = { from: next.from, to: next.to, thrownAtMs: next.atMs, landsAtMs };
      }
    }
  }

  function braceEveryone(nowMs: number) {
    const holder = holderAt(shield, nowMs);
    layout.blockers.forEach(({ id, ease }, lane) => {
      const bracing = bracings[lane];
      if (bracing !== undefined) {
        brace(bracing, lane === holder && isHolding(movesOf(moves, id), nowMs), ease);
      }
    });
  }

  function add(lane: number, verdict: Pick<Verdict, "atMs" | "tone" | "text" | "damage">) {
    const defenderId = layout.blockers[lane]?.id;
    if (defenderId !== undefined) {
      verdicts.push({ ...verdict, defenderId, beat: beat * HITS_IN_A_BURST + hits });
    }
  }

  function burn({ lane }: Burst, nowMs: number) {
    const burnt = (burntMs[lane] ?? 0) + TICK_MS;
    burntMs[lane] = burnt;
    if (burnt > BURN_MS * (layout.blockers[lane]?.ease ?? 1)) {
      burntMs[lane] = 0;
      add(lane, { atMs: nowMs, tone: "hit", text: "Hot!", damage: DAMAGE });
      hits += 1;
    }
  }

  function finishBurst({ lane }: Burst, nowMs: number) {
    if (hits === 0) {
      add(lane, { atMs: nowMs, tone: "good", text: "Blocked!", damage: 0 });
    }
    beat += 1;
    hits = 0;
  }

  for (let nowMs = 0; nowMs <= lastMs; nowMs += TICK_MS) {
    throwUntil(nowMs);
    braceEveryone(nowMs);
    const burst = layout.bursts[beat];
    if (burst === undefined || nowMs < burst.atMs) {
      continue;
    }
    if (nowMs >= burst.endMs) {
      finishBurst(burst, nowMs);
    } else if (bracings[burst.lane]?.blocking !== true) {
      burn(burst, nowMs);
    }
  }
  return { shield, bracings, verdicts };
}

function throwsIn(layout: FlameLayout, moves: MovesByDefender): Throw[] {
  return layout.blockers
    .flatMap(({ id }, from) =>
      movesOf(moves, id).flatMap((move) => {
        const to = move.kind === "throw" ? laneOf(layout, move.toId) : -1;
        return to < 0 || to === from ? [] : [{ atMs: move.atMs, from, to }];
      }),
    )
    .toSorted(byTime);
}

function laneOf({ blockers }: FlameLayout, defenderId: string): number {
  return blockers.findIndex(({ id }) => id === defenderId);
}

function brace(bracing: Bracing, holding: boolean, ease: number) {
  bracing.blocking = holding && bracing.breath > (bracing.blocking ? 0 : BREATH_TO_START);
  const change = bracing.blocking ? -BREATH_USE_PER_MS / ease : BREATH_REST_PER_MS;
  bracing.breath = clampToUnit(bracing.breath + change * TICK_MS);
}

function isHolding(moves: readonly DefenseMove[], nowMs: number): boolean {
  const last = moves.findLast(
    ({ kind, atMs }) => atMs <= nowMs && (kind === "press" || kind === "release"),
  );
  return last?.kind === "press";
}

function anotherLane(random: Random, lane: number, lanes: number): number {
  if (lanes === 1) {
    return 0;
  }
  return (lane + 1 + Math.floor(random.next() * (lanes - 1))) % lanes;
}
