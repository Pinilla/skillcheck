import type { Effects } from "../effects.ts";
import { clamp } from "../geometry.ts";
import { createRandom, pickOne } from "../random.ts";
import {
  createScoringLog,
  secondsText,
  toEfficiency,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
  type ScoringEvent,
} from "./minigame.ts";
import { parTimes, timedScore, type ParTimes } from "./par-time.ts";
import {
  TYPING_FEEDBACK_POINT,
  createTypoCounter,
  isStraySpace,
  isTypedCharacter,
  sameLetter,
  scrambledText,
} from "./typing.ts";
import { INSULT_OPENERS, INSULTS } from "./word-lists.ts";

export type TypingLineSettings = {
  parCharactersPerSecond: number;
  timeLimitFactor: number;
  typoPenalty: number;
  readingMs: number;
};

export type TypingLineLayout = ParTimes & {
  text: string;
  shownText: string;
};

export type TypingLineState = {
  phase: "reading" | "typing" | "finished";
  layout: TypingLineLayout;
  typedCount: number;
  typos: number;
  msSinceLastTypo: number | undefined;
  msSinceStart: number;
  elapsedMs: number;
  efficiency: number;
  events: readonly ScoringEvent[];
};

export function typingLineLayout(
  settings: TypingLineSettings,
  seed: number,
  effects: Effects,
): TypingLineLayout {
  const random = createRandom(seed);
  const text = `${pickOne(INSULT_OPENERS, random)}, ${pickOne(INSULTS, random)}`;
  return {
    text,
    shownText: effects.has("confused") ? scrambledText(text, random) : text,
    ...parTimes(text.length, settings.parCharactersPerSecond, settings.timeLimitFactor),
  };
}

export function createTypingLine(
  settings: TypingLineSettings,
  seed: number,
  effects: Effects,
  startMs: number,
): Minigame<TypingLineState> {
  const layout = typingLineLayout(settings, seed, effects);
  const scoring = createScoringLog();
  const typos = createTypoCounter(scoring, settings.typoPenalty, TYPING_FEEDBACK_POINT);
  let clockStartMs: number | undefined;
  let typedCount = 0;
  let latestMs = startMs;
  let finishedAtMs: number | undefined;
  let result: MinigameResult | undefined;

  function input(event: MinigameInput) {
    if (result !== undefined || event.kind !== "key" || !isTypedCharacter(event.key)) {
      return;
    }
    advanceTo(event.atMs);
    if (result !== undefined) {
      return;
    }
    clockStartMs ??= event.atMs;
    typeKey(event.key, event.atMs);
  }

  function typeKey(key: string, atMs: number) {
    if (isStraySpace(key, layout.text[typedCount])) {
      return;
    }
    if (sameLetter(key, layout.text[typedCount])) {
      typedCount += 1;
      if (typedCount === layout.text.length) {
        finish(atMs);
      }
      return;
    }
    typos.add(atMs);
  }

  function finish(atMs: number) {
    const elapsedMs = elapsedAt(atMs);
    const summary = `Typed it in ${secondsText(elapsedMs)} with ${typos.text()}.`;
    finishedAtMs = atMs;
    result = scoring.succeed(atMs, scoreAt(elapsedMs), summary, TYPING_FEEDBACK_POINT);
  }

  function scoreAt(elapsedMs: number): number {
    const { parTimeMs, timeLimitMs } = layout;
    return timedScore({ elapsedMs, parTimeMs, timeLimitMs, penalty: typos.penalty() });
  }

  function advanceTo(nowMs: number) {
    latestMs = Math.max(latestMs, nowMs);
    if (result !== undefined) {
      return;
    }
    if (clockStartMs === undefined && nowMs - startMs >= settings.readingMs) {
      clockStartMs = startMs + settings.readingMs;
    }
    if (clockStartMs !== undefined && nowMs - clockStartMs > layout.timeLimitMs) {
      finishedAtMs = clockStartMs + layout.timeLimitMs;
      result = scoring.runOutOfTime(nowMs, TYPING_FEEDBACK_POINT);
    }
  }

  function elapsedAt(nowMs: number): number {
    if (clockStartMs === undefined) {
      return 0;
    }
    return clamp(nowMs - clockStartMs, 0, layout.timeLimitMs);
  }

  function phase(): TypingLineState["phase"] {
    if (result !== undefined) {
      return "finished";
    }
    return clockStartMs === undefined ? "reading" : "typing";
  }

  return {
    input,
    advanceTo,
    state: () => ({
      phase: phase(),
      layout,
      typedCount,
      typos: typos.count(),
      msSinceLastTypo: typos.msSinceLatest(latestMs),
      msSinceStart: latestMs - startMs,
      elapsedMs: elapsedAt(finishedAtMs ?? latestMs),
      efficiency: toEfficiency(result?.score ?? scoreAt(elapsedAt(latestMs))),
      events: scoring.events(),
    }),
    result: () => result,
  };
}
