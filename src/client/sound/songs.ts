import type { RhythmLayout, RhythmState } from "../../game/minigames/rhythm.ts";
import type { Judgement } from "../../game/minigames/timing.ts";
import { audioOutput, runningAudioOutput } from "./audio-output.ts";
import { chordAt, songParts, type Song } from "./song-parts.ts";
import { playVoice, type PlayingVoice } from "./voices.ts";

export type PlayingSong = {
  playHits(state: RhythmState): void;
  stop(): void;
};

const PLUCK_VOLUME: Record<Judgement, number> = { perfect: 0.4, great: 0.32, good: 0.2, miss: 0 };
const PLUCK_SECONDS = 0.45;

export function startSong(song: Song, layout: RhythmLayout, startMs: number): PlayingSong {
  const backing = scheduleBacking(song, layout, startMs);
  let heard: RhythmState["judgements"] = [];

  function pluck(lane: number, judgement: Judgement, atMs: number) {
    const output = runningAudioOutput();
    const hertz = chordAt(song, layout, atMs).lanes[lane];
    if (output === undefined || hertz === undefined || judgement === "miss") {
      return;
    }
    playVoice(
      output,
      {
        kind: "tone",
        wave: song.lute,
        fromHertz: hertz,
        toHertz: hertz,
        seconds: PLUCK_SECONDS,
        volume: PLUCK_VOLUME[judgement],
      },
      output.context.currentTime,
    );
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
    stop() {
      for (const voice of backing) {
        voice.stop();
      }
    },
  };
}

function scheduleBacking(song: Song, layout: RhythmLayout, startMs: number): PlayingVoice[] {
  const output = audioOutput();
  if (output === undefined) {
    return [];
  }
  const songStartSeconds = output.context.currentTime - (performance.now() - startMs) / 1000;
  return songParts(song, layout).map((part) =>
    playVoice(output, part.voice, songStartSeconds + part.atMs / 1000),
  );
}
