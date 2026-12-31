import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ABILITIES, REVIVE } from "../../src/game/abilities.ts";
import { boostedMinigame } from "../../src/game/boost.ts";

function settingsOf(abilityId: string, power: number): Record<string, unknown> {
  const ability = ABILITIES.find((candidate) => candidate.id === abilityId);
  assert.ok(ability);
  return boostedMinigame(ability.minigame, power).settings;
}

describe("anthem boost", () => {
  test("an inspired surgeon gets a wider path", () => {
    assert.ok(
      Number(settingsOf("transplant", 1).corridorWidth) >
        Number(settingsOf("transplant", 0).corridorWidth),
    );
  });

  test("an inspired surgeon gets bigger holes to sew through", () => {
    assert.ok(
      Number(settingsOf("stitch", 1).holeRadius) > Number(settingsOf("stitch", 0).holeRadius),
    );
  });

  test("an inspired gunslinger gets bigger targets", () => {
    assert.ok(
      Number(settingsOf("quick-draw", 1).targetRadius) >
        Number(settingsOf("quick-draw", 0).targetRadius),
    );
  });

  test("an inspired bard plays a slower song", () => {
    assert.ok(
      Number(settingsOf("anthem", 1).beatsPerMinute) <
        Number(settingsOf("anthem", 0).beatsPerMinute),
    );
  });

  test("an inspired troll gets more time to type", () => {
    assert.ok(Number(settingsOf("guard", 1).travelMs) > Number(settingsOf("guard", 0).travelMs));
  });

  test("an inspired carnie gets moles that stay up longer", () => {
    assert.ok(
      Number(settingsOf("step-right-up", 1).upMs) > Number(settingsOf("step-right-up", 0).upMs),
    );
  });

  test("a boost of zero leaves every minigame as it was", () => {
    for (const ability of [...ABILITIES, REVIVE]) {
      assert.deepEqual(boostedMinigame(ability.minigame, 0), ability.minigame);
    }
  });
});
