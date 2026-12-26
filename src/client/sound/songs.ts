import type { RhythmLayout, RhythmState } from "../../game/minigames/rhythm.ts";
import type { Judgement } from "../../game/minigames/timing.ts";
import { audioOutput, runningAudioOutput } from "./audio-output.ts";
import { chordAt, songParts, type Song } from "./song-parts.ts";
import { heldTone, playVoice, scheduleVoices } from "./voices.ts";

export type PlayingSong = {
  playHits(state: RhythmState): void;
  stop(): void;
};

const PLUCK_VOLUME: Record<Judgement, number> = { perfect: 0.4, great: 0.32, good: 0.2, miss: 0 };
const PLUCK_SECONDS = 0.45;

export function startSong(song: Song, layout: RhythmLayout, startMs: number): PlayingSong {
  const backing = scheduleVoices(audioOutput(), songParts(song, layout), startMs);
  let heard: RhythmState["judgements"] = [];

  function pluck(lane: number, judgement: Judgement, atMs: number) {
    const output = runningAudioOutput();
    const hertz = chordAt(song, layout, atMs).lanes[lane];
    if (output === undefined || hertz === undefined || judgement === "miss") {
      return;
    }
    const voice = heldTone(song.lute, hertz, PLUCK_SECONDS, PLUCK_VOLUME[judgement]);
    playVoice(output, voice, output.context.currentTime);
  }

  return {
    playHits(state) {
      state.judgements.forEach((judgement, index) => {
        const note = layout.notes[index];
        if (judgement !== undefined && heard[index] === undefined && note !== undefined) {
          pluck(note.lane, judgement, note.atMs);
        }
      });
      heard = [...state.judgements];
    },
    stop: () => backing.stop(),
  };
}
