import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { failure, toEfficiency, type MinigameResult } from "../../src/game/minigames/minigame.ts";
import { judge } from "../../src/game/outcome.ts";
import { createRandom } from "../../src/game/random.ts";

describe("judging a minigame result", () => {
  test("a failed minigame has no power", () => {
    assert.deepEqual(judge(failure("Missed."), 0.9), { tier: "failed", power: 0 });
  });

  test("a score below one half is weak", () => {
    assert.deepEqual(judge(finishedWith(0.2), 0.9), { tier: "weak", power: 0.6 });
  });

  test("a score from one half up to the crit threshold is good", () => {
    assert.deepEqual(judge(finishedWith(0.8), 0.9), { tier: "good", power: 0.9 });
  });

  test("a score at the crit threshold is a crit worth one and a half times the power", () => {
    assert.deepEqual(judge(finishedWith(1), 0.9), { tier: "crit", power: 1.5 });
  });
});

function finishedWith(score: number): MinigameResult {
  return { failed: false, score, summary: "" };
}

describe("efficiency", () => {
  test("a score becomes a whole number from 0 to 100", () => {
    assert.equal(toEfficiency(0.876), 88);
    assert.equal(toEfficiency(1.2), 100);
    assert.equal(toEfficiency(-0.1), 0);
  });
});

describe("seeded random numbers", () => {
  test("the same seed gives the same sequence", () => {
    const first = createRandom(123);
    const second = createRandom(123);
    for (let index = 0; index < 10; index++) {
      assert.equal(first.next(), second.next());
    }
  });

  test("numbers fall between zero and one", () => {
    const random = createRandom(1);
    for (let index = 0; index < 1000; index++) {
      const value = random.next();
      assert.ok(value >= 0 && value < 1);
    }
  });
});
