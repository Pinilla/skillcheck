import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { NO_EFFECTS } from "../../src/game/effects.ts";
import {
  createTypingBurst,
  typingBurstLayout,
  type TypingBurstSettings,
} from "../../src/game/minigames/typing-burst.ts";

const SEED = 51;
const START_MS = 3000;
const SETTINGS = smashSettings();
const LAYOUT = typingBurstLayout(SETTINGS, SEED, NO_EFFECTS);
const SMASH_STARTS_MS = START_MS + SETTINGS.readyMs;

function smashSettings(): TypingBurstSettings {
  const minigame = abilityById("smash")?.minigame;
  assert.equal(minigame?.kind, "typing-burst");
  return minigame.settings;
}

function startSmash() {
  return createTypingBurst(SETTINGS, SEED, NO_EFFECTS, START_MS);
}

function typeCharacters(game: ReturnType<typeof startSmash>, text: string, fromMs: number) {
  [...text].forEach((key, index) => game.input({ kind: "key", atMs: fromMs + index * 20, key }));
}

function wordsText(count: number): string {
  return LAYOUT.words.slice(0, count).join("");
}

describe("smash", () => {
  test("keys pressed before SMASH appears are ignored", () => {
    const game = startSmash();
    typeCharacters(game, wordsText(1), START_MS + 10);
    assert.equal(game.state().typedInWord, 0);
    assert.equal(game.state().phase, "ready");
  });

  test("a space between words is ignored, not a typo", () => {
    const game = startSmash();
    typeCharacters(game, LAYOUT.words.slice(0, 3).join(" "), SMASH_STARTS_MS + 10);
    assert.equal(game.state().wordIndex, 3);
    assert.deepEqual(
      game.state().events.map((event) => event.tone),
      ["gain", "gain", "gain"],
    );
  });

  test("finishing a word logs its share of efficiency", () => {
    const game = startSmash();
    const word = LAYOUT.words[0] ?? "";
    typeCharacters(game, word, SMASH_STARTS_MS + 10);
    const share = Math.round((word.length / LAYOUT.targetCharacters) * 100);
    assert.equal(game.state().events[0]?.text, `+${share} ${word.toUpperCase()}!`);
    assert.equal(game.state().wordIndex, 1);
  });

  test("efficiency is the letters typed against the target for the time allowed", () => {
    const game = startSmash();
    const text = wordsText(3);
    typeCharacters(game, text, SMASH_STARTS_MS + 10);
    game.advanceTo(SMASH_STARTS_MS + SETTINGS.durationMs);
    assert.equal(game.result()?.score, text.length / LAYOUT.targetCharacters);
  });

  test("each typo costs the typo penalty", () => {
    const game = startSmash();
    const text = wordsText(3);
    game.input({ kind: "key", atMs: SMASH_STARTS_MS + 5, key: "#" });
    typeCharacters(game, text, SMASH_STARTS_MS + 10);
    game.advanceTo(SMASH_STARTS_MS + SETTINGS.durationMs);
    const expected = text.length / LAYOUT.targetCharacters - SETTINGS.typoPenalty;
    assert.ok(Math.abs((game.result()?.score ?? 0) - expected) < 1e-9);
  });

  test("typing nothing fails", () => {
    const game = startSmash();
    game.advanceTo(SMASH_STARTS_MS + SETTINGS.durationMs);
    assert.equal(game.result()?.summary, "Typed nothing.");
  });
});
