import type { FightSound } from "../../game/fight/state.ts";
import { runningAudioOutput } from "./audio-output.ts";
import { playVoice, type NoiseVoice, type ToneVoice, type Voice } from "./voices.ts";

export type SoundName =
  | FightSound
  | "flame"
  | "imps"
  | "jump"
  | "poof"
  | "gunshot"
  | "ricochet"
  | "typo"
  | "word"
  | "snip"
  | "stitch"
  | "buzzer"
  | "bonk"
  | "clang"
  | "whiff"
  | "tick"
  | "go";

const RECIPES: Record<SoundName, readonly Voice[]> = {
  jump: [tone("sine", 260, 620, 0.14, 0.3)],
  stomp: [tone("sine", 90, 35, 0.35, 0.7), noise("lowpass", 300, 80, 0.25, 0.4)],
  hit: [tone("square", 220, 70, 0.14, 0.22), noise("bandpass", 1800, 500, 0.12, 0.4)],
  hurt: [tone("sawtooth", 260, 90, 0.2, 0.2), noise("lowpass", 900, 200, 0.15, 0.3)],
  bite: [noise("bandpass", 2600, 700, 0.07, 0.6), tone("sawtooth", 150, 45, 0.3, 0.4, 0.05)],
  whip: [noise("highpass", 700, 5000, 0.16, 0.3), tone("sine", 160, 50, 0.2, 0.5, 0.14)],
  roar: [
    tone("sawtooth", 130, 48, 1.3, 0.35),
    tone("square", 87, 39, 1.4, 0.2, 0.04),
    noise("lowpass", 1100, 180, 1.3, 0.5),
  ],
  flame: [noise("lowpass", 2400, 300, 1.1, 0.7), noise("bandpass", 700, 250, 1.2, 0.4)],
  choke: [noise("bandpass", 900, 300, 0.12, 0.5), noise("bandpass", 800, 200, 0.18, 0.5, 0.2)],
  debris: [noise("lowpass", 1400, 120, 0.6, 0.8), tone("sine", 75, 30, 0.5, 0.6)],
  heal: arpeggio([523, 659, 784], 0.07, 0.18),
  shield: [tone("triangle", 330, 660, 0.3, 0.3), tone("sine", 990, 1320, 0.35, 0.12, 0.08)],
  cheer: arpeggio([392, 494, 587, 784], 0.06, 0.16),
  jeer: [tone("square", 330, 300, 0.12, 0.16), tone("square", 262, 196, 0.25, 0.16, 0.14)],
  weaken: [tone("triangle", 440, 165, 0.5, 0.3), tone("sine", 220, 82, 0.6, 0.25, 0.05)],
  imps: [tone("square", 620, 1100, 0.14, 0.2), tone("square", 760, 1350, 0.18, 0.2, 0.12)],
  poof: [noise("bandpass", 1200, 300, 0.25, 0.4), tone("sine", 500, 120, 0.2, 0.2)],
  down: [tone("triangle", 330, 82, 0.7, 0.35), noise("lowpass", 400, 100, 0.3, 0.3, 0.4)],
  revive: arpeggio([262, 392, 523, 784], 0.1, 0.2),
  fail: [tone("sawtooth", 196, 185, 0.16, 0.16), tone("sawtooth", 147, 131, 0.35, 0.16, 0.17)],
  victory: arpeggio([392, 523, 659, 784, 1047], 0.14, 0.24),
  defeat: arpeggio([330, 294, 247, 165], 0.24, 0.22),
  crit: arpeggio([784, 988, 1319], 0.06, 0.2),
  gunshot: [noise("lowpass", 5000, 300, 0.22, 0.8), tone("sine", 180, 45, 0.16, 0.6)],
  ricochet: [noise("lowpass", 3500, 400, 0.14, 0.5), tone("sine", 2400, 900, 0.25, 0.08, 0.06)],
  typo: [tone("square", 150, 120, 0.1, 0.18)],
  word: [tone("triangle", 660, 990, 0.09, 0.25)],
  snip: [noise("highpass", 4000, 6000, 0.04, 0.3), noise("highpass", 3500, 5000, 0.05, 0.3, 0.07)],
  stitch: [noise("highpass", 2500, 5200, 0.09, 0.25), tone("sine", 520, 980, 0.1, 0.16)],
  buzzer: [tone("square", 110, 105, 0.35, 0.28), tone("sawtooth", 117, 111, 0.35, 0.2)],
  bonk: [tone("sine", 420, 130, 0.13, 0.6), noise("lowpass", 1500, 400, 0.05, 0.4)],
  clang: [tone("square", 1250, 1180, 0.2, 0.1), tone("triangle", 1870, 1800, 0.3, 0.2)],
  whiff: [noise("bandpass", 600, 1600, 0.18, 1)],
  tick: [tone("triangle", 440, 440, 0.12, 0.3)],
  go: [tone("triangle", 880, 880, 0.35, 0.32), tone("sine", 440, 440, 0.35, 0.2)],
};

export function playSound(name: SoundName) {
  const output = runningAudioOutput();
  if (output === undefined) {
    return;
  }
  for (const voice of RECIPES[name]) {
    playVoice(output, voice, output.context.currentTime);
  }
}

function tone(
  wave: OscillatorType,
  fromHertz: number,
  toHertz: number,
  seconds: number,
  volume: number,
  delay = 0,
): ToneVoice {
  return { kind: "tone", wave, fromHertz, toHertz, seconds, volume, delay };
}

function noise(
  filter: BiquadFilterType,
  fromHertz: number,
  toHertz: number,
  seconds: number,
  volume: number,
  delay = 0,
): NoiseVoice {
  return { kind: "noise", filter, fromHertz, toHertz, seconds, volume, delay };
}

function arpeggio(notes: readonly number[], gapSeconds: number, volume: number): Voice[] {
  return notes.map((hertz, index) =>
    tone("triangle", hertz, hertz, gapSeconds * 3, volume, index * gapSeconds),
  );
}
