import type { Point } from "../geometry.ts";
import type { Random } from "../random.ts";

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

export function shuffled<Item>(items: readonly Item[], random: Random): Item[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const swapWith = Math.floor(random.next() * (index + 1));
    const current = copy[index];
    const other = copy[swapWith];
    if (current !== undefined && other !== undefined) {
      copy[index] = other;
      copy[swapWith] = current;
    }
  }
  return copy;
}

export function pickOne<Item>(items: readonly Item[], random: Random): Item {
  const item = items[Math.floor(random.next() * items.length)];
  if (item === undefined) {
    throw new Error("cannot pick from an empty list");
  }
  return item;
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
