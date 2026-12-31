import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { ARENA, mirroredVertically } from "../../src/game/arena.ts";
import { boostedMinigame } from "../../src/game/boost.ts";
import { NO_EFFECTS, type Effects } from "../../src/game/effects.ts";
import { distanceBetween, interpolate, type Point } from "../../src/game/geometry.ts";
import type { Minigame } from "../../src/game/minigames/minigame.ts";
import {
  isInFlesh,
  middleOfFlesh,
  stitchingLayout,
  type Gate,
  type StitchingSettings,
} from "../../src/game/minigames/stitching-layout.ts";
import { createStitching, type StitchingState } from "../../src/game/minigames/stitching.ts";

const SEED = 42;
const SEEDS = Array.from({ length: 300 }, (_, seed) => seed);
const MOST_POWER = 1.5;
const STITCH = stitchSettings(0);
const LAYOUT = stitchingLayout(STITCH, SEED);

function stitchSettings(power: number): StitchingSettings {
  const ability = abilityById("stitch");
  assert.ok(ability);
  const minigame = boostedMinigame(ability.minigame, power);
  assert.equal(minigame.kind, "stitching");
  return minigame.settings;
}

function startSewing(effects: Effects = NO_EFFECTS) {
  const game = createStitching(STITCH, SEED, effects);
  press(game, LAYOUT.start, 0);
  return game;
}

function press(game: Minigame<StitchingState>, position: Point, atMs: number) {
  game.input({ kind: "press", atMs, position });
}

function follow(game: Minigame<StitchingState>, points: readonly Point[], atMs: number) {
  for (const position of points) {
    game.input({ kind: "move", atMs, position });
  }
}

function sewThrough(game: Minigame<StitchingState>, gateCount: number, atMs = 10) {
  follow(game, LAYOUT.guide.slice(0, gateCount).flat(), atMs);
}

function gateAt(index: number): Gate {
  const gate = LAYOUT.gates[index];
  assert.ok(gate);
  return gate;
}

function besideHole({ center, radius }: Gate): Point {
  return { x: center.x + radius + 8, y: center.y };
}

function outward({ x, y }: Point): number {
  return y < middleOfFlesh(LAYOUT.flesh, x) ? -1 : 1;
}

function pokeBesideFirstHole(game: Minigame<StitchingState>, atMs: number) {
  const { x, y } = besideHole(gateAt(1));
  const away = outward({ x, y });
  follow(
    game,
    [
      { x, y: y + away * 20 },
      { x, y: y - away * 20 },
      { x, y: y + away * 20 },
    ],
    atMs,
  );
}

describe("stitching layout", () => {
  test("the same seed always builds the same wound", () => {
    assert.deepEqual(stitchingLayout(STITCH, 7), stitchingLayout(STITCH, 7));
  });

  test("the thread goes through the eye first and then in and out of the skin in turn", () => {
    const kinds = LAYOUT.gates.map(({ kind }) => kind);
    assert.deepEqual(kinds.slice(0, 5), ["eye", "in", "out", "in", "out"]);
    assert.equal(kinds.length, 1 + STITCH.stitches * 2);
  });

  test("each stitch crosses the wound to the other side", () => {
    for (let index = 1; index < LAYOUT.gates.length; index += 2) {
      assert.notEqual(gateAt(index).center.y, gateAt(index + 1).center.y);
    }
  });

  test("the holes never overlap, even with the widest boost", () => {
    const settings = stitchSettings(MOST_POWER);
    for (const seed of SEEDS) {
      const holes = stitchingLayout(settings, seed).gates.filter(({ kind }) => kind !== "eye");
      holes.forEach((hole, index) => {
        for (const other of holes.slice(index + 1)) {
          const gap = distanceBetween(hole.center, other.center);
          assert.ok(gap > settings.holeRadius * 2, `seed ${seed}`);
        }
      });
    }
  });

  test("the wound curves differently from one seed to the next", () => {
    const [one, other] = [7, 8].map((seed) => stitchingLayout(STITCH, seed).flesh);
    assert.ok(one && other);
    const furthest = Math.max(
      ...[250, 400, 550, 700].map((x) => Math.abs(middleOfFlesh(one, x) - middleOfFlesh(other, x))),
    );
    assert.ok(furthest > 20, `the middles differ by ${furthest}`);
  });

  test("the thread between two stitches stays outside the skin", () => {
    for (const seed of SEEDS) {
      const { gates, guide, flesh } = stitchingLayout(STITCH, seed);
      gates.forEach(({ kind }, index) => {
        const [from, turn, to] = guide[index] ?? [];
        if (kind === "in" && from && turn && to) {
          for (const [start, end] of [
            [from, turn],
            [turn, to],
          ] as const) {
            assert.ok(!isInFlesh(interpolate(start, end, 0.5), flesh), `seed ${seed}`);
          }
        }
      });
    }
  });

  test("everything stays inside the arena", () => {
    for (const seed of SEEDS) {
      const { guide, start, needleTip } = stitchingLayout(STITCH, seed);
      for (const { x, y } of [start, needleTip, ...guide.flat()]) {
        assert.ok(x > 30 && x < ARENA.width - 30, `seed ${seed}`);
        assert.ok(y > 80 && y < ARENA.height - 60, `seed ${seed}`);
      }
    }
  });
});

describe("stitching", () => {
  test("pressing away from the green pad doesn't start it", () => {
    const game = createStitching(STITCH, SEED, NO_EFFECTS);
    press(game, gateAt(0).center, 0);
    assert.equal(game.state().phase, "waiting");
  });

  test("going through the eye threads the needle", () => {
    const game = startSewing();
    assert.equal(game.state().threaded, false);
    sewThrough(game, 1);
    assert.equal(game.state().threaded, true);
  });

  test("sewing every stitch before par time with no slips scores 1", () => {
    for (const seed of SEEDS) {
      const game = createStitching(STITCH, seed, NO_EFFECTS);
      const { start, guide } = stitchingLayout(STITCH, seed);
      press(game, start, 0);
      follow(game, guide.flat(), 2000);
      assert.deepEqual(
        game.result(),
        { failed: false, score: 1, summary: "Sewn up in 2.00 s with no slips." },
        `seed ${seed}`,
      );
    }
  });

  test("going past the eye instead of through it is a slip", () => {
    const game = startSewing();
    const { center } = gateAt(0);
    follow(game, [{ x: center.x + LAYOUT.heading * 20, y: LAYOUT.start.y }], 10);
    assert.equal(game.state().slips, 1);
    assert.equal(game.state().threaded, false);
  });

  test("going into the skin beside the hole is one slip", () => {
    const game = startSewing();
    sewThrough(game, 1);
    pokeBesideFirstHole(game, 20);
    assert.equal(game.state().slips, 1);
    assert.equal(game.state().passedGates, 1);
  });

  test("after a slip the needle has to come back before it can go on", () => {
    const game = startSewing();
    sewThrough(game, 1);
    const { x, y } = besideHole(gateAt(1));
    follow(game, [{ x, y: y + outward({ x, y }) * 20 }], 20);
    follow(game, [{ x, y: y - outward({ x, y }) * 20 }], 30);
    follow(game, [{ x, y: LAYOUT.start.y }], 40);
    assert.equal(game.state().strayed, true);
    assert.equal(game.state().passedGates, 1);
  });

  test("a slip still lets the wound be sewn shut", () => {
    const game = startSewing();
    sewThrough(game, 1);
    pokeBesideFirstHole(game, 20);
    follow(game, LAYOUT.guide.slice(1).flat(), 30);
    assert.equal(game.result()?.score, 1 - STITCH.slipPenalty);
  });

  test("backing out through the last hole is not a slip", () => {
    const game = startSewing();
    sewThrough(game, 2);
    const { x, y } = gateAt(1).center;
    follow(game, [{ x, y: y - outward({ x, y }) * 10 }], 20);
    assert.equal(game.state().passedGates, 2);
    follow(game, [{ x, y: y + outward({ x, y }) * 10 }], 30);
    assert.equal(game.state().slips, 0);
    assert.equal(game.state().strayed, true);
  });

  test("slipping more often than allowed fails", () => {
    const game = startSewing();
    sewThrough(game, 1);
    for (let slip = 0; slip <= STITCH.allowedSlips; slip++) {
      pokeBesideFirstHole(game, 20 + slip);
    }
    assert.deepEqual(game.result(), {
      failed: true,
      score: 0,
      summary: "Slipped 4 times. Only 3 are allowed.",
    });
  });

  test("running out of time fails", () => {
    const game = startSewing();
    game.advanceTo(LAYOUT.timeLimitMs + 1);
    assert.equal(game.result()?.summary, "Ran out of time.");
  });

  test("the thread follows the path the needle really took", () => {
    const game = startSewing();
    sewThrough(game, 1);
    const detour = { x: gateAt(0).center.x + LAYOUT.heading * 20, y: 285 };
    follow(game, [detour], 20);
    const latest = game.state().thread.at(-1)?.points.at(-1);
    assert.ok(latest);
    assert.ok(Math.hypot(latest.x - detour.x, latest.y - detour.y) < 5);
  });

  test("the thread is under the skin between the two holes of a stitch", () => {
    const game = startSewing();
    sewThrough(game, 3);
    assert.deepEqual(
      game.state().thread.map(({ underSkin }) => underSkin),
      [false, false, true, false],
    );
  });

  test("confused flips the needle top to bottom", () => {
    const game = createStitching(STITCH, SEED, new Set(["confused"]));
    press(game, mirroredVertically(LAYOUT.start), 0);
    follow(game, LAYOUT.guide.flat().map(mirroredVertically), 10);
    assert.equal(game.result()?.score, 1);
  });
});
