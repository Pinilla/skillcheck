import type { AbilityMinigame } from "./abilities.ts";

const EASING_PER_POWER = 0.3;

export function boostedMinigame(minigame: AbilityMinigame, power: number): AbilityMinigame {
  const ease = 1 + EASING_PER_POWER * power;
  switch (minigame.kind) {
    case "operation":
      return {
        kind: "operation",
        settings: { ...minigame.settings, corridorWidth: minigame.settings.corridorWidth * ease },
      };
    case "stitching":
      return {
        kind: "stitching",
        settings: {
          ...minigame.settings,
          holeRadius: minigame.settings.holeRadius * ease,
          eyeRadius: minigame.settings.eyeRadius * ease,
        },
      };
    case "quick-draw":
      return {
        kind: "quick-draw",
        settings: {
          ...minigame.settings,
          targetRadius: minigame.settings.targetRadius * ease,
          worstReactionMs: minigame.settings.worstReactionMs * ease,
        },
      };
    case "fan-the-hammer":
      return {
        kind: "fan-the-hammer",
        settings: {
          ...minigame.settings,
          targetRadius: minigame.settings.targetRadius * ease,
          targetLifetimeMs: minigame.settings.targetLifetimeMs * ease,
        },
      };
    case "called-shot":
      return {
        kind: "called-shot",
        settings: { ...minigame.settings, weakSpotRadius: minigame.settings.weakSpotRadius * ease },
      };
    case "typing-line":
      return {
        kind: "typing-line",
        settings: {
          ...minigame.settings,
          parCharactersPerSecond: minigame.settings.parCharactersPerSecond / ease,
        },
      };
    case "typing-defense":
      return {
        kind: "typing-defense",
        settings: { ...minigame.settings, travelMs: minigame.settings.travelMs * ease },
      };
    case "typing-burst":
      return {
        kind: "typing-burst",
        settings: {
          ...minigame.settings,
          targetCharactersPerSecond: minigame.settings.targetCharactersPerSecond / ease,
        },
      };
    case "whack":
      return {
        kind: "whack",
        settings: {
          ...minigame.settings,
          upMs: minigame.settings.upMs * ease,
          quickMs: minigame.settings.quickMs * ease,
        },
      };
    case "rhythm":
      return {
        kind: "rhythm",
        settings: {
          ...minigame.settings,
          beatsPerMinute: minigame.settings.beatsPerMinute / ease,
        },
      };
    case "heartbeat":
      return minigame;
  }
}
