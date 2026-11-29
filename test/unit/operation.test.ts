import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { ARENA, mirroredThroughCenter } from "../../src/game/arena.ts";
import { NO_EFFECTS, type Effects } from "../../src/game/effects.ts";
import type { Point } from "../../src/game/geometry.ts";
import type { Minigame } from "../../src/game/minigames/minigame.ts";
import {
  createOperation,
  operationLayout,
  type OperationSettings,
  type OperationState,
} from "../../src/game/minigames/operation.ts";

const SEED = 42;
const STITCH = operationSettings("stitch");
const TRANSPLANT = operationSettings("transplant");

function operationSettings(abilityId: string): OperationSettings {
  const minigame = abilityById(abilityId)?.minigame;
  assert.equal(minigame?.kind, "operation");
  return minigame.settings;
}

function startOperation(settings: OperationSettings, effects: Effects = NO_EFFECTS) {
  const game = createOperation(settings, SEED, effects);
  const path = operationLayout(settings, SEED).path;
  return { game, path, start: at(path, 0) };
}

function at(path: readonly Point[], index: number): Point {
  const point = path[index];
  assert.ok(point);
  return point;
}

function press(game: Minigame<OperationState>, position: Point, atMs: number) {
  game.input({ kind: "press", atMs, position });
}

function move(game: Minigame<OperationState>, position: Point, atMs: number) {
  game.input({ kind: "move", atMs, position });
}

function traceRestOfPath(
  game: Minigame<OperationState>,
  path: readonly Point[],
  fromIndex: number,
  startMs: number,
  msPerPoint: number,
) {
  let atMs = startMs;
  for (let index = fromIndex; index < path.length; index++) {
    atMs += msPerPoint;
    move(game, at(path, index), atMs);
  }
}

function wanderOffPath(game: Minigame<OperationState>, from: Point, atMs: number) {
  move(game, { x: from.x, y: from.y + 150 }, atMs);
  move(game, from, atMs + 10);
}

describe("operation layout", () => {
  test("the same seed always builds the same path", () => {
    assert.deepEqual(operationLayout(STITCH, 7), operationLayout(STITCH, 7));
  });

  test("different seeds build different paths", () => {
    assert.notDeepEqual(operationLayout(STITCH, 7).path, operationLayout(STITCH, 8).path);
  });

  test("the path runs left to right inside the arena", () => {
    const path = operationLayout(TRANSPLANT, SEED).path;
    assert.equal(path.length, TRANSPLANT.bends + 2);
    for (let index = 1; index < path.length; index++) {
      assert.ok(at(path, index).x > at(path, index - 1).x);
    }
    for (const point of path) {
      assert.ok(point.y > 0 && point.y < ARENA.height);
    }
  });
});

describe("operation", () => {
  test("pressing outside the start pad does not start the operation", () => {
    const { game, start } = startOperation(STITCH);
    press(game, { x: start.x + 200, y: start.y }, 0);
    assert.equal(game.state().phase, "waiting");
  });

  test("tracing the whole path under par time with no touches scores 1", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 1000);
    traceRestOfPath(game, path, 1, 1000, 100);
    assert.deepEqual(game.result(), {
      failed: false,
      score: 1,
      summary: "Finished in 0.50 s with no wall touches.",
    });
  });

  test("a slower trace scores less than a fast one", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    traceRestOfPath(game, path, 1, 0, 1100);
    const score = game.result()?.score ?? 1;
    assert.ok(score < 1 && score > 0.4, `score was ${score}`);
  });

  test("each wall touch costs the ability's touch penalty", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    move(game, at(path, 1), 50);
    wanderOffPath(game, at(path, 1), 60);
    traceRestOfPath(game, path, 2, 100, 50);
    assert.equal(game.state().touches, 1);
    assert.equal(game.result()?.score, 1 - STITCH.touchPenalty);
  });

  test("staying outside the wall counts as one touch", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    const outside = { x: at(path, 1).x, y: at(path, 1).y + 150 };
    move(game, outside, 10);
    move(game, { x: outside.x + 5, y: outside.y }, 20);
    move(game, { x: outside.x + 10, y: outside.y }, 30);
    assert.equal(game.state().touches, 1);
    assert.equal(game.state().touching, true);
  });

  test("touching the wall more often than allowed fails", () => {
    const { game, start } = startOperation(STITCH);
    press(game, start, 0);
    for (let touch = 0; touch <= STITCH.allowedTouches; touch++) {
      wanderOffPath(game, start, touch * 20);
    }
    assert.deepEqual(game.result(), {
      failed: true,
      score: 0,
      summary: "Touched the wall 4 times. Only 3 are allowed.",
    });
  });

  test("transplant fails on the first wall touch", () => {
    const { game, start } = startOperation(TRANSPLANT);
    press(game, start, 0);
    wanderOffPath(game, start, 10);
    assert.equal(game.result()?.summary, "Touched the wall.");
  });

  test("jumping from the start pad straight to the end pad does not finish", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    move(game, at(path, path.length - 1), 10);
    assert.equal(game.result(), undefined);
  });

  test("running out of time fails", () => {
    const { game, start } = startOperation(STITCH);
    press(game, start, 0);
    game.advanceTo(STITCH.timeLimitMs + 1);
    assert.equal(game.result()?.summary, "Ran out of time.");
    assert.equal(game.state().elapsedMs, STITCH.timeLimitMs);
  });

  test("while waiting for the first click there is no time limit", () => {
    const { game } = startOperation(STITCH);
    game.advanceTo(STITCH.timeLimitMs * 10);
    assert.equal(game.result(), undefined);
  });

  test("confused mirrors the needle through the arena center", () => {
    const { game, path, start } = startOperation(STITCH, new Set(["confused"]));
    press(game, mirroredThroughCenter(start), 0);
    assert.equal(game.state().phase, "operating");
    assert.deepEqual(game.state().needle, start);
    traceRestOfPath(game, path.map(mirroredThroughCenter), 1, 0, 50);
    assert.equal(game.result()?.failed, false);
  });
});
