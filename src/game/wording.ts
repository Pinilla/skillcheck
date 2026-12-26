export function countText(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function countOrNoneText(count: number, singular: string, plural = `${singular}s`): string {
  return count === 0 ? `no ${plural}` : countText(count, singular, plural);
}

export function percentText(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

export function listText(names: readonly string[]): string {
  const last = names.at(-1) ?? "Nobody";
  return names.length < 2 ? last : `${names.slice(0, -1).join(", ")} and ${last}`;
}
