import type { Effects } from "../effects.ts";
import { clampToUnit, type Point } from "../geometry.ts";
import { createRandom, type Random } from "../random.ts";
import {
  createScoringLog,
  failure,
  success,
  toEfficiency,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
  type ScoringEvent,
} from "./minigame.ts";
import { pickOne, shuffled } from "./typing.ts";

export type PopKind = "mole" | "helmet" | "bomb" | "bunny";

export type WhackSettings = {
  moles: number;
  helmets: number;
  bombs: number;
  bunnies: number;
  leadInMs: number;
  popEveryMs: number;
  upMs: number;
  quickMs: number;
};

export type HoleKey = {
  digit: string;
  letter: string;
};

export type Pop = {
  kind: PopKind;
  hole: number;
  riseAtMs: number;
};

export type WhackLayout = {
  pops: Pop[];
  upMs: number;
  holeKeys: readonly HoleKey[];
  endMs: number;
};

export type PopStatus = "waiting" | "up" | "whacked" | "gone";

export type PopState = {
  status: PopStatus;
  helmetOff: boolean;
  msSinceRise: number;
  msSinceEnd: number | undefined;
};

export type WhackState = {
  phase: "whacking" | "finished";
  layout: WhackLayout;
  pops: readonly PopState[];
  msSinceWhackByHole: readonly (number | undefined)[];
  msSinceStart: number;
  efficiency: number;
  events: readonly ScoringEvent[];
};

type PopKindRule = {
  whacksNeeded: number;
  penalty: number;
  text: string;
};

type PopProgress = {
  whacks: number;
  quick: boolean;
  ending: "whacked" | "gone" | undefined;
  endedAtMs: number | undefined;
};

export const HOLE_COLUMNS_X = [300, 480, 660] as const;
export const HOLE_ROWS_Y = [200, 335, 470] as const;

const KEY_ROWS: readonly (readonly HoleKey[])[] = [
  [
    { digit: "7", letter: "q" },
    { digit: "8", letter: "w" },
    { digit: "9", letter: "e" },
  ],
  [
    { digit: "4", letter: "a" },
    { digit: "5", letter: "s" },
    { digit: "6", letter: "d" },
  ],
  [
    { digit: "1", letter: "z" },
    { digit: "2", letter: "x" },
    { digit: "3", letter: "c" },
  ],
];

const POP_KIND_RULES: Record<PopKind, PopKindRule> = {
  mole: { whacksNeeded: 1, penalty: 0, text: "Bonk" },
  helmet: { whacksNeeded: 2, penalty: 0, text: "Bonk" },
  bomb: { whacksNeeded: 1, penalty: 0.15, text: "Boom" },
  bunny: { whacksNeeded: 1, penalty: 0.1, text: "Bunny!" },
};
const WHIFF_PENALTY = 0.03;
const SLOW_VALUE = 0.6;
const RISE_JITTER = 0.4;
const RISE_MS = 240;
const SINK_MS = 240;
const HOLE_REST_MS = 150;
const HOLE_GAP_X = HOLE_COLUMNS_X[1] - HOLE_COLUMNS_X[0];

export function whackLayout(settings: WhackSettings, seed: number, effects: Effects): WhackLayout {
  const random = createRandom(seed);
  const pops = placedPops(settings, random);
  const lastRiseMs = pops[pops.length - 1]?.riseAtMs ?? settings.leadInMs;
  return {
    pops,
    upMs: settings.upMs,
    holeKeys: (effects.has("confused") ? [...KEY_ROWS].reverse() : KEY_ROWS).flat(),
    endMs: lastRiseMs + settings.upMs,
  };
}

export function holeCenter(hole: number): Point {
  return {
    x: HOLE_COLUMNS_X[hole % 3] ?? HOLE_COLUMNS_X[0],
    y: HOLE_ROWS_Y[Math.floor(hole / 3)] ?? HOLE_ROWS_Y[0],
  };
}

export function isDecoy(kind: PopKind): boolean {
  return POP_KIND_RULES[kind].penalty > 0;
}

export function risenShare(pop: PopState, upMs: number): number {
  const msOut = pop.msSinceRise - (pop.msSinceEnd ?? 0);
  return clampToUnit(Math.min(msOut / RISE_MS, (upMs - msOut) / SINK_MS));
}

export function createWhack(
  settings: WhackSettings,
  seed: number,
  effects: Effects,
  startMs: number,
): Minigame<WhackState> {
  const layout = whackLayout(settings, seed, effects);
  const progress: PopProgress[] = layout.pops.map(newProgress);
  const lastWhackByHole: (number | undefined)[] = layout.holeKeys.map(() => undefined);
  const targetCount = layout.pops.filter((pop) => !isDecoy(pop.kind)).length;
  const scoring = createScoringLog();
  let penalties = 0;
  let decoysHit = 0;
  let latestMs = startMs;
  let result: MinigameResult | undefined;

  function input(event: MinigameInput) {
    if (result !== undefined || event.kind !== "key") {
      return;
    }
    advanceTo(event.atMs);
    const hole = holeForKey(layout, event.key);
    if (hole === undefined || result !== undefined) {
      return;
    }
    lastWhackByHole[hole] = event.atMs;
    whackHole(hole, event.atMs);
    finishIfDone(event.atMs);
  }

  function whackHole(hole: number, atMs: number) {
    const index = popUpIn(hole, atMs);
    const pop = index === undefined ? undefined : layout.pops[index];
    const own = index === undefined ? undefined : progress[index];
    if (pop === undefined || own === undefined) {
      penalize(WHIFF_PENALTY, "Whiff", hole, atMs);
      return;
    }
    const rule = POP_KIND_RULES[pop.kind];
    if (own.whacks === 0) {
      own.quick = atMs - startMs - pop.riseAtMs <= settings.quickMs;
    }
    own.whacks += 1;
    if (own.whacks < rule.whacksNeeded) {
      scoring.add(atMs, "Clang", "neutral", scorePoint(hole));
      return;
    }
    end(own, "whacked", atMs);
    if (isDecoy(pop.kind)) {
      decoysHit += 1;
      penalize(rule.penalty, rule.text, hole, atMs);
      return;
    }
    const text = own.quick ? rule.text : `Slow ${rule.text.toLowerCase()}`;
    scoring.add(atMs, text, own.quick ? "gain" : "neutral", scorePoint(hole));
  }

  function penalize(penalty: number, text: string, hole: number, atMs: number) {
    penalties += penalty;
    scoring.add(atMs, `-${toEfficiency(penalty)} ${text}`, "loss", scorePoint(hole));
  }

  function popUpIn(hole: number, atMs: number): number | undefined {
    const index = layout.pops.findIndex(
      (pop, popIndex) => pop.hole === hole && statusOf(popIndex, atMs) === "up",
    );
    return index < 0 ? undefined : index;
  }

  function statusOf(index: number, atMs: number): PopStatus {
    const ending = progress[index]?.ending;
    if (ending !== undefined) {
      return ending;
    }
    return atMs - startMs >= (layout.pops[index]?.riseAtMs ?? Infinity) ? "up" : "waiting";
  }

  function duckPastMoles(nowMs: number) {
    layout.pops.forEach((pop, index) => {
      const own = progress[index];
      const duckAtMs = startMs + pop.riseAtMs + layout.upMs;
      if (own === undefined || own.ending !== undefined || nowMs < duckAtMs) {
        return;
      }
      end(own, "gone", duckAtMs);
      if (!isDecoy(pop.kind)) {
        scoring.add(nowMs, "Got away", "loss", scorePoint(pop.hole));
      }
    });
  }

  function finishIfDone(nowMs: number) {
    if (result !== undefined || progress.some((own) => own.ending === undefined)) {
      return;
    }
    const bonked = countBonked();
    if (bonked === 0) {
      result = failure("Hit no moles.");
      return;
    }
    const finalScore = score();
    scoring.add(nowMs, `Efficiency ${toEfficiency(finalScore)}`, "gain");
    result = success(finalScore, `Bonked ${bonked} of ${targetCount} moles${decoyText()}.`);
  }

  function decoyText(): string {
    if (decoysHit === 0) {
      return "";
    }
    return ` and ${decoysHit} ${decoysHit === 1 ? "decoy" : "decoys"}`;
  }

  function countBonked(): number {
    return layout.pops.filter(
      (pop, index) => !isDecoy(pop.kind) && progress[index]?.ending === "whacked",
    ).length;
  }

  function score(): number {
    const values = layout.pops.map((pop, index) => valueOf(pop, progress[index]));
    const total = values.reduce((sum, value) => sum + value, 0);
    return clampToUnit(total / targetCount - penalties);
  }

  function advanceTo(nowMs: number) {
    latestMs = Math.max(latestMs, nowMs);
    if (result === undefined) {
      duckPastMoles(nowMs);
      finishIfDone(nowMs);
    }
  }

  function popState(index: number): PopState {
    const own = progress[index];
    return {
      status: statusOf(index, latestMs),
      helmetOff: layout.pops[index]?.kind === "helmet" && (own?.whacks ?? 0) > 0,
      msSinceRise: latestMs - startMs - (layout.pops[index]?.riseAtMs ?? 0),
      msSinceEnd: own?.endedAtMs === undefined ? undefined : latestMs - own.endedAtMs,
    };
  }

  return {
    input,
    advanceTo,
    state: () => ({
      phase: result === undefined ? "whacking" : "finished",
      layout,
      pops: layout.pops.map((_, index) => popState(index)),
      msSinceWhackByHole: lastWhackByHole.map((atMs) =>
        atMs === undefined ? undefined : latestMs - atMs,
      ),
      msSinceStart: latestMs - startMs,
      efficiency: toEfficiency(result?.score ?? score()),
      events: scoring.events(),
    }),
    result: () => result,
  };
}

function newProgress(): PopProgress {
  return { whacks: 0, quick: false, ending: undefined, endedAtMs: undefined };
}

function end(own: PopProgress, ending: "whacked" | "gone", atMs: number) {
  own.ending = ending;
  own.endedAtMs = atMs;
}

function valueOf(pop: Pop, own: PopProgress | undefined): number {
  if (isDecoy(pop.kind) || own?.ending === "gone") {
    return 0;
  }
  return own?.ending === "whacked" && !own.quick ? SLOW_VALUE : 1;
}

function holeForKey(layout: WhackLayout, key: string): number | undefined {
  const pressed = key.toLowerCase();
  const hole = layout.holeKeys.findIndex(
    ({ digit, letter }) => digit === pressed || letter === pressed,
  );
  return hole < 0 ? undefined : hole;
}

function scorePoint(hole: number): Point {
  const center = holeCenter(hole);
  return { x: center.x + HOLE_GAP_X / 2, y: center.y - 10 };
}

function placedPops(settings: WhackSettings, random: Random): Pop[] {
  const pops: Pop[] = [];
  shuffledKinds(settings, random).forEach((kind, index) => {
    const jitterMs = random.between(0, settings.popEveryMs * RISE_JITTER);
    const riseAtMs = settings.leadInMs + index * settings.popEveryMs + jitterMs;
    pops.push({ kind, hole: freeHole(pops, riseAtMs, settings.upMs, random), riseAtMs });
  });
  return pops;
}

function shuffledKinds(settings: WhackSettings, random: Random): PopKind[] {
  const kinds: PopKind[] = [
    ...Array<PopKind>(settings.moles).fill("mole"),
    ...Array<PopKind>(settings.helmets).fill("helmet"),
    ...Array<PopKind>(settings.bombs).fill("bomb"),
    ...Array<PopKind>(settings.bunnies).fill("bunny"),
  ];
  return shuffled(kinds, random);
}

function freeHole(pops: readonly Pop[], atMs: number, upMs: number, random: Random): number {
  const holes = KEY_ROWS.flat().map((_, hole) => hole);
  const isFree = (hole: number) =>
    pops.every((pop) => pop.hole !== hole || pop.riseAtMs + upMs + HOLE_REST_MS <= atMs);
  return pickOne(holes.filter(isFree), random);
}
