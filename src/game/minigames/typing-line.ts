import type { Effects } from "../effects.ts";
import { clampToUnit } from "../geometry.ts";
import { createRandom } from "../random.ts";
import {
  createScoringLog,
  failure,
  secondsText,
  speedScore,
  success,
  toEfficiency,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
  type ScoringEvent,
} from "./minigame.ts";
import {
  TYPING_FEEDBACK_POINT,
  isStraySpace,
  isTypedCharacter,
  pickOne,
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

export type TypingLineLayout = {
  text: string;
  shownText: string;
  parTimeMs: number;
  timeLimitMs: number;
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

const BASE_SCORE_FOR_FINISHING = 0.4;

export function typingLineLayout(
  settings: TypingLineSettings,
  seed: number,
  effects: Effects,
): TypingLineLayout {
  const random = createRandom(seed);
  const text = `${pickOne(INSULT_OPENERS, random)}, ${pickOne(INSULTS, random)}`;
  const parTimeMs = Math.round((text.length / settings.parCharactersPerSecond) * 1000);
  return {
    text,
    shownText: effects.has("confused") ? scrambledText(text, random) : text,
    parTimeMs,
    timeLimitMs: Math.round(parTimeMs * settings.timeLimitFactor),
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
  let clockStartMs: number | undefined;
  let typedCount = 0;
  let typos = 0;
  let lastTypoAtMs: number | undefined;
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
    typos += 1;
    lastTypoAtMs = atMs;
    scoring.add(atMs, `-${toEfficiency(settings.typoPenalty)} Typo`, "loss", TYPING_FEEDBACK_POINT);
  }

  function finish(atMs: number) {
    const elapsed = elapsedAt(atMs);
    const score = scoreAt(elapsed);
    finishedAtMs = atMs;
    scoring.add(atMs, `Efficiency ${toEfficiency(score)}`, "gain", TYPING_FEEDBACK_POINT);
    result = success(score, `Typed it in ${secondsText(elapsed)} with ${typosText()}.`);
  }

  function typosText(): string {
    if (typos === 0) {
      return "no typos";
    }
    return typos === 1 ? "1 typo" : `${typos} typos`;
  }

  function scoreAt(elapsedMs: number): number {
    const speed = speedScore(elapsedMs, layout.parTimeMs, layout.timeLimitMs);
    return clampToUnit(
      BASE_SCORE_FOR_FINISHING +
        (1 - BASE_SCORE_FOR_FINISHING) * speed -
        typos * settings.typoPenalty,
    );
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
      scoring.add(nowMs, "Out of time!", "loss", TYPING_FEEDBACK_POINT);
      result = failure("Ran out of time.");
    }
  }

  function elapsedAt(nowMs: number): number {
    if (clockStartMs === undefined) {
      return 0;
    }
    return Math.min(layout.timeLimitMs, Math.max(0, nowMs - clockStartMs));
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
      typos,
      msSinceLastTypo: lastTypoAtMs === undefined ? undefined : latestMs - lastTypoAtMs,
      msSinceStart: latestMs - startMs,
      elapsedMs: elapsedAt(finishedAtMs ?? latestMs),
      efficiency:
        result === undefined
          ? toEfficiency(scoreAt(elapsedAt(latestMs)))
          : toEfficiency(result.score),
      events: scoring.events(),
    }),
    result: () => result,
  };
}
