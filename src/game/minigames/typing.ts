import type { Point } from "../geometry.ts";
import { shuffled, type Random } from "../random.ts";
import { countOrNoneText } from "../wording.ts";
import type { ScoringLog } from "./minigame.ts";

export type TypoCounter = {
  add(atMs: number): void;
  count(): number;
  penalty(): number;
  msSinceLatest(nowMs: number): number | undefined;
  text(): string;
};

export const TYPING_FEEDBACK_POINT: Point = { x: 480, y: 400 };

export function sameLetter(typed: string, expected: string | undefined): boolean {
  return expected !== undefined && typed.toLowerCase() === expected.toLowerCase();
}

export function isStraySpace(key: string, expected: string | undefined): boolean {
  return key === " " && expected !== " ";
}

export function isTypedCharacter(key: string): boolean {
  return key.length === 1;
}

export function createTypoCounter(
  scoring: ScoringLog,
  penaltyPerTypo: number,
  at: Point,
): TypoCounter {
  let count = 0;
  let latestAtMs: number | undefined;
  return {
    add(atMs) {
      count += 1;
      latestAtMs = atMs;
      scoring.penalize(atMs, penaltyPerTypo, "Typo", at);
    },
    count: () => count,
    penalty: () => count * penaltyPerTypo,
    msSinceLatest: (nowMs) => (latestAtMs === undefined ? undefined : nowMs - latestAtMs),
    text: () => countOrNoneText(count, "typo"),
  };
}

export function scrambledText(text: string, random: Random): string {
  return text
    .split(" ")
    .map((word) => scrambledWord(word, random))
    .join(" ");
}

export function scrambledWord(word: string, random: Random): string {
  const letters = word.replace(/[^a-z]/gi, "");
  if (letters.length < 4 || letters !== word) {
    return word;
  }
  const middle = word.slice(1, -1);
  for (let attempt = 0; attempt < 5; attempt++) {
    const mixed = shuffled([...middle], random).join("");
    if (mixed !== middle) {
      return word[0] + mixed + word[word.length - 1];
    }
  }
  return word;
}
