import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { mirroredVertically } from "../../src/game/arena.ts";
import { NO_EFFECTS, type Effects } from "../../src/game/effects.ts";
import type { Point } from "../../src/game/geometry.ts";
import {
  createFanTheHammer,
  fanTargetRadius,
  fanTheHammerLayout,
  type FanTheHammerSettings,
} from "../../src/game/minigames/fan-the-hammer.ts";

const SEED = 11;
const START_MS = 1000;
const SETTINGS = fanSettings();
const LAYOUT = fanTheHammerLayout(SETTINGS, SEED);

function fanSettings(): FanTheHammerSettings {
  const minigame = abilityById("fan-the-hammer")?.minigame;
  assert.equal(minigame?.kind, "fan-the-hammer");
  return minigame.settings;
}

function startFan(effects: Effects = NO_EFFECTS) {
  return createFanTheHammer(SETTINGS, SEED, effects, START_MS);
}

function shootAt(game: ReturnType<typeof startFan>, position: Point, atMs: number) {
  game.input({ kind: "press", atMs, position });
}

function whileShowing(index: number): number {
  return START_MS + (LAYOUT.targets[index]?.appearAfterMs ?? 0) + SETTINGS.targetLifetimeMs / 2;
}

function targetPosition(index: number): Point {
  const target = LAYOUT.targets[index];
  assert.ok(target);
  return target.position;
}

function texts(game: ReturnType<typeof startFan>): string[] {
  return game.state().events.map((event) => event.text);
}

describe("fan the hammer", () => {
  test("the same seed always places the same targets", () => {
    assert.deepEqual(fanTheHammerLayout(SETTINGS, 3), fanTheHammerLayout(SETTINGS, 3));
  });

  test("targets appear one spawn interval apart after the lead-in", () => {
    assert.equal(LAYOUT.targets.length, SETTINGS.targets);
    LAYOUT.targets.forEach((target, index) => {
      assert.equal(target.appearAfterMs, SETTINGS.leadInMs + index * SETTINGS.spawnIntervalMs);
    });
  });

  test("hitting every target dead center scores 1", () => {
    const game = startFan();
    LAYOUT.targets.forEach((_, index) => shootAt(game, targetPosition(index), whileShowing(index)));
    assert.equal(game.result()?.score, 1);
    assert.equal(game.result()?.summary, `Hit ${SETTINGS.targets} of ${SETTINGS.targets} targets.`);
  });

  test("a middle-ring hit counts 0.85 of a target", () => {
    const game = startFan();
    LAYOUT.targets.forEach((_, index) => {
      const position = targetPosition(index);
      const offset = index === 0 ? SETTINGS.targetRadius * 0.5 : 0;
      shootAt(game, { x: position.x + offset, y: position.y }, whileShowing(index));
    });
    assert.equal(game.result()?.score, (SETTINGS.targets - 1 + 0.85) / SETTINGS.targets);
  });

  test("a target grows until halfway through its life, then shrinks", () => {
    const [target] = LAYOUT.targets;
    assert.ok(target);
    const radiusAfter = (share: number) =>
      fanTargetRadius(LAYOUT, target, target.appearAfterMs + SETTINGS.targetLifetimeMs * share);
    assert.ok(radiusAfter(0) < radiusAfter(0.25) && radiusAfter(0.25) < radiusAfter(0.5));
    assert.ok(radiusAfter(0.5) > radiusAfter(0.75) && radiusAfter(0.75) > radiusAfter(1));
  });

  test("a shot that would hit a full-size target misses one that has just appeared", () => {
    const game = startFan();
    const { x, y } = targetPosition(0);
    const justAppeared = START_MS + (LAYOUT.targets[0]?.appearAfterMs ?? 0);
    shootAt(game, { x: x + SETTINGS.targetRadius * 0.9, y }, justAppeared);
    assert.deepEqual(texts(game), ["Miss"]);
  });

  test("a shot at empty space wastes a bullet and is logged as a miss", () => {
    const game = startFan();
    shootAt(game, { x: 5, y: 5 }, whileShowing(0));
    assert.equal(game.state().bulletsLeft, SETTINGS.targets - 1);
    assert.deepEqual(texts(game), ["Miss"]);
  });

  test("a target left alone gets away when its time is up", () => {
    const game = startFan();
    game.advanceTo(whileShowing(0) + SETTINGS.targetLifetimeMs);
    assert.equal(game.state().statuses[0], "escaped");
    assert.ok(texts(game).includes("Got away"));
  });

  test("spending every bullet on empty space fails", () => {
    const game = startFan();
    for (let shot = 0; shot < SETTINGS.targets; shot++) {
      shootAt(game, { x: 5, y: 5 }, whileShowing(0) + shot);
    }
    assert.equal(game.result()?.summary, "Hit nothing.");
  });

  test("with confused on, the aim is flipped top to bottom", () => {
    const game = startFan(new Set(["confused"]));
    shootAt(game, mirroredVertically(targetPosition(0)), whileShowing(0));
    assert.equal(game.state().statuses[0], "hit");
  });
});
