import { itemAt } from "./lists.ts";

export type Random = {
  next(): number;
  between(min: number, max: number): number;
};

export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    return mulberry32Output(state);
  };
  return {
    next,
    between: (min, max) => min + next() * (max - min),
  };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff);
}

export function shuffled<Item>(items: readonly Item[], random: Random): Item[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const swapWith = Math.floor(random.next() * (index + 1));
    const current = itemAt(copy, index);
    copy[index] = itemAt(copy, swapWith);
    copy[swapWith] = current;
  }
  return copy;
}

export function pickOne<Item>(items: readonly Item[], random: Random): Item {
  return itemAt(items, Math.floor(random.next() * items.length));
}

function mulberry32Output(state: number): number {
  let mixed = Math.imul(state ^ (state >>> 15), state | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
}
