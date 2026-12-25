import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { ARENA, mirroredVertically } from "../../src/game/arena.ts";
import { NO_EFFECTS, type Effects } from "../../src/game/effects.ts";
import { distanceBetween, type Point } from "../../src/game/geometry.ts";
import { corridorClearance, narrowestFold } from "../../src/game/minigames/operation-path.ts";
import type { Minigame } from "../../src/game/minigames/minigame.ts";
import {
  createOperation,
  operationLayout,
  type OperationSettings,
  type OperationState,
} from "../../src/game/minigames/operation.ts";

const SEED = 42;
const OUTSIDE_THE_WALL = 60;
const NOWHERE = { x: Infinity, y: Infinity };
const STITCH = operationSettings("stitch");
const TRANSPLANT = operationSettings("transplant");
const EXTRACT = operationSettings("extract");
const STITCH_LAYOUT = operationLayout(STITCH, SEED);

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

function texts(game: Minigame<OperationState>): string[] {
  return game.state().events.map((event) => event.text);
}

function sideStep(from: Point, toward: Point, distance: number): Point {
  const length = distanceBetween(from, toward);
  return {
    x: from.x - ((toward.y - from.y) / length) * distance,
    y: from.y + ((toward.x - from.x) / length) * distance,
  };
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function towards(from: Point, to: Point, length: number): Point {
  const fraction = length / distanceBetween(from, to);
  return { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
}

function wanderOffPath(game: Minigame<OperationState>, from: Point, atMs: number) {
  move(game, { x: from.x, y: from.y - OUTSIDE_THE_WALL }, atMs);
  move(game, from, atMs + 10);
}

describe("operation layout", () => {
  test("the same seed always builds the same path", () => {
    assert.deepEqual(operationLayout(STITCH, 7), operationLayout(STITCH, 7));
  });

  test("different seeds build different paths", () => {
    assert.notDeepEqual(operationLayout(STITCH, 7).path, operationLayout(STITCH, 8).path);
  });

  test("the path snakes back and forth, one lane after another", () => {
    const path = operationLayout(TRANSPLANT, SEED).path;
    const pointsPerLane = TRANSPLANT.wigglesPerLane + 2;
    assert.equal(path.length, TRANSPLANT.lanes * pointsPerLane);
    for (let index = 1; index < path.length; index++) {
      const lane = Math.floor(index / pointsPerLane);
      const sameLane = Math.floor((index - 1) / pointsPerLane) === lane;
      if (sameLane) {
        const heading = at(path, index).x - at(path, index - 1).x;
        assert.ok(lane % 2 === 0 ? heading > 0 : heading < 0);
      }
    }
  });

  test("the path stays inside the arena", () => {
    for (const settings of [STITCH, TRANSPLANT]) {
      for (const point of operationLayout(settings, SEED).path) {
        assert.ok(point.x > 0 && point.x < ARENA.width);
        assert.ok(point.y > 0 && point.y < ARENA.height);
      }
    }
  });

  test("no two stretches of corridor come closer than two walls and a gap", () => {
    for (const settings of [STITCH, TRANSPLANT]) {
      for (let seed = 0; seed < 100; seed++) {
        const path = operationLayout(settings, seed).path;
        assert.ok(
          narrowestFold(path, settings.corridorWidth) >= corridorClearance(settings.corridorWidth),
          `seed ${seed}`,
        );
      }
    }
  });

  test("par time is the path length at the ability's par speed", () => {
    const layout = operationLayout(STITCH, SEED);
    assert.equal(layout.parTimeMs, Math.round((layout.length / STITCH.parSpeed) * 1000));
    assert.equal(layout.timeLimitMs, Math.round(layout.parTimeMs * STITCH.timeLimitFactor));
  });
});

describe("operation efficiency", () => {
  test("efficiency stays at 100 until par time and then drains", () => {
    const { game, start } = startOperation(STITCH);
    press(game, start, 0);
    game.advanceTo(STITCH_LAYOUT.parTimeMs - 1);
    assert.equal(game.state().efficiency, 100);
    game.advanceTo((STITCH_LAYOUT.parTimeMs + STITCH_LAYOUT.timeLimitMs) / 2);
    assert.equal(game.state().efficiency, 70);
  });

  test("passing par time is logged once", () => {
    const { game, start } = startOperation(STITCH);
    press(game, start, 0);
    game.advanceTo(STITCH_LAYOUT.parTimeMs + 1);
    game.advanceTo(STITCH_LAYOUT.parTimeMs + 500);
    assert.deepEqual(texts(game), ["Past par time"]);
  });

  test("a wall touch is logged as a loss where it happened and costs efficiency", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    move(game, at(path, 1), 10);
    wanderOffPath(game, at(path, 1), 20);
    const [touch] = game.state().events;
    assert.equal(touch?.text, "-15 Wall touch");
    assert.equal(touch?.tone, "loss");
    assert.ok(touch?.at !== undefined && touch.at.y < at(path, 1).y);
    assert.equal(game.state().efficiency, 85);
  });

  test("a touch beyond the allowance is logged as the failure", () => {
    const { game, start } = startOperation(TRANSPLANT);
    press(game, start, 0);
    wanderOffPath(game, start, 10);
    assert.deepEqual(texts(game), ["Wall touch! Failed"]);
    assert.equal(game.state().efficiency, 0);
  });

  test("finishing logs the final efficiency", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    traceRestOfPath(game, path, 1, 0, 50);
    assert.deepEqual(texts(game), ["Efficiency 100"]);
  });
});

describe("extract, the round trip", () => {
  test("the route goes out along the path and back along it reversed", () => {
    const layout = operationLayout(EXTRACT, SEED);
    assert.equal(layout.legs.length, 2);
    assert.deepEqual(layout.legs[1], [...layout.path].reverse());
  });

  test("par time covers both legs", () => {
    const layout = operationLayout(EXTRACT, SEED);
    assert.equal(layout.parTimeMs, Math.round(((layout.length * 2) / EXTRACT.parSpeed) * 1000));
  });

  test("reaching the purple blob picks it up and starts the way back", () => {
    const { game, path, start } = startOperation(EXTRACT);
    press(game, start, 0);
    traceRestOfPath(game, path, 1, 0, 20);
    assert.equal(game.result(), undefined);
    assert.equal(game.state().carrying, true);
    assert.deepEqual(game.state().goal, start);
    assert.deepEqual(texts(game), ["Got it! Bring it back"]);
  });

  test("carrying the blob back to the green pad finishes the extract", () => {
    const { game, path, start } = startOperation(EXTRACT);
    press(game, start, 0);
    traceRestOfPath(game, path, 1, 0, 20);
    traceRestOfPath(game, [...path].reverse(), 1, 500, 20);
    assert.equal(game.result()?.failed, false);
    assert.equal(game.state().touches, 0);
  });

  test("the blob's bulk only narrows the corridor on the way back", () => {
    const { game, path, start } = startOperation(EXTRACT);
    const nearWall = sideStep(at(path, 1), at(path, 2), EXTRACT.corridorWidth / 2 - 4);
    press(game, start, 0);
    move(game, at(path, 1), 10);
    move(game, nearWall, 20);
    move(game, at(path, 1), 30);
    assert.equal(game.state().touches, 0);
    traceRestOfPath(game, path, 2, 40, 20);
    traceRestOfPath(game, [...path].reverse(), 1, 500, 20);
    assert.equal(game.state().touches, 0);
  });

  test("brushing the wall with the blob counts as a touch", () => {
    const { game, path, start } = startOperation(EXTRACT);
    const reversed = [...path].reverse();
    press(game, start, 0);
    traceRestOfPath(game, path, 1, 0, 20);
    move(game, at(reversed, 1), 500);
    move(game, sideStep(at(reversed, 1), at(reversed, 2), EXTRACT.corridorWidth / 2 - 4), 510);
    assert.equal(game.state().touches, 1);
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
    const seconds = ((path.length - 1) / 10).toFixed(2);
    assert.deepEqual(game.result(), {
      failed: false,
      score: 1,
      summary: `Finished in ${seconds} s with no wall touches.`,
    });
  });

  test("a slower trace scores less than a fast one", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    const halfwayBetweenParAndLimit = (STITCH_LAYOUT.parTimeMs + STITCH_LAYOUT.timeLimitMs) / 2;
    traceRestOfPath(game, path, 1, 0, halfwayBetweenParAndLimit / (path.length - 1));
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

  test("re-entering further along leaves the needle off track at the marker", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    const leftAt = midpoint(at(path, 0), at(path, 1));
    move(game, leftAt, 10);
    move(game, { x: leftAt.x, y: leftAt.y - OUTSIDE_THE_WALL }, 20);
    move(game, { x: at(path, 2).x, y: at(path, 2).y - OUTSIDE_THE_WALL }, 30);
    move(game, at(path, 2), 40);
    const state = game.state();
    assert.equal(state.touches, 1);
    assert.equal(state.onTrack, false);
    assert.ok(distanceBetween(state.resumePoint, leftAt) < STITCH.corridorWidth / 2);
  });

  test("the gold pad does not finish while the needle is off track", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    const leftAt = midpoint(at(path, 0), at(path, 1));
    move(game, leftAt, 10);
    move(game, { x: leftAt.x, y: leftAt.y - OUTSIDE_THE_WALL }, 20);
    move(game, { x: at(path, 2).x, y: at(path, 2).y - OUTSIDE_THE_WALL }, 30);
    traceRestOfPath(game, path, 2, 40, 10);
    assert.equal(game.result(), undefined);
  });

  test("going back to the marker after a touch lets the trace finish", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    const leftAt = midpoint(at(path, 0), at(path, 1));
    move(game, leftAt, 10);
    move(game, { x: leftAt.x, y: leftAt.y - OUTSIDE_THE_WALL }, 20);
    move(game, { x: at(path, 2).x, y: at(path, 2).y - OUTSIDE_THE_WALL }, 30);
    move(game, at(path, 2), 40);
    move(game, at(path, 1), 50);
    move(game, leftAt, 60);
    assert.equal(game.state().onTrack, true);
    traceRestOfPath(game, path, 1, 60, 10);
    assert.equal(game.result()?.failed, false);
    assert.equal(game.state().touches, 1);
  });

  test("swinging wide at a corner and coming back a little further along stays on track", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    move(game, at(path, 1), 10);
    move(game, { x: at(path, 1).x, y: at(path, 1).y - 100 }, 20);
    move(game, towards(at(path, 1), at(path, 2), STITCH.corridorWidth * 1.2), 30);
    assert.equal(game.state().touches, 1);
    assert.equal(game.state().onTrack, true);
  });

  test("staying outside the wall counts as one touch", () => {
    const { game, path, start } = startOperation(STITCH);
    press(game, start, 0);
    const outside = { x: at(path, 1).x, y: at(path, 1).y - OUTSIDE_THE_WALL };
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
    game.advanceTo(STITCH_LAYOUT.timeLimitMs + 1);
    assert.equal(game.result()?.summary, "Ran out of time.");
    assert.equal(game.state().elapsedMs, STITCH_LAYOUT.timeLimitMs);
  });

  test("while waiting for the first click there is no time limit", () => {
    const { game } = startOperation(STITCH);
    game.advanceTo(STITCH_LAYOUT.timeLimitMs * 10);
    assert.equal(game.result(), undefined);
  });

  test("confused flips the needle top to bottom", () => {
    const { game, path, start } = startOperation(STITCH, new Set(["confused"]));
    press(game, mirroredVertically(start), 0);
    assert.equal(game.state().phase, "operating");
    assert.ok(distanceBetween(game.state().needle ?? NOWHERE, start) < 0.001);
    traceRestOfPath(game, path.map(mirroredVertically), 1, 0, 50);
    assert.equal(game.result()?.failed, false);
  });
});
