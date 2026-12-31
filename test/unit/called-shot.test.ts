import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { NO_EFFECTS } from "../../src/game/effects.ts";
import {
  calledShotLayout,
  createCalledShot,
  weakSpotAt,
  weakSpotRadiusAt,
  type CalledShotSettings,
} from "../../src/game/minigames/called-shot.ts";

const SEED = 21;
const START_MS = 500;
const SETTINGS = calledShotSettings();
const LAYOUT = calledShotLayout(SETTINGS, SEED);

function calledShotSettings(): CalledShotSettings {
  const minigame = abilityById("called-shot")?.minigame;
  assert.equal(minigame?.kind, "called-shot");
  return minigame.settings;
}

function startCalledShot() {
  return createCalledShot(SETTINGS, SEED, NO_EFFECTS, START_MS);
}

function shootWeakSpotAfter(game: ReturnType<typeof startCalledShot>, msAfterStart: number) {
  game.input({
    kind: "press",
    atMs: START_MS + msAfterStart,
    position: weakSpotAt(LAYOUT, msAfterStart),
  });
}

describe("called shot", () => {
  test("the weak spot moves over time", () => {
    assert.notDeepEqual(weakSpotAt(LAYOUT, 0), weakSpotAt(LAYOUT, 700));
  });

  test("the weak spot keeps growing and shrinking", () => {
    const radii = [0, 1000, 2000, 3000].map((ms) => weakSpotRadiusAt(LAYOUT, ms));
    const [small = 0, big = 0, smallAgain = 0, bigAgain = 0] = radii;
    assert.ok(small < big && smallAgain < big && smallAgain < bigAgain);
  });

  test("a fast bullseye scores 1 and staggers the dragon", () => {
    const game = startCalledShot();
    shootWeakSpotAfter(game, SETTINGS.fastHitMs);
    assert.equal(game.result()?.score, 1);
    assert.ok(game.state().events.some((event) => event.text === "Staggered!"));
  });

  test("a bullseye at the very end of the window scores one half", () => {
    const game = startCalledShot();
    shootWeakSpotAfter(game, SETTINGS.windowMs);
    assert.equal(game.result()?.score, 0.5);
  });

  test("a shot away from the weak spot misses", () => {
    const game = startCalledShot();
    const spot = weakSpotAt(LAYOUT, 1000);
    game.input({
      kind: "press",
      atMs: START_MS + 1000,
      position: { x: spot.x + SETTINGS.weakSpotRadius * 2, y: spot.y },
    });
    assert.equal(game.result()?.summary, "Missed the weak spot.");
  });

  test("waiting out the window fails", () => {
    const game = startCalledShot();
    game.advanceTo(START_MS + SETTINGS.windowMs + 1);
    assert.equal(game.result()?.summary, "Too slow. The weak spot closed.");
  });
});
