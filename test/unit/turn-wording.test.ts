import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { REVIVE, abilityById } from "../../src/game/abilities.ts";
import type { Turn } from "../../src/game/protocol.ts";
import { createTurnWording } from "../../src/client/room/turn-wording.ts";

const NAMES: Record<string, string> = { a: "Ann", b: "Ben", c: "Cat" };
const QUICK_DRAW = abilityById("quick-draw") ?? REVIVE;
const ANN_SHOOTS: Turn = {
  turnId: 1,
  playerId: "a",
  play: { actionId: "quick-draw", seed: 1, effects: [] },
};
const BEN_TAPS_FOR_ANN: Turn = {
  turnId: 2,
  playerId: "b",
  play: { actionId: "revive", seed: 1, effects: [] },
  revive: { reviverId: "a", downedId: "b" },
};
const ANN_TAPS_FOR_BEN: Turn = {
  ...BEN_TAPS_FOR_ANN,
  playerId: "a",
  play: { ...BEN_TAPS_FOR_ANN.play, leadTaps: [3000] },
};

function wordingFor(myId: string) {
  return createTurnWording({ myId: () => myId, nameOf: (id) => NAMES[id] ?? "" });
}

describe("turn wording", () => {
  test("a result names its player, and calls you you", () => {
    assert.equal(wordingFor("a").resultHeading(ANN_SHOOTS, QUICK_DRAW), "Your Quick draw");
    assert.equal(wordingFor("b").resultHeading(ANN_SHOOTS, QUICK_DRAW), "Ann's Quick draw");
  });

  test("a revive's result reads right for the reviver, the downed player and a watcher", () => {
    const headings = ["a", "b", "c"].map((id) =>
      wordingFor(id).resultHeading(ANN_TAPS_FOR_BEN, REVIVE),
    );
    assert.deepEqual(headings, ["You revive Ben", "Ann revives you", "Ann revives Ben"]);
  });

  test("a watcher hears whose half of the revive it is", () => {
    const { watching } = wordingFor("c");
    assert.equal(watching(BEN_TAPS_FOR_ANN, REVIVE), "Ben taps the heartbeat for Ann");
    assert.equal(watching(ANN_TAPS_FOR_BEN, REVIVE), "Ann taps along to bring Ben back");
  });

  test("the hand-off tells the reviver that it is their turn", () => {
    assert.match(wordingFor("a").handOff(BEN_TAPS_FOR_ANN), /^Your turn/);
    assert.equal(wordingFor("b").handOff(BEN_TAPS_FOR_ANN), "Passing the heartbeat to Ann...");
  });
});
