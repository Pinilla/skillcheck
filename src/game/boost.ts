import type { AbilityMinigame } from "./abilities.ts";

type SettingsOf<Kind extends AbilityMinigame["kind"]> = Extract<
  AbilityMinigame,
  { kind: Kind }
>["settings"];

type EasedSettings = {
  [Kind in AbilityMinigame["kind"]]: Partial<Record<keyof SettingsOf<Kind>, "grows" | "shrinks">>;
};

const EASING_PER_POWER = 0.3;

const EASED_SETTINGS: EasedSettings = {
  operation: { corridorWidth: "grows" },
  stitching: { holeRadius: "grows", eyeRadius: "grows" },
  "quick-draw": { targetRadius: "grows", worstReactionMs: "grows" },
  "fan-the-hammer": { targetRadius: "grows", targetLifetimeMs: "grows" },
  "called-shot": { weakSpotRadius: "grows" },
  "typing-line": { parCharactersPerSecond: "shrinks" },
  "typing-defense": { travelMs: "grows" },
  "typing-burst": { targetCharactersPerSecond: "shrinks" },
  whack: { upMs: "grows", quickMs: "grows" },
  rhythm: { beatsPerMinute: "shrinks" },
  heartbeat: {},
};

export function boostedMinigame(minigame: AbilityMinigame, power: number): AbilityMinigame {
  const ease = 1 + EASING_PER_POWER * power;
  const settings: Record<string, unknown> = { ...minigame.settings };
  for (const [name, change] of Object.entries(EASED_SETTINGS[minigame.kind])) {
    const base = Number(settings[name]);
    settings[name] = change === "grows" ? base * ease : base / ease;
  }
  return { ...minigame, settings } as AbilityMinigame;
}
