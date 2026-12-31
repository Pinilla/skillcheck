import type { Effects } from "../effects.ts";
import { clampToUnit } from "../geometry.ts";
import { createRandom, shuffled } from "../random.ts";
import { countText } from "../wording.ts";
import {
  createScoringLog,
  failure,
  toEfficiency,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
  type ScoringEvent,
} from "./minigame.ts";
import {
  TYPING_FEEDBACK_POINT,
  createTypoCounter,
  isStraySpace,
  isTypedCharacter,
  sameLetter,
  scrambledWord,
} from "./typing.ts";
import { SMASH_WORDS } from "./word-lists.ts";

export type TypingBurstSettings = {
  readyMs: number;
  durationMs: number;
  targetCharactersPerSecond: number;
  typoPenalty: number;
};

export type TypingBurstLayout = {
  words: string[];
  shownWords: string[];
  targetCharacters: number;
};

export type TypingBurstState = {
  phase: "ready" | "smashing" | "finished";
  layout: TypingBurstLayout;
  wordIndex: number;
  typedInWord: number;
  msSinceLastTypo: number | undefined;
  msLeft: number;
  durationMs: number;
  efficiency: number;
  events: readonly ScoringEvent[];
};

const WORD_QUEUE_LENGTH = 40;

export function typingBurstLayout(
  settings: TypingBurstSettings,
  seed: number,
  effects: Effects,
): TypingBurstLayout {
  const random = createRandom(seed);
  const words: string[] = [];
  while (words.length < WORD_QUEUE_LENGTH) {
    words.push(...shuffled(SMASH_WORDS, random));
  }
  const queue = words.slice(0, WORD_QUEUE_LENGTH);
  return {
    words: queue,
    shownWords: effects.has("confused") ? queue.map((word) => scrambledWord(word, random)) : queue,
    targetCharacters: (settings.durationMs / 1000) * settings.targetCharactersPerSecond,
  };
}

export function createTypingBurst(
  settings: TypingBurstSettings,
  seed: number,
  effects: Effects,
  startMs: number,
): Minigame<TypingBurstState> {
  const layout = typingBurstLayout(settings, seed, effects);
  const smashStartMs = startMs + settings.readyMs;
  const smashEndMs = smashStartMs + settings.durationMs;
  const scoring = createScoringLog();
  const typos = createTypoCounter(scoring, settings.typoPenalty, TYPING_FEEDBACK_POINT);
  let wordIndex = 0;
  let typedInWord = 0;
  let correctCharacters = 0;
  let latestMs = startMs;
  let result: MinigameResult | undefined;

  function input(event: MinigameInput) {
    if (result !== undefined || event.kind !== "key" || !isTypedCharacter(event.key)) {
      return;
    }
    advanceTo(event.atMs);
    if (result !== undefined || event.atMs < smashStartMs) {
      return;
    }
    typeKey(event.key, event.atMs);
  }

  function typeKey(key: string, atMs: number) {
    const word = currentWord();
    if (isStraySpace(key, word[typedInWord])) {
      return;
    }
    if (!sameLetter(key, word[typedInWord])) {
      typos.add(atMs);
      return;
    }
    typedInWord += 1;
    correctCharacters += 1;
    if (typedInWord === word.length) {
      const gain = toEfficiency(word.length / layout.targetCharacters);
      scoring.add(atMs, `+${gain} ${word.toUpperCase()}!`, "gain", TYPING_FEEDBACK_POINT);
      wordIndex = (wordIndex + 1) % layout.words.length;
      typedInWord = 0;
    }
  }

  function currentWord(): string {
    return layout.words[wordIndex] ?? "";
  }

  function score(): number {
    return clampToUnit(correctCharacters / layout.targetCharacters - typos.penalty());
  }

  function finish(nowMs: number) {
    if (correctCharacters === 0) {
      scoring.add(nowMs, "Nothing smashed", "loss", TYPING_FEEDBACK_POINT);
      result = failure("Typed nothing.");
      return;
    }
    const summary = `Smashed ${countText(correctCharacters, "letter")} with ${typos.text()}.`;
    result = scoring.succeed(nowMs, score(), summary, TYPING_FEEDBACK_POINT);
  }

  function advanceTo(nowMs: number) {
    latestMs = Math.max(latestMs, nowMs);
    if (result === undefined && nowMs >= smashEndMs) {
      finish(nowMs);
    }
  }

  function phase(): TypingBurstState["phase"] {
    if (result !== undefined) {
      return "finished";
    }
    return latestMs < smashStartMs ? "ready" : "smashing";
  }

  return {
    input,
    advanceTo,
    state: () => ({
      phase: phase(),
      layout,
      wordIndex,
      typedInWord,
      msSinceLastTypo: typos.msSinceLatest(latestMs),
      msLeft: Math.max(0, smashEndMs - Math.max(latestMs, smashStartMs)),
      durationMs: settings.durationMs,
      efficiency: toEfficiency(result?.score ?? score()),
      events: scoring.events(),
    }),
    result: () => result,
  };
}
