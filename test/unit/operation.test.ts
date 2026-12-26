import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { ARENA, mirroredVertically } from "../../src/game/arena.ts";
import { NO_EFFECTS, type Effects } from "../../src/game/effects.ts";
import {
  distanceBetween,
  distanceBetweenSegments,
  pointAlongPolyline,
  type Point,
} from "../../src/game/geometry.ts";
import { corridorClearance } from "../../src/game/minigames/operation-path.ts";
import type { Minigame } from "../../src/game/minigames/minigame.ts";
import {
  createOperation,
  operationLayout,
  type OperationSettings,
  type OperationState,
} from "../../src/game/minigames/operation.ts";

const SEED = 42;
const EARLY_ON_THE_PATH = 60;
const OUTSIDE_THE_WALL = 45;
const NOWHERE = { x: Infinity, y: Infinity };
const STITCH = operationSettings("stitch");
const TRANSPLANT = operationSettings("transplant");
const EXTRACT = operationSettings("extract");
const MALPRACTICE = operationSettings("malpractice");
const FORGIVING_STITCH = { ...STITCH, allowedTouches: 99 };
const EVERY_OPERATION = [STITCH, TRANSPLANT, EXTRACT, MALPRACTICE];
const SEEDS = Array.from({ length: 40 }, (_, seed) => seed);
const STITCH_LAYOUT = operationLayout(STITCH, SEED);

function operationSettings(abilityId: string): OperationSettings {
  const minigame = abilityById(abilityId)?.minigame;
  assert.equal(minigame?.kind, "operation");
  return minigame.settings;
}

function startOperation(settings: OperationSettings, effects: Effects = NO_EFFECTS) {
  const game = createOperation(settings, SEED, effects);
  const path = operationLayout(settings, SEED).path;
  return { game, path, start: at(path, 0), early: pointAlongPolyline(path, EARLY_ON_THE_PATH) };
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

function skipToHalfway(game: Minigame<OperationState>, path: readonly Point[], from: Point) {
  move(game, outsideNear(from), 20);
  move(game, at(path, Math.floor(path.length / 2)), 30);
}

function outsideNear({ x, y }: Point): Point {
  return { x, y: y + Math.sign(ARENA.height / 2 - y) * OUTSIDE_THE_WALL };
}

function wanderOffPath(game: Minigame<OperationState>, from: Point, atMs: number) {
  move(game, outsideNear(from), atMs);
  move(game, from, atMs + 10);
}

function narrowestGap(path: readonly Point[], fewestStepsApart: number): number {
  let narrowest = Infinity;
  for (let first = 1; first < path.length; first++) {
    for (let second = first + fewestStepsApart; second < path.length; second++) {
      const gap = distanceBetweenSegments(
        at(path, first - 1),
        at(path, first),
        at(path, second - 1),
        at(path, second),
      );
      narrowest = Math.min(narrowest, gap);
    }
  }
  return narrowest;
}

function countCrossings(path: readonly Point[]): number {
  let crossings = 0;
  for (let first = 1; first < path.length; first++) {
    for (let second = first + 2; second < path.length; second++) {
      const gap = distanceBetweenSegments(
        at(path, first - 1),
        at(path, first),
        at(path, second - 1),
        at(path, second),
      );
      crossings += gap === 0 ? 1 : 0;
    }
  }
  return crossings;
}

describe("operation layout", () => {
  test("the same seed always builds the same path", () => {
    assert.deepEqual(operationLayout(STITCH, 7), operationLayout(STITCH, 7));
  });

  test("different seeds build different paths", () => {
    assert.notDeepEqual(operationLayout(STITCH, 7).path, operationLayout(STITCH, 8).path);
  });

  test("the path stays inside the arena", () => {
    for (const settings of EVERY_OPERATION) {
      for (const seed of SEEDS) {
        const { path, deadEnds } = operationLayout(settings, seed);
        for (const point of [path, ...deadEnds].flat()) {
          assert.ok(point.x > 60 && point.x < ARENA.width - 60, `seed ${seed}`);
          assert.ok(point.y > 60 && point.y < ARENA.height - 36, `seed ${seed}`);
        }
      }
    }
  });

  test("the stitch path loops over itself three times", () => {
    for (const seed of SEEDS) {
      assert.ok(countCrossings(operationLayout(STITCH, seed).path) >= 3, `seed ${seed}`);
    }
  });

  test("the transplant path winds in to the middle", () => {
    const middle = { x: ARENA.width / 2, y: 295 };
    for (const seed of SEEDS) {
      const path = operationLayout(TRANSPLANT, seed).path;
      assert.ok(distanceBetween(at(path, path.length - 1), middle) < 60, `seed ${seed}`);
      assert.ok(distanceBetween(at(path, 0), middle) > 150, `seed ${seed}`);
    }
  });

  test("neighbouring turns of the spiral keep two walls and a gap between them", () => {
    const pointsPerHalfTurn = 24;
    for (const seed of SEEDS) {
      const gap = narrowestGap(operationLayout(TRANSPLANT, seed).path, pointsPerHalfTurn);
      assert.ok(gap >= corridorClearance(TRANSPLANT.corridorWidth) - 14, `seed ${seed}: ${gap}`);
    }
  });

  test("the malpractice cut heads left, right, up and down", () => {
    for (const seed of SEEDS) {
      const path = operationLayout(MALPRACTICE, seed).path;
      const headings = path.slice(1).map((point, index) => {
        const { x, y } = at(path, index);
        const sideways = Math.abs(point.x - x) > Math.abs(point.y - y);
        return sideways ? (point.x > x ? "right" : "left") : point.y > y ? "down" : "up";
      });
      assert.equal(new Set(headings).size, 4, `seed ${seed}`);
    }
  });

  test("separate stretches of the malpractice cut never touch", () => {
    for (const seed of SEEDS) {
      const gap = narrowestGap(operationLayout(MALPRACTICE, seed).path, 2);
      assert.ok(gap >= MALPRACTICE.corridorWidth + 20, `seed ${seed}: ${gap}`);
    }
  });

  test("the extract maze always has dead ends", () => {
    for (const seed of SEEDS) {
      assert.ok(operationLayout(EXTRACT, seed).deadEnds.length >= 6, `seed ${seed}`);
    }
  });

  test("only the extract has dead ends", () => {
    for (const settings of [STITCH, TRANSPLANT, MALPRACTICE]) {
      assert.deepEqual(operationLayout(settings, SEED).deadEnds, []);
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
    const { game, start, early } = startOperation(STITCH);
    press(game, start, 0);
    move(game, early, 10);
    wanderOffPath(game, early, 20);
    const [touch] = game.state().events;
    assert.equal(touch?.text, "-15 Wall touch");
    assert.equal(touch?.tone, "loss");
    assert.ok(touch?.at !== undefined && distanceBetween(touch.at, early) < OUTSIDE_THE_WALL);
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
    const halfway = midpoint(at(reversed, 1), at(reversed, 2));
    move(game, halfway, 510);
    move(game, sideStep(halfway, at(reversed, 2), EXTRACT.corridorWidth / 2 - 4), 520);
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
    traceRestOfPath(game, path, 1, 1000, 50);
    const seconds = ((path.length - 1) / 20).toFixed(2);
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
    const { game, path, start, early } = startOperation(STITCH);
    press(game, start, 0);
    move(game, early, 50);
    wanderOffPath(game, early, 60);
    traceRestOfPath(game, path, 1, 100, 50);
    assert.equal(game.state().touches, 1);
    assert.equal(game.result()?.score, 1 - STITCH.touchPenalty);
  });

  test("re-entering further along leaves the needle off track at the marker", () => {
    const { game, path, start, early } = startOperation(FORGIVING_STITCH);
    press(game, start, 0);
    move(game, early, 10);
    skipToHalfway(game, path, early);
    assert.equal(game.state().onTrack, false);
    assert.ok(distanceBetween(game.state().resumePoint, early) < STITCH.corridorWidth);
  });

  test("the gold pad does not finish while the needle is off track", () => {
    const { game, path, start, early } = startOperation(FORGIVING_STITCH);
    press(game, start, 0);
    move(game, early, 10);
    skipToHalfway(game, path, early);
    traceRestOfPath(game, path, Math.ceil(path.length / 2), 40, 10);
    assert.equal(game.result(), undefined);
  });

  test("going back to the marker after a touch lets the trace finish", () => {
    const { game, path, start, early } = startOperation(FORGIVING_STITCH);
    press(game, start, 0);
    move(game, early, 10);
    skipToHalfway(game, path, early);
    move(game, outsideNear(early), 40);
    move(game, early, 50);
    assert.equal(game.state().onTrack, true);
    traceRestOfPath(game, path, 1, 60, 10);
    assert.equal(game.result()?.failed, false);
  });

  test("swinging wide and coming back a little further along stays on track", () => {
    const { game, path, start, early } = startOperation(STITCH);
    press(game, start, 0);
    move(game, early, 10);
    move(game, outsideNear(early), 20);
    move(game, pointAlongPolyline(path, EARLY_ON_THE_PATH + STITCH.corridorWidth), 30);
    assert.equal(game.state().touches, 1);
    assert.equal(game.state().onTrack, true);
  });

  test("going straight on where the thread crosses itself never leaves the track", () => {
    for (const seed of SEEDS) {
      const game = createOperation(STITCH, seed, NO_EFFECTS);
      const { path } = operationLayout(STITCH, seed);
      press(game, at(path, 0), 0);
      for (const [index, point] of path.entries()) {
        move(game, point, index);
        assert.equal(game.state().onTrack, true, `seed ${seed}, point ${index}`);
      }
      assert.equal(game.result()?.score, 1, `seed ${seed}`);
    }
  });

  test("a dead end in the maze costs nothing but time", () => {
    const { game, path, start } = startOperation(EXTRACT);
    const [entrance, end] = operationLayout(EXTRACT, SEED).deadEnds[0] ?? [];
    assert.ok(entrance !== undefined && end !== undefined);
    const turnOff = path.findIndex((point) => distanceBetween(point, entrance) === 0);
    press(game, start, 0);
    traceRestOfPath(game, path.slice(0, turnOff + 1), 1, 0, 20);
    const { progress } = game.state();
    move(game, end, 500);
    assert.equal(game.state().touches, 0);
    assert.equal(game.state().onTrack, true);
    assert.ok(game.state().progress - progress < 0.05);
    move(game, entrance, 600);
    traceRestOfPath(game, path, turnOff + 1, 600, 20);
    assert.equal(game.state().carrying, true);
  });

  test("staying outside the wall counts as one touch", () => {
    const { game, start, early } = startOperation(STITCH);
    press(game, start, 0);
    const outside = outsideNear(early);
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
