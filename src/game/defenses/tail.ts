import { ARENA } from "../arena.ts";
import { createRandom } from "../random.ts";
import {
  byFierceness,
  easeOf,
  easiestOf,
  movesOf,
  paceOf,
  pressesUntil,
  standInRow,
  type DefenseGame,
  type DefenseMove,
  type DefenseSetup,
  type MovesByDefender,
  type StandingDefender,
  type Verdict,
} from "./defense.ts";

export type Sweep = { atMs: number; travelMs: number; fromLeft: boolean };

export type TailJumper = StandingDefender & { slackMs: number };

export type TailLayout = {
  jumpers: TailJumper[];
  sweeps: Sweep[];
  togetherMs: number;
};

export type TailPosition = {
  beat: number;
  x: number;
  fromLeft: boolean;
  waiting: boolean;
};

type Attempt = { jumper: TailJumper; jumpedAtMs: number | undefined };

export const JUMP_MS = 550;

const JUMP_HEIGHT = 105;
const OVERSHOOT = 100;
const TAIL_TRACK = ARENA.width + OVERSHOOT * 2;
const JUMPER_GAP = 128;
const FIRST_SWEEP_MS = 900;
const WARNING_MS = 450;
const SLACK_MS = 60;
const TOGETHER_MS = 220;
const SWEEPS = { calm: 8, fierce: 10 };
const SLOWEST_SWEEP_MS = 1150;
const FASTER_EACH_SWEEP_MS = 45;
const DAMAGE = { alone: 10, together: 5 };

export const TAIL: DefenseGame<TailLayout> = {
  layout: tailLayout,
  durationMs(layout) {
    return Math.max(...layout.sweeps.map(({ atMs, travelMs }) => atMs + travelMs)) + 300;
  },
  judge(layout, moves, untilMs) {
    return layout.sweeps.flatMap((sweep, beat) => {
      const atMs = Math.max(...layout.jumpers.map(({ x }) => tailArrivalMs(sweep, x)));
      return atMs > untilMs ? [] : judgeSweep(layout, sweep, moves, { atMs, beat });
    });
  },
};

export function tailLayout(setup: DefenseSetup): TailLayout {
  const random = createRandom(setup.seed);
  const pace = paceOf(setup);
  const sweeps: Sweep[] = [];
  let atMs = FIRST_SWEEP_MS;
  for (let index = 0; index < byFierceness(setup, SWEEPS); index++) {
    const steadyMs = SLOWEST_SWEEP_MS - index * FASTER_EACH_SWEEP_MS;
    const travelMs = (steadyMs + random.between(-175, 175)) * pace;
    sweeps.push({ atMs, travelMs, fromLeft: random.next() < 0.5 });
    atMs += travelMs + random.between(120, 470);
  }
  const jumpers = standInRow(setup, JUMPER_GAP).map((place) => ({
    ...place,
    slackMs: SLACK_MS / easeOf(setup, place.id),
  }));
  return { sweeps, jumpers, togetherMs: TOGETHER_MS * easiestOf(setup) };
}

export function acceptedJumps(moves: readonly DefenseMove[], untilMs: number): number[] {
  const jumps: number[] = [];
  for (const { atMs } of pressesUntil(moves, untilMs)) {
    const last = jumps.at(-1);
    if (last === undefined || atMs - last > JUMP_MS) {
      jumps.push(atMs);
    }
  }
  return jumps;
}

export function jumpHeight(moves: readonly DefenseMove[], nowMs: number): number {
  const jumpedAtMs = acceptedJumps(moves, nowMs).at(-1);
  if (jumpedAtMs === undefined || nowMs - jumpedAtMs >= JUMP_MS) {
    return 0;
  }
  return Math.sin(((nowMs - jumpedAtMs) / JUMP_MS) * Math.PI) * JUMP_HEIGHT;
}

export function tailPosition(layout: TailLayout, nowMs: number): TailPosition | undefined {
  const beat = layout.sweeps.findIndex(
    ({ atMs, travelMs }) => nowMs >= atMs - WARNING_MS && nowMs <= atMs + travelMs,
  );
  const sweep = layout.sweeps[beat];
  if (sweep === undefined) {
    return undefined;
  }
  const along = Math.max(0, (nowMs - sweep.atMs) / sweep.travelMs);
  return {
    beat,
    x: -OVERSHOOT + TAIL_TRACK * (sweep.fromLeft ? along : 1 - along),
    fromLeft: sweep.fromLeft,
    waiting: nowMs < sweep.atMs,
  };
}

export function tailArrivalMs(sweep: Sweep, x: number): number {
  const along = (x + OVERSHOOT) / TAIL_TRACK;
  return sweep.atMs + sweep.travelMs * (sweep.fromLeft ? along : 1 - along);
}

function judgeSweep(
  layout: TailLayout,
  sweep: Sweep,
  moves: MovesByDefender,
  when: { atMs: number; beat: number },
): Verdict[] {
  const attempts = layout.jumpers.map((jumper) => ({
    jumper,
    jumpedAtMs: clearingJump(jumper, sweep, movesOf(moves, jumper.id)),
  }));
  const cleared = attempts.every(({ jumpedAtMs }) => jumpedAtMs !== undefined);
  const together = cleared && spreadOf(attempts) <= layout.togetherMs;
  const damage = attempts.length === 1 ? DAMAGE.alone : DAMAGE.together;
  return attempts.map((attempt): Verdict => {
    const shared = { ...when, defenderId: attempt.jumper.id };
    return together
      ? { ...shared, tone: "good", text: "Hop!", damage: 0 }
      : { ...shared, tone: "hit", text: tripText(attempt, cleared), damage };
  });
}

function clearingJump(
  jumper: TailJumper,
  sweep: Sweep,
  moves: readonly DefenseMove[],
): number | undefined {
  const arrivalMs = tailArrivalMs(sweep, jumper.x);
  return acceptedJumps(moves, arrivalMs).find((jumpedAtMs) => {
    const airborneMs = arrivalMs - jumpedAtMs;
    return airborneMs > jumper.slackMs && airborneMs < JUMP_MS - jumper.slackMs;
  });
}

function spreadOf(attempts: readonly Attempt[]): number {
  const jumps = attempts.flatMap(({ jumpedAtMs }) => jumpedAtMs ?? []);
  return Math.max(...jumps) - Math.min(...jumps);
}

function tripText({ jumpedAtMs }: Attempt, everyoneCleared: boolean): string {
  if (everyoneCleared) {
    return "Not together!";
  }
  return jumpedAtMs === undefined ? "Oof!" : "Pulled down!";
}
