import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { NO_EFFECTS, type Effects } from "../../src/game/effects.ts";
import {
  createTypingLine,
  typingLineLayout,
  type TypingLineSettings,
} from "../../src/game/minigames/typing-line.ts";
import { INSULT_OPENERS, INSULTS } from "../../src/game/minigames/word-lists.ts";

const SEED = 31;
const START_MS = 1000;
const SETTINGS = trashTalkSettings();
const LAYOUT = typingLineLayout(SETTINGS, SEED, NO_EFFECTS);

function trashTalkSettings(): TypingLineSettings {
  const minigame = abilityById("trash-talk")?.minigame;
  assert.equal(minigame?.kind, "typing-line");
  return minigame.settings;
}

function startTrashTalk(effects: Effects = NO_EFFECTS) {
  return createTypingLine(SETTINGS, SEED, effects, START_MS);
}

function typeText(
  game: ReturnType<typeof startTrashTalk>,
  text: string,
  fromMs: number,
  msPerKey: number,
): number {
  let atMs = fromMs;
  for (const key of text) {
    game.input({ kind: "key", atMs, key });
    atMs += msPerKey;
  }
  return atMs;
}

describe("trash talk", () => {
  test("the line is an opener followed by an insult", () => {
    const [opener = "", ...insult] = LAYOUT.text.split(", ");
    assert.ok(INSULT_OPENERS.includes(opener));
    assert.ok(INSULTS.includes(insult.join(", ")));
  });

  test("par time is the insult's length at the par typing speed", () => {
    assert.equal(
      LAYOUT.parTimeMs,
      Math.round((LAYOUT.text.length / SETTINGS.parCharactersPerSecond) * 1000),
    );
  });

  test("typing the whole insult fast with no typos scores 1", () => {
    const game = startTrashTalk();
    typeText(game, LAYOUT.text, START_MS + 100, 50);
    assert.equal(game.result()?.score, 1);
    assert.match(game.result()?.summary ?? "", /^Typed it in .* with no typos\.$/);
  });

  test("typing in capitals counts", () => {
    const game = startTrashTalk();
    typeText(game, LAYOUT.text.toUpperCase(), START_MS + 100, 50);
    assert.equal(game.result()?.failed, false);
  });

  test("each typo costs the typo penalty and is logged", () => {
    const game = startTrashTalk();
    game.input({ kind: "key", atMs: START_MS + 100, key: "#" });
    typeText(game, LAYOUT.text, START_MS + 150, 50);
    assert.equal(game.result()?.score, 1 - SETTINGS.typoPenalty);
    assert.equal(game.state().events[0]?.text, "-5 Typo");
  });

  test("a space where a letter is due is ignored, not a typo", () => {
    const game = startTrashTalk();
    typeText(game, ` ${LAYOUT.text.replace(" ", "  ")}`, START_MS + 100, 50);
    assert.equal(game.result()?.score, 1);
    assert.equal(game.state().typos, 0);
  });

  test("the clock starts on the first key press", () => {
    const game = startTrashTalk();
    game.advanceTo(START_MS + 500);
    assert.equal(game.state().phase, "reading");
    game.input({ kind: "key", atMs: START_MS + 600, key: LAYOUT.text[0] ?? "" });
    assert.equal(game.state().phase, "typing");
  });

  test("the clock starts by itself once the reading time is over", () => {
    const game = startTrashTalk();
    game.advanceTo(START_MS + SETTINGS.readingMs);
    assert.equal(game.state().phase, "typing");
  });

  test("running out of time fails", () => {
    const game = startTrashTalk();
    game.advanceTo(START_MS + SETTINGS.readingMs + LAYOUT.timeLimitMs + 1);
    assert.equal(game.result()?.summary, "Ran out of time.");
  });

  test("with confused on, the shown words are scrambled but the real insult is what counts", () => {
    const confused = typingLineLayout(SETTINGS, SEED, new Set(["confused"]));
    assert.notEqual(confused.shownText, confused.text);
    assert.equal(confused.shownText.length, confused.text.length);
    assert.deepEqual(
      confused.shownText.split(" ").map((word) => word.length),
      confused.text.split(" ").map((word) => word.length),
    );
    const game = startTrashTalk(new Set(["confused"]));
    typeText(game, confused.text, START_MS + 100, 50);
    assert.equal(game.result()?.failed, false);
  });
});
