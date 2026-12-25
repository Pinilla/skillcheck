import { audioOutput } from "./audio-output.ts";
import { playVoice, type PlayingVoice, type ToneVoice } from "./voices.ts";

const THUMP: ToneVoice = {
  kind: "tone",
  wave: "sine",
  fromHertz: 110,
  toHertz: 70,
  seconds: 0.14,
  volume: 0.7,
};

export function startThumps(pulsesMs: readonly number[], startMs: number): PlayingVoice {
  const output = audioOutput();
  if (output === undefined) {
    return { stop: () => undefined };
  }
  const startSeconds = output.context.currentTime - (performance.now() - startMs) / 1000;
  const thumps = pulsesMs.map((atMs) => playVoice(output, THUMP, startSeconds + atMs / 1000));
  return {
    stop() {
      for (const thump of thumps) {
        thump.stop();
      }
    },
  };
}
