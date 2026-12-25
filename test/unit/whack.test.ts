import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ABILITIES } from "../../src/game/abilities.ts";
import { boostedMinigame } from "../../src/game/boost.ts";
import { NO_EFFECTS, type Effects } from "../../src/game/effects.ts";
import {
  createWhack,
  isDecoy,
  risenShare,
  whackLayout,
  type Pop,
  type PopKind,
  type PopState,
  type WhackLayout,
  type WhackSettings,
} from "../../src/game/minigames/whack.ts";

const SEED = 17;
const START_MS = 3000;
const QUICK_MS = 300;
const HELMET_GAP_MS = 60;
const SETTINGS: WhackSettings = {
  moles: 6,
  helmets: 2,
  bombs: 1,
  bunnies: 1,
  leadInMs: 1000,
  popEveryMs: 400,
  upMs: 1000,
  quickMs: 500,
};
const LAYOUT = whackLayout(SETTINGS, SEED, NO_EFFECTS);

type Press = { atMs: number; key: string };

function start(effects: Effects = NO_EFFECTS) {
  return createWhack(SETTINGS, SEED, effects, START_MS);
}

function digitFor(layout: WhackLayout, hole: number): string {
  return layout.holeKeys[hole]?.digit ?? "";
}

function pressesFor(layout: WhackLayout, pop: Pop, afterMs: number): Press[] {
  const first = { atMs: START_MS + pop.riseAtMs + afterMs, key: digitFor(layout, pop.hole) };
  return pop.kind === "helmet" ? [first, { ...first, atMs: first.atMs + HELMET_GAP_MS }] : [first];
}

function play(game: ReturnType<typeof start>, presses: Press[]) {
  for (const press of presses.toSorted((first, second) => first.atMs - second.atMs)) {
    game.input({ kind: "key", ...press });
  }
  game.advanceTo(START_MS + LAYOUT.endMs);
}

function bonkEveryMole(layout: WhackLayout, afterMs: number): Press[] {
  return layout.pops
    .filter((pop) => !isDecoy(pop.kind))
    .flatMap((pop) => pressesFor(layout, pop, afterMs));
}

function firstPop(kind: PopKind): Pop {
  const pop = LAYOUT.pops.find((candidate) => candidate.kind === kind);
  assert.ok(pop);
  return pop;
}

function scoreOf(presses: Press[]): number {
  const game = start();
  play(game, presses);
  return game.result()?.score ?? 0;
}

function isClose(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);
}

describe("whack-a-mole layouts", () => {
  test("the same seed always sends up the same moles", () => {
    assert.deepEqual(whackLayout(SETTINGS, 5, NO_EFFECTS), whackLayout(SETTINGS, 5, NO_EFFECTS));
  });

  test("two moles never share a hole, even in every fully inspired Carnie ability", () => {
    for (const ability of ABILITIES) {
      const minigame = boostedMinigame(ability.minigame, 1.5);
      if (minigame.kind !== "whack") {
        continue;
      }
      for (let seed = 0; seed < 200; seed++) {
        const { pops, upMs } = whackLayout(minigame.settings, seed, NO_EFFECTS);
        pops.forEach((pop, index) => {
          const later = pops.slice(index + 1).find((other) => other.hole === pop.hole);
          assert.ok(later === undefined || later.riseAtMs > pop.riseAtMs + upMs);
        });
      }
    }
  });

  test("the holes match the numpad, with 7 at the top left and 3 at the bottom right", () => {
    assert.equal(digitFor(LAYOUT, 0), "7");
    assert.equal(digitFor(LAYOUT, 8), "3");
  });
});

describe("a mole's height", () => {
  const UP_MS = 1000;

  function upFor(msSinceRise: number): PopState {
    return { status: "up", helmetOff: false, msSinceRise, msSinceEnd: undefined };
  }

  test("climbs out of the hole and sinks back before the mole gets away", () => {
    const heights = [0, 120, 500, 880, UP_MS].map((ms) => risenShare(upFor(ms), UP_MS));
    assert.deepEqual(heights, [0, 0.5, 1, 0.5, 0]);
  });

  test("stays where the mallet caught it", () => {
    const whacked: PopState = { ...upFor(220), status: "whacked", msSinceEnd: 100 };
    assert.equal(risenShare(whacked, UP_MS), 0.5);
  });
});

describe("whack-a-mole", () => {
  test("bonking every mole quickly and sparing the decoys scores 1", () => {
    const game = start();
    play(game, bonkEveryMole(LAYOUT, QUICK_MS));
    assert.equal(game.result()?.score, 1);
    assert.equal(game.result()?.summary, "Bonked 8 of 8 moles.");
  });

  test("slow bonks are worth 0.6", () => {
    isClose(scoreOf(bonkEveryMole(LAYOUT, SETTINGS.quickMs + 100)), 0.6);
  });

  test("a mole that gets away is worth nothing", () => {
    const escaped = firstPop("mole");
    const presses = bonkEveryMole(LAYOUT, QUICK_MS).filter(
      (press) => press.atMs !== START_MS + escaped.riseAtMs + QUICK_MS,
    );
    isClose(scoreOf(presses), 7 / 8);
  });

  test("one hit on a helmet isn't enough", () => {
    const helmet = firstPop("helmet");
    const [first] = pressesFor(LAYOUT, helmet, QUICK_MS);
    assert.ok(first);
    const game = start();
    game.input({ kind: "key", ...first });
    const popState = game.state().pops[LAYOUT.pops.indexOf(helmet)];
    assert.equal(popState?.status, "up");
    assert.equal(popState?.helmetOff, true);
  });

  test("hitting a bomb costs 15 points and hitting a bunny costs 10", () => {
    const perfect = bonkEveryMole(LAYOUT, QUICK_MS);
    const bomb = pressesFor(LAYOUT, firstPop("bomb"), QUICK_MS);
    const bunny = pressesFor(LAYOUT, firstPop("bunny"), QUICK_MS);
    isClose(scoreOf([...perfect, ...bomb]), 0.85);
    isClose(scoreOf([...perfect, ...bunny]), 0.9);
  });

  test("whacking an empty hole costs 3 points", () => {
    const early = { atMs: START_MS + 100, key: "5" };
    isClose(scoreOf([early, ...bonkEveryMole(LAYOUT, QUICK_MS)]), 0.97);
  });

  test("keys that aren't on the grid do nothing", () => {
    const early = { atMs: START_MS + 100, key: "p" };
    assert.equal(scoreOf([early, ...bonkEveryMole(LAYOUT, QUICK_MS)]), 1);
  });

  test("the letter block next to the left hand works like the numpad", () => {
    const letters = bonkEveryMole(LAYOUT, QUICK_MS).map((press) => ({
      ...press,
      key: LAYOUT.holeKeys.find(({ digit }) => digit === press.key)?.letter ?? "",
    }));
    assert.equal(scoreOf(letters), 1);
  });

  test("hitting nothing fails", () => {
    const game = start();
    play(game, []);
    assert.deepEqual(game.result(), { failed: true, score: 0, summary: "Hit no moles." });
  });

  test("with confused on, the grid is upside down and still playable", () => {
    const confused = whackLayout(SETTINGS, SEED, new Set(["confused"]));
    assert.equal(digitFor(confused, 0), "1");
    const game = start(new Set(["confused"]));
    play(game, bonkEveryMole(confused, QUICK_MS));
    assert.equal(game.result()?.score, 1);
  });
});
