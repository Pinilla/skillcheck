import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { NO_EFFECTS } from "../../src/game/effects.ts";
import {
  createTypingDefense,
  typingDefenseLayout,
  type TypingDefenseSettings,
} from "../../src/game/minigames/typing-defense.ts";

const SEED = 41;
const START_MS = 2000;
const SETTINGS = guardSettings();
const LAYOUT = typingDefenseLayout(SETTINGS, SEED, NO_EFFECTS);

function guardSettings(): TypingDefenseSettings {
  const minigame = abilityById("guard")?.minigame;
  assert.equal(minigame?.kind, "typing-defense");
  return minigame.settings;
}

function startGuard() {
  return createTypingDefense(SETTINGS, SEED, NO_EFFECTS, START_MS);
}

function typeWord(game: ReturnType<typeof startGuard>, word: string, atMs: number) {
  [...word].forEach((key, index) => game.input({ kind: "key", atMs: atMs + index * 10, key }));
}

function spawnTime(index: number): number {
  return START_MS + (LAYOUT.words[index]?.spawnAfterMs ?? 0);
}

function wordText(index: number): string {
  return LAYOUT.words[index]?.text ?? "";
}

describe("guard", () => {
  test("words have different first letters, so the first key picks one word", () => {
    const firstLetters = LAYOUT.words.map((word) => word.text[0]);
    assert.equal(new Set(firstLetters).size, firstLetters.length);
  });

  test("two plays share few words", () => {
    const words = [1, 2].map((seed) =>
      typingDefenseLayout(SETTINGS, seed, NO_EFFECTS).words.map(({ text }) => text),
    );
    const shared = words[0]?.filter((word) => words[1]?.includes(word)) ?? [];
    assert.ok(shared.length < SETTINGS.words / 2, `shared ${shared.join(", ")}`);
  });

  test("typing every word as it appears blocks them all and scores 1", () => {
    const game = startGuard();
    LAYOUT.words.forEach((_, index) => typeWord(game, wordText(index), spawnTime(index) + 50));
    assert.equal(game.result()?.score, 1);
    assert.match(game.result()?.summary ?? "", /^Blocked 17 of 17 words/);
  });

  test("a word that reaches the ally gets through and costs efficiency", () => {
    const game = startGuard();
    game.advanceTo(spawnTime(0) + SETTINGS.travelMs);
    assert.equal(game.state().words[0]?.status, "through");
    assert.equal(game.state().efficiency, 94);
    assert.ok(game.state().events.some((event) => event.text === "-6 Got through"));
  });

  test("a space after a word is ignored, not a typo", () => {
    const game = startGuard();
    typeWord(game, `${wordText(0)} `, spawnTime(0) + 50);
    game.input({ kind: "key", atMs: spawnTime(0) + 400, key: " " });
    assert.deepEqual(
      game.state().events.map((event) => event.tone),
      ["gain"],
    );
  });

  test("a letter that starts no flying word is a typo", () => {
    const game = startGuard();
    game.input({ kind: "key", atMs: spawnTime(0) + 50, key: "#" });
    assert.equal(game.state().events[0]?.text, "-5 Typo");
    assert.equal(game.state().lockedIndex, undefined);
  });

  test("the first letter locks onto a word and a wrong next letter keeps the lock", () => {
    const game = startGuard();
    const word = wordText(0);
    game.input({ kind: "key", atMs: spawnTime(0) + 50, key: word[0] ?? "" });
    game.input({ kind: "key", atMs: spawnTime(0) + 60, key: "#" });
    assert.equal(game.state().lockedIndex, 0);
    assert.equal(game.state().words[0]?.typed, 1);
  });

  test("letting every word through fails", () => {
    const game = startGuard();
    game.advanceTo(spawnTime(LAYOUT.words.length - 1) + SETTINGS.travelMs + 1);
    assert.equal(game.result()?.summary, "Every word got through.");
  });
});
