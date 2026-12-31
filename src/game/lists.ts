export function itemAt<Item>(items: readonly Item[], index: number): Item {
  const item = items[index];
  if (item === undefined) {
    throw new Error(`the list of ${items.length} has no item ${index}`);
  }
  return item;
}

export function firstOf<Item>(items: readonly Item[]): Item {
  return itemAt(items, 0);
}

export function lastOf<Item>(items: readonly Item[]): Item {
  return itemAt(items, items.length - 1);
}
