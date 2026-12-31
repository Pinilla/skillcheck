import type { RhythmLayout } from "../../game/minigames/rhythm.ts";
import {
  heldTone,
  type NoiseVoice,
  type TimedVoice,
  type ToneVoice,
  type Voice,
} from "./voices.ts";

type Chord = readonly [root: number, third: number, fifth: number];

export type Song = {
  lute: OscillatorType;
  progressions: readonly (readonly Chord[])[];
  beatsPerChord: number;
  bassWave: OscillatorType;
  padVolume: number;
  kickEvery: number;
  snareEvery: number;
  hats: boolean;
};

export type SoundingChord = {
  bass: number;
  pad: readonly number[];
  lanes: readonly number[];
};

const COUNT_IN_BEATS = 3;
const FALLBACK_BEAT_MS = 500;
const SEMITONES = 12;
const LUTE_OCTAVE = 2 * SEMITONES;

const C_MAJOR: Chord = [48, 52, 55];
const G_MAJOR: Chord = [43, 47, 50];
const F_MAJOR: Chord = [41, 45, 48];
const A_MINOR: Chord = [45, 48, 52];
const D_MINOR: Chord = [38, 41, 45];
const B_FLAT_MAJOR: Chord = [46, 50, 53];

const ANTHEM: Song = {
  lute: "triangle",
  progressions: [
    [...repeated([C_MAJOR, G_MAJOR, A_MINOR, F_MAJOR]), G_MAJOR, C_MAJOR],
    [...repeated([C_MAJOR, A_MINOR, F_MAJOR, G_MAJOR]), F_MAJOR, C_MAJOR],
    [...repeated([A_MINOR, F_MAJOR, C_MAJOR, G_MAJOR]), F_MAJOR, C_MAJOR],
    [...repeated([F_MAJOR, G_MAJOR, C_MAJOR, A_MINOR]), G_MAJOR, C_MAJOR],
  ],
  beatsPerChord: 2,
  bassWave: "square",
  padVolume: 0.05,
  kickEvery: 1,
  snareEvery: 2,
  hats: true,
};

const DIRGE: Song = {
  lute: "sawtooth",
  progressions: [
    [D_MINOR, B_FLAT_MAJOR, F_MAJOR, A_MINOR, B_FLAT_MAJOR, D_MINOR],
    [D_MINOR, F_MAJOR, A_MINOR, B_FLAT_MAJOR, A_MINOR, D_MINOR],
    [D_MINOR, A_MINOR, B_FLAT_MAJOR, F_MAJOR, A_MINOR, D_MINOR],
  ],
  beatsPerChord: 2,
  bassWave: "triangle",
  padVolume: 0.09,
  kickEvery: 2,
  snareEvery: 0,
  hats: false,
};

const CLEANSING_CHORD: Song = {
  lute: "sine",
  progressions: [
    [F_MAJOR, C_MAJOR, D_MINOR, G_MAJOR, A_MINOR, F_MAJOR, G_MAJOR, C_MAJOR],
    [C_MAJOR, F_MAJOR, A_MINOR, G_MAJOR, F_MAJOR, D_MINOR, G_MAJOR, C_MAJOR],
    [A_MINOR, D_MINOR, F_MAJOR, C_MAJOR, D_MINOR, F_MAJOR, G_MAJOR, C_MAJOR],
  ],
  beatsPerChord: 2,
  bassWave: "sine",
  padVolume: 0.1,
  kickEvery: 2,
  snareEvery: 0,
  hats: true,
};

const SONGS: Record<string, Song> = {
  anthem: ANTHEM,
  dirge: DIRGE,
  "cleansing-chord": CLEANSING_CHORD,
};

export function songFor(abilityId: string): Song {
  return SONGS[abilityId] ?? ANTHEM;
}

export function songParts(song: Song, layout: RhythmLayout): TimedVoice[] {
  const beatMs = beatLength(layout);
  return [
    ...countIn(layout, beatMs),
    ...layout.beatTimesMs.flatMap((atMs, beat) => beatParts(song, layout, atMs, beat, beatMs)),
  ];
}

export function chordAt(song: Song, layout: RhythmLayout, atMs: number): SoundingChord {
  const firstBeatMs = layout.beatTimesMs[0] ?? 0;
  const beat = Math.max(0, Math.floor((atMs - firstBeatMs) / beatLength(layout) + 0.01));
  const chords = progressionOf(song, layout);
  const index = Math.floor(beat / song.beatsPerChord) % chords.length;
  const [root, third, fifth] = chords[index] ?? C_MAJOR;
  return {
    bass: hertzOf(root),
    pad: [root, third, fifth].map((note) => hertzOf(note + SEMITONES)),
    lanes: [root, third, fifth, root + SEMITONES].map((note) => hertzOf(note + LUTE_OCTAVE)),
  };
}

function progressionOf({ progressions }: Song, { tune }: RhythmLayout): readonly Chord[] {
  return progressions[Math.floor(tune * progressions.length)] ?? [];
}

function repeated(chords: readonly Chord[]): readonly Chord[] {
  return [...chords, ...chords];
}

function beatLength(layout: RhythmLayout): number {
  const [first, second] = layout.beatTimesMs;
  return first === undefined || second === undefined ? FALLBACK_BEAT_MS : second - first;
}

function countIn(layout: RhythmLayout, beatMs: number): TimedVoice[] {
  const firstBeatMs = layout.beatTimesMs[0] ?? 0;
  return Array.from({ length: COUNT_IN_BEATS }, (_, index) => ({
    atMs: firstBeatMs - (COUNT_IN_BEATS - index) * beatMs,
    voice: heldTone("square", 880, 0.05, 0.08),
  })).filter((part) => part.atMs >= 0);
}

function beatParts(
  song: Song,
  layout: RhythmLayout,
  atMs: number,
  beat: number,
  beatMs: number,
): TimedVoice[] {
  const chord = chordAt(song, layout, atMs);
  const beatSeconds = beatMs / 1000;
  const voices: Voice[] = [heldTone(song.bassWave, chord.bass, beatSeconds * 0.9, 0.16)];
  if (beat % song.beatsPerChord === 0) {
    const padSeconds = beatSeconds * song.beatsPerChord;
    voices.push(
      ...chord.pad.map((hertz) => heldTone("sawtooth", hertz, padSeconds, song.padVolume)),
    );
  }
  if (beat % song.kickEvery === 0) {
    voices.push(KICK);
  }
  if (song.snareEvery > 0 && beat % song.snareEvery === 1) {
    voices.push(SNARE);
  }
  const parts = voices.map((voice) => ({ atMs, voice }));
  return song.hats ? [...parts, { atMs: atMs + beatMs / 2, voice: HAT }] : parts;
}

const KICK: ToneVoice = {
  kind: "tone",
  wave: "sine",
  fromHertz: 140,
  toHertz: 45,
  seconds: 0.18,
  volume: 0.5,
};
const SNARE: NoiseVoice = {
  kind: "noise",
  filter: "bandpass",
  fromHertz: 2200,
  toHertz: 1200,
  seconds: 0.12,
  volume: 0.3,
};
const HAT: NoiseVoice = {
  kind: "noise",
  filter: "highpass",
  fromHertz: 7000,
  toHertz: 8000,
  seconds: 0.04,
  volume: 0.12,
};

function hertzOf(midiNote: number): number {
  return 440 * 2 ** ((midiNote - 69) / 12);
}
