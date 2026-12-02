import type { Effects } from "../effects.ts";
import { clampToUnit, type Point } from "../geometry.ts";
import { createRandom } from "../random.ts";
import {
  createScoringLog,
  failure,
  success,
  toEfficiency,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
  type ScoringEvent,
} from "./minigame.ts";
import { isStraySpace, isTypedCharacter, sameLetter, scrambledWord, shuffled } from "./typing.ts";
import { GUARD_WORDS } from "./word-lists.ts";

export type TypingDefenseSettings = {
  words: number;
  leadInMs: number;
  spawnIntervalMs: number;
  travelMs: number;
  typoPenalty: number;
};

export type IncomingWord = {
  text: string;
  shownText: string;
  spawnAfterMs: number;
  laneY: number;
};

export type TypingDefenseLayout = {
  words: IncomingWord[];
  travelMs: number;
};

export type IncomingWordStatus = "waiting" | "flying" | "blocked" | "through";

export type IncomingWordState = {
  status: IncomingWordStatus;
  position: Point;
  typed: number;
};

export type TypingDefenseState = {
  phase: "incoming" | "finished";
  layout: TypingDefenseLayout;
  words: readonly IncomingWordState[];
  lockedIndex: number | undefined;
  msSinceLastTypo: number | undefined;
  msSinceStart: number;
  efficiency: number;
  events: readonly ScoringEvent[];
};

export const WORD_START_X = 900;
export const ALLY_POSITION: Point = { x: 90, y: 300 };
const WORD_END_X = 140;
const LANE_TOP = 140;
const LANE_BOTTOM = 470;

export function typingDefenseLayout(
  settings: TypingDefenseSettings,
  seed: number,
  effects: Effects,
): TypingDefenseLayout {
  const random = createRandom(seed);
  const texts = shuffled(GUARD_WORDS, random).slice(0, settings.words);
  return {
    words: texts.map((text, index) => ({
      text,
      shownText: effects.has("confused") ? scrambledWord(text, random) : text,
      spawnAfterMs: settings.leadInMs + index * settings.spawnIntervalMs,
      laneY: random.between(LANE_TOP, LANE_BOTTOM),
    })),
    travelMs: settings.travelMs,
  };
}

export function incomingWordPosition(
  layout: TypingDefenseLayout,
  word: IncomingWord,
  msSinceStart: number,
): Point {
  const progress = clampToUnit((msSinceStart - word.spawnAfterMs) / layout.travelMs);
  return { x: WORD_START_X + (WORD_END_X - WORD_START_X) * progress, y: word.laneY };
}

export function createTypingDefense(
  settings: TypingDefenseSettings,
  seed: number,
  effects: Effects,
  startMs: number,
): Minigame<TypingDefenseState> {
  const layout = typingDefenseLayout(settings, seed, effects);
  const blocked = new Set<number>();
  const through = new Set<number>();
  const typed = layout.words.map(() => 0);
  const scoring = createScoringLog();
  let lockedIndex: number | undefined;
  let typos = 0;
  let lastTypoAtMs: number | undefined;
  let latestMs = startMs;
  let result: MinigameResult | undefined;

  function input(event: MinigameInput) {
    if (result !== undefined || event.kind !== "key" || !isTypedCharacter(event.key)) {
      return;
    }
    advanceTo(event.atMs);
    if (result !== undefined) {
      return;
    }
    typeKey(event.key, event.atMs);
  }

  function typeKey(key: string, atMs: number) {
    if (isStraySpace(key, nextLetterOfLockedWord())) {
      return;
    }
    lockedIndex ??= wordStartingWith(key, atMs);
    if (
      lockedIndex === undefined ||
      !sameLetter(key, wordAt(lockedIndex).text[typed[lockedIndex] ?? 0])
    ) {
      registerTypo(atMs);
      return;
    }
    const index = lockedIndex;
    typed[index] = (typed[index] ?? 0) + 1;
    if (typed[index] === wordAt(index).text.length) {
      block(index, atMs);
    }
  }

  function nextLetterOfLockedWord(): string | undefined {
    return lockedIndex === undefined
      ? undefined
      : wordAt(lockedIndex).text[typed[lockedIndex] ?? 0];
  }

  function wordStartingWith(key: string, atMs: number): number | undefined {
    const flying = layout.words
      .map((word, index) => ({ word, index }))
      .filter(({ index }) => isFlying(index, atMs))
      .filter(({ word }) => sameLetter(key, word.text[0]))
      .sort((first, second) => first.word.spawnAfterMs - second.word.spawnAfterMs);
    return flying[0]?.index;
  }

  function registerTypo(atMs: number) {
    typos += 1;
    lastTypoAtMs = atMs;
    scoring.add(atMs, `-${toEfficiency(settings.typoPenalty)} Typo`, "loss", ALLY_POSITION);
  }

  function block(index: number, atMs: number) {
    blocked.add(index);
    lockedIndex = undefined;
    scoring.add(atMs, "Blocked", "gain", positionOf(index, atMs));
    finishIfDone(atMs);
  }

  function letThrough(index: number, nowMs: number) {
    through.add(index);
    if (lockedIndex === index) {
      lockedIndex = undefined;
    }
    const cost = toEfficiency(1 / layout.words.length);
    scoring.add(nowMs, `-${cost} Got through`, "loss", ALLY_POSITION);
  }

  function finishIfDone(nowMs: number) {
    if (blocked.size + through.size < layout.words.length) {
      return;
    }
    if (blocked.size === 0) {
      result = failure("Every word got through.");
      return;
    }
    const finalScore = score();
    scoring.add(nowMs, `Efficiency ${toEfficiency(finalScore)}`, "gain");
    result = success(
      finalScore,
      `Blocked ${blocked.size} of ${layout.words.length} words with ${typos} typos.`,
    );
  }

  function score(): number {
    const stoppedShare = (layout.words.length - through.size) / layout.words.length;
    return clampToUnit(stoppedShare - typos * settings.typoPenalty);
  }

  function advanceTo(nowMs: number) {
    latestMs = Math.max(latestMs, nowMs);
    if (result !== undefined) {
      return;
    }
    layout.words.forEach((word, index) => {
      const arrived = nowMs - startMs >= word.spawnAfterMs + layout.travelMs;
      if (arrived && !blocked.has(index) && !through.has(index)) {
        letThrough(index, nowMs);
      }
    });
    finishIfDone(nowMs);
  }

  function isFlying(index: number, atMs: number): boolean {
    return statusOf(index, atMs) === "flying";
  }

  function statusOf(index: number, atMs: number): IncomingWordStatus {
    if (blocked.has(index)) {
      return "blocked";
    }
    if (through.has(index)) {
      return "through";
    }
    return atMs - startMs >= wordAt(index).spawnAfterMs ? "flying" : "waiting";
  }

  function positionOf(index: number, atMs: number): Point {
    return incomingWordPosition(layout, wordAt(index), atMs - startMs);
  }

  function wordAt(index: number): IncomingWord {
    const word = layout.words[index];
    if (word === undefined) {
      throw new Error(`no incoming word ${index}`);
    }
    return word;
  }

  return {
    input,
    advanceTo,
    state: () => ({
      phase: result === undefined ? "incoming" : "finished",
      layout,
      words: layout.words.map((_, index) => ({
        status: statusOf(index, latestMs),
        position: positionOf(index, latestMs),
        typed: typed[index] ?? 0,
      })),
      lockedIndex,
      msSinceLastTypo: lastTypoAtMs === undefined ? undefined : latestMs - lastTypoAtMs,
      msSinceStart: latestMs - startMs,
      efficiency: toEfficiency(result?.score ?? score()),
      events: scoring.events(),
    }),
    result: () => result,
  };
}
