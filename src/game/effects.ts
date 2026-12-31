export type Effect = "confused" | "blind";

export const ALL_EFFECTS: readonly Effect[] = ["confused", "blind"];

export type Effects = ReadonlySet<Effect>;

export const NO_EFFECTS: Effects = new Set();
