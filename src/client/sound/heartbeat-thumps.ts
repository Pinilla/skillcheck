import { audioOutput } from "./audio-output.ts";
import { scheduleVoices, type PlayingVoice, type ToneVoice } from "./voices.ts";

const THUMP: ToneVoice = {
  kind: "tone",
  wave: "sine",
  fromHertz: 110,
  toHertz: 70,
  seconds: 0.14,
  volume: 0.7,
};

export function startThumps(pulsesMs: readonly number[], startMs: number): PlayingVoice {
  return scheduleVoices(
    audioOutput(),
    pulsesMs.map((atMs) => ({ atMs, voice: THUMP })),
    startMs,
  );
}
