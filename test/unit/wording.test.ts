import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { countOrNoneText, countText, listText } from "../../src/game/wording.ts";

describe("wording", () => {
  test("one of something is singular", () => {
    assert.equal(countText(1, "typo"), "1 typo");
  });

  test("any other count is plural", () => {
    assert.deepEqual([countText(0, "typo"), countText(2, "typo")], ["0 typos", "2 typos"]);
  });

  test("an irregular plural can be given", () => {
    assert.equal(countText(2, "wall touch", "wall touches"), "2 wall touches");
  });

  test("a count that reads better in words says no instead of 0", () => {
    assert.equal(countOrNoneText(0, "typo"), "no typos");
  });

  test("names are joined with commas and a last and", () => {
    assert.deepEqual([["Ann"], ["Ann", "Ben"], ["Ann", "Ben", "Cat"]].map(listText), [
      "Ann",
      "Ann and Ben",
      "Ann, Ben and Cat",
    ]);
  });

  test("an empty list of names reads as nobody", () => {
    assert.equal(listText([]), "Nobody");
  });
});
