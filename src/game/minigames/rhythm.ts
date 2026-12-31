import type { Effects } from "../effects.ts";
import type { Point } from "../geometry.ts";
import { createRandom, shuffled, type Random } from "../random.ts";
import {
  createScoringLog,
  failure,
  toEfficiency,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
  type ScoringEvent,
} from "./minigame.ts";
import {
  MISS,
  createJudgedBeats,
  type Judgement,
  type JudgementRule,
  type TimingWindows,
} from "./timing.ts";

export type RhythmSettings = {
  beatsPerMinute: number;
  beats: number;
  notesPerBeat: number;
  noteChance: number;
  chordChance: number;
  leadInMs: number;
};

export type RhythmNote = {
  atMs: number;
  lane: number;
  onBeat: boolean;
};

export type RhythmLayout = {
  notes: RhythmNote[];
  beatTimesMs: number[];
  laneKeys: LaneKey[];
  endMs: number;
};

export type RhythmState = {
  phase: "playing" | "finished";
  layout: RhythmLayout;
  judgements: readonly (Judgement | undefined)[];
  msSinceStart: number;
  lastPressByLane: readonly (number | undefined)[];
  efficiency: number;
  events: readonly ScoringEvent[];
};

export const LANE_KEYS = ["ArrowLeft", "ArrowDown", "ArrowUp", "ArrowRight"] as const;
export type LaneKey = (typeof LANE_KEYS)[number];
export const HIT_LINE_Y = 140;
export const NOTE_TRAVEL = 440;

const LANE_X = [330, 430, 530, 630] as const;
const TIMING: TimingWindows = {
  perfect: { windowMs: 50, value: 1 },
  great: { windowMs: 100, value: 0.8 },
  good: { windowMs: 150, value: 0.5 },
};
const AFTER_LAST_NOTE_MS = 400;

export function rhythmLayout(
  settings: RhythmSettings,
  seed: number,
  effects: Effects,
): RhythmLayout {
  const random = createRandom(seed);
  const beatMs = 60_000 / settings.beatsPerMinute;
  const notes = chartNotes(settings, random, beatMs);
  const lastNoteMs = notes[notes.length - 1]?.atMs ?? settings.leadInMs;
  return {
    notes,
    beatTimesMs: Array.from(
      { length: settings.beats },
      (_, beat) => settings.leadInMs + beat * beatMs,
    ),
    laneKeys: effects.has("confused") ? confusedKeys(random) : [...LANE_KEYS],
    endMs: lastNoteMs + AFTER_LAST_NOTE_MS,
  };
}

export function createRhythm(
  settings: RhythmSettings,
  seed: number,
  effects: Effects,
  startMs: number,
): Minigame<RhythmState> {
  const layout = rhythmLayout(settings, seed, effects);
  const beats = createJudgedBeats(
    layout.notes.map(({ atMs }) => atMs),
    TIMING,
  );
  const lastPressByLane: (number | undefined)[] = LANE_KEYS.map(() => undefined);
  const scoring = createScoringLog();
  let latestMs = startMs;
  let result: MinigameResult | undefined;

  function input(event: MinigameInput) {
    if (result !== undefined || event.kind !== "key") {
      return;
    }
    advanceTo(event.atMs);
    const lane = layout.laneKeys.findIndex((key) => key === event.key);
    if (lane < 0 || result !== undefined) {
      return;
    }
    lastPressByLane[lane] = event.atMs - startMs;
    judgePress(lane, event.atMs);
  }

  function judgePress(lane: number, atMs: number) {
    const msIntoSong = atMs - startMs;
    const index = layout.notes.findIndex(
      (note, noteIndex) => note.lane === lane && beats.isInReach(noteIndex, msIntoSong),
    );
    if (index >= 0) {
      announce(beats.judge(index, msIntoSong), lane, atMs);
      finishIfDone(atMs);
    }
  }

  function announce({ text, tone }: JudgementRule, lane: number, atMs: number) {
    scoring.add(atMs, text, tone, { x: laneX(lane), y: HIT_LINE_Y - 40 });
  }

  function finishIfDone(nowMs: number) {
    if (!beats.isDone()) {
      return;
    }
    const finalScore = beats.totalValue(0) / layout.notes.length;
    if (finalScore === 0) {
      result = failure("Missed every note.");
      return;
    }
    const summary = `${countOf("perfect")} perfect, ${countOf("miss")} missed.`;
    result = scoring.succeed(nowMs, finalScore, summary);
  }

  function countOf(wanted: Judgement): number {
    return beats.judgements().filter((judgement) => judgement === wanted).length;
  }

  function advanceTo(nowMs: number) {
    latestMs = Math.max(latestMs, nowMs);
    if (result !== undefined) {
      return;
    }
    for (const index of beats.missPassed(nowMs - startMs)) {
      announce(MISS, layout.notes[index]?.lane ?? 0, nowMs);
    }
    finishIfDone(nowMs);
  }

  return {
    input,
    advanceTo,
    state: () => ({
      phase: result === undefined ? "playing" : "finished",
      layout,
      judgements: beats.judgements(),
      msSinceStart: latestMs - startMs,
      lastPressByLane,
      efficiency: toEfficiency(result?.score ?? beats.totalValue(1) / layout.notes.length),
      events: scoring.events(),
    }),
    result: () => result,
  };
}

export function laneX(lane: number): number {
  return LANE_X[lane] ?? LANE_X[0];
}

export function laneNotePosition(note: RhythmNote, msIntoSong: number, approachMs: number): Point {
  const remaining = (note.atMs - msIntoSong) / approachMs;
  return { x: laneX(note.lane), y: HIT_LINE_Y + NOTE_TRAVEL * remaining };
}

function chartNotes(settings: RhythmSettings, random: Random, beatMs: number): RhythmNote[] {
  const stepMs = beatMs / settings.notesPerBeat;
  const steps = settings.beats * settings.notesPerBeat;
  const notes: RhythmNote[] = [];
  for (let step = 0; step < steps; step++) {
    if (step > 0 && random.next() >= settings.noteChance) {
      continue;
    }
    const atMs = settings.leadInMs + step * stepMs;
    const onBeat = step % settings.notesPerBeat === 0;
    for (const lane of lanesForStep(settings, random)) {
      notes.push({ atMs, lane, onBeat });
    }
  }
  return notes;
}

function lanesForStep(settings: RhythmSettings, random: Random): number[] {
  const lanes = shuffled([0, 1, 2, 3], random);
  const size = random.next() < settings.chordChance ? 2 : 1;
  return lanes.slice(0, size).sort();
}

function confusedKeys(random: Random): LaneKey[] {
  for (let attempt = 0; attempt < 10; attempt++) {
    const keys = shuffled(LANE_KEYS, random);
    if (keys.every((key, lane) => key !== LANE_KEYS[lane])) {
      return keys;
    }
  }
  return [...LANE_KEYS].reverse();
}
