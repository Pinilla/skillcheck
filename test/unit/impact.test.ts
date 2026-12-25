import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ABILITIES, REVIVE } from "../../src/game/abilities.ts";
import { impactsOf } from "../../src/game/fight/impact.ts";

describe("ability impacts", () => {
  test("every ability and revive has one to show on its card", () => {
    for (const { id } of [...ABILITIES, REVIVE]) {
      assert.ok(impactsOf(id).length > 0, id);
    }
  });

  test("a damage ability shows its base damage", () => {
    assert.deepEqual(impactsOf("quick-draw"), [{ amount: "45", label: "damage", tone: "damage" }]);
  });

  test("bumper car shows its shield and its hit back", () => {
    assert.deepEqual(
      impactsOf("bumper-car").map(({ amount, label }) => `${amount} ${label}`),
      ["50 shield", "30 hit back"],
    );
  });

  test("a fraction shows as a percentage", () => {
    assert.equal(impactsOf("guard")[0]?.amount, "80%");
  });
});
