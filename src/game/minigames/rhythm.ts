import type { Effects } from "../effects.ts";
import type { Point } from "../geometry.ts";
import { createRandom, type Random } from "../random.ts";
import {
  createScoringLog,
  failure,
  success,
  toEfficiency,
  type Minigame,
  type MinigameInput,
  type MinigameResult,
  type ScoringEvent,
  type ScoringTone,
} from "./minigame.ts";
import { shuffled } from "./typing.ts";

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

export type Judgement = "perfect" | "great" | "good" | "miss";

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
export const LANE_X = [330, 430, 530, 630] as const;
export const HIT_LINE_Y = 140;
export const NOTE_TRAVEL = 440;

type JudgementRule = {
  judgement: Judgement;
  windowMs: number;
  value: number;
  tone: ScoringTone;
  text: string;
};

const JUDGEMENT_RULES: readonly JudgementRule[] = [
  { judgement: "perfect", windowMs: 50, value: 1, tone: "gain", text: "Perfect" },
  { judgement: "great", windowMs: 100, value: 0.8, tone: "gain", text: "Great" },
  { judgement: "good", windowMs: 150, value: 0.5, tone: "neutral", text: "Good" },
];
const MISS_RULE: JudgementRule = {
  judgement: "miss",
  windowMs: Infinity,
  value: 0,
  tone: "loss",
  text: "Miss",
};
const WIDEST_WINDOW_MS = 150;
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
  const judgements: (JudgementRule | undefined)[] = layout.notes.map(() => undefined);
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
      (note, noteIndex) =>
        judgements[noteIndex] === undefined &&
        note.lane === lane &&
        Math.abs(note.atMs - msIntoSong) <= WIDEST_WINDOW_MS,
    );
    const note = layout.notes[index];
    if (note === undefined) {
      return;
    }
    const offset = Math.abs(note.atMs - msIntoSong);
    const rule = JUDGEMENT_RULES.find((candidate) => offset <= candidate.windowMs) ?? MISS_RULE;
    record(index, rule, atMs);
  }

  function record(index: number, rule: JudgementRule, atMs: number) {
    judgements[index] = rule;
    const lane = layout.notes[index]?.lane ?? 0;
    scoring.add(atMs, rule.text, rule.tone, { x: laneX(lane), y: HIT_LINE_Y - 40 });
    finishIfDone(atMs);
  }

  function missPassedNotes(nowMs: number) {
    const msIntoSong = nowMs - startMs;
    layout.notes.forEach((note, index) => {
      if (judgements[index] === undefined && msIntoSong > note.atMs + WIDEST_WINDOW_MS) {
        record(index, MISS_RULE, nowMs);
      }
    });
  }

  function finishIfDone(nowMs: number) {
    if (result !== undefined || judgements.some((judgement) => judgement === undefined)) {
      return;
    }
    const finalScore = totalValue() / layout.notes.length;
    if (finalScore === 0) {
      result = failure("Missed every note.");
      return;
    }
    scoring.add(nowMs, `Efficiency ${toEfficiency(finalScore)}`, "gain");
    result = success(finalScore, `${countOf("perfect")} perfect, ${countOf("miss")} missed.`);
  }

  function totalValue(): number {
    return judgements.reduce((total, rule) => total + (rule?.value ?? 0), 0);
  }

  function countOf(judgement: Judgement): number {
    return judgements.filter((rule) => rule?.judgement === judgement).length;
  }

  function advanceTo(nowMs: number) {
    latestMs = Math.max(latestMs, nowMs);
    if (result === undefined) {
      missPassedNotes(nowMs);
    }
  }

  function efficiency(): number {
    if (result !== undefined) {
      return toEfficiency(result.score);
    }
    const pending = judgements.filter((rule) => rule === undefined).length;
    return toEfficiency((totalValue() + pending) / layout.notes.length);
  }

  return {
    input,
    advanceTo,
    state: () => ({
      phase: result === undefined ? "playing" : "finished",
      layout,
      judgements: judgements.map((rule) => rule?.judgement),
      msSinceStart: latestMs - startMs,
      lastPressByLane,
      efficiency: efficiency(),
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
