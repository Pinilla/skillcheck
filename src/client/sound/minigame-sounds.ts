import type { AbilityMinigame } from "../../game/abilities.ts";
import type { ScoringEvent, ScoringTone } from "../../game/minigames/minigame.ts";
import { playSound, type SoundName } from "./effects.ts";

export type ScoringSounds = {
  playNew(events: readonly ScoringEvent[]): void;
};

type ToneSounds = Partial<Record<ScoringTone, SoundName>>;

const SOUNDS_BY_MINIGAME: Record<AbilityMinigame["kind"], ToneSounds> = {
  operation: { gain: "snip", neutral: "snip", loss: "buzzer" },
  stitching: { gain: "stitch", neutral: "stitch", loss: "buzzer" },
  "quick-draw": { gain: "gunshot", neutral: "gunshot", loss: "ricochet" },
  "fan-the-hammer": { gain: "gunshot", neutral: "gunshot", loss: "ricochet" },
  "called-shot": { gain: "gunshot", neutral: "gunshot", loss: "ricochet" },
  "typing-line": { gain: "word", neutral: "word", loss: "typo" },
  "typing-defense": { gain: "word", neutral: "word", loss: "typo" },
  "typing-burst": { gain: "word", neutral: "word", loss: "typo" },
  whack: { gain: "bonk", neutral: "clang", loss: "whiff" },
  rhythm: {},
  heartbeat: {},
};

export function createScoringSounds(kind: AbilityMinigame["kind"]): ScoringSounds {
  const sounds = SOUNDS_BY_MINIGAME[kind];
  let playedCount = 0;
  return {
    playNew(events) {
      const latest = events[events.length - 1];
      const sound = latest === undefined ? undefined : sounds[latest.tone];
      if (events.length > playedCount && sound !== undefined) {
        playSound(sound);
      }
      playedCount = events.length;
    },
  };
}
