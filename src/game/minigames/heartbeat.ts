import type { Effects } from "../effects.ts";
import { clampToUnit } from "../geometry.ts";
import { createRandom } from "../random.ts";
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
import type { Judgement } from "./rhythm.ts";

export type HeartbeatSettings = {
  minBeatsPerMinute: number;
  maxBeatsPerMinute: number;
  leadInMs: number;
  countInBeats: number;
  tapBeats: number;
  listenBeats: number;
};

export type HeartbeatPart = "lead" | "follow";

export type HeartbeatLayout = {
  part: HeartbeatPart;
  beatsPerMinute: number;
  pulsesMs: number[];
  beatsMs: number[];
  tapsFromMs: number;
  endMs: number;
  blind: boolean;
};

export type HeartbeatPhase = "listening" | "tapping" | "finished";

export type HeartbeatState = {
  phase: HeartbeatPhase;
  layout: HeartbeatLayout;
  msSinceStart: number;
  judgements: readonly (Judgement | undefined)[];
  taps: readonly number[];
  efficiency: number;
  events: readonly ScoringEvent[];
};

export const HEART_CENTER = { x: 480, y: 250 };
export const BEAT_ROW_Y = 440;

type JudgementRule = {
  judgement: Judgement;
  windowMs: number;
  value: number;
  tone: ScoringTone;
  text: string;
};

const JUDGEMENT_RULES: readonly JudgementRule[] = [
  { judgement: "perfect", windowMs: 60, value: 1, tone: "gain", text: "Perfect" },
  { judgement: "great", windowMs: 120, value: 0.75, tone: "gain", text: "Great" },
  { judgement: "good", windowMs: 200, value: 0.45, tone: "neutral", text: "Good" },
];
const MISS_RULE: JudgementRule = {
  judgement: "miss",
  windowMs: Infinity,
  value: 0,
  tone: "loss",
  text: "Miss",
};
const WIDEST_WINDOW_MS = 200;
const OFF_BEAT_PENALTY = 0.05;
const TAP_KEY = " ";
const FAIL_BELOW: Record<HeartbeatPart, number> = { lead: 0.05, follow: 0.3 };
const FAILURE_TEXT: Record<HeartbeatPart, string> = {
  lead: "Never found the beat.",
  follow: "The heartbeat never caught.",
};
const KEPT_VERB: Record<HeartbeatPart, string> = { lead: "Kept", follow: "Matched" };

export function heartbeatLeadLayout(
  settings: HeartbeatSettings,
  seed: number,
  effects: Effects,
): HeartbeatLayout {
  const beatMs = beatLength(settings, seed);
  const pulsesMs = Array.from(
    { length: settings.countInBeats + settings.tapBeats },
    (_, beat) => settings.leadInMs + beat * beatMs,
  );
  return layoutFor(
    "lead",
    settings,
    seed,
    effects,
    pulsesMs,
    pulsesMs.slice(settings.countInBeats),
  );
}

export function heartbeatFollowLayout(
  settings: HeartbeatSettings,
  seed: number,
  effects: Effects,
  leadTaps: readonly number[],
): HeartbeatLayout {
  const beatMs = beatLength(settings, seed);
  const leadFirstBeatMs = settings.leadInMs + settings.countInBeats * beatMs;
  const shift = settings.leadInMs - leadFirstBeatMs;
  const beatsMs = Array.from(
    { length: settings.tapBeats - settings.listenBeats },
    (_, beat) => settings.leadInMs + (settings.listenBeats + beat) * beatMs,
  );
  const pulsesMs = leadTaps.map((tap) => tap + shift).filter((pulse) => pulse >= 0);
  return layoutFor("follow", settings, seed, effects, pulsesMs, beatsMs);
}

export function createHeartbeatLead(
  settings: HeartbeatSettings,
  seed: number,
  effects: Effects,
  startMs: number,
): Minigame<HeartbeatState> {
  return createTapAlong(heartbeatLeadLayout(settings, seed, effects), startMs);
}

export function createHeartbeatFollow(
  settings: HeartbeatSettings,
  seed: number,
  effects: Effects,
  startMs: number,
  leadTaps: readonly number[],
): Minigame<HeartbeatState> {
  return createTapAlong(heartbeatFollowLayout(settings, seed, effects, leadTaps), startMs);
}

export function beatRowX(beat: number, beats: number): number {
  const spacing = Math.min(56, 640 / Math.max(1, beats));
  return HEART_CENTER.x + (beat - (beats - 1) / 2) * spacing;
}

function beatLength(settings: HeartbeatSettings, seed: number): number {
  const beatsPerMinute = Math.round(
    createRandom(seed).between(settings.minBeatsPerMinute, settings.maxBeatsPerMinute),
  );
  return 60_000 / beatsPerMinute;
}

function layoutFor(
  part: HeartbeatPart,
  settings: HeartbeatSettings,
  seed: number,
  effects: Effects,
  pulsesMs: number[],
  beatsMs: number[],
): HeartbeatLayout {
  const firstBeatMs = beatsMs[0] ?? settings.leadInMs;
  const lastBeatMs = beatsMs[beatsMs.length - 1] ?? settings.leadInMs;
  return {
    part,
    beatsPerMinute: Math.round(60_000 / beatLength(settings, seed)),
    pulsesMs,
    beatsMs,
    tapsFromMs: firstBeatMs - WIDEST_WINDOW_MS,
    endMs: lastBeatMs + WIDEST_WINDOW_MS,
    blind: effects.has("blind"),
  };
}

function createTapAlong(layout: HeartbeatLayout, startMs: number): Minigame<HeartbeatState> {
  const judgements: (JudgementRule | undefined)[] = layout.beatsMs.map(() => undefined);
  const taps: number[] = [];
  const scoring = createScoringLog();
  let offBeats = 0;
  let latestMs = startMs;
  let result: MinigameResult | undefined;

  function input(event: MinigameInput) {
    if (result !== undefined || !isTap(event)) {
      return;
    }
    advanceTo(event.atMs);
    const msIntoSong = event.atMs - startMs;
    if (result !== undefined || msIntoSong < layout.tapsFromMs) {
      return;
    }
    taps.push(msIntoSong);
    judgeTap(msIntoSong, event.atMs);
  }

  function judgeTap(msIntoSong: number, atMs: number) {
    const index = nearestOpenBeat(msIntoSong);
    const beatMs = layout.beatsMs[index];
    if (beatMs === undefined) {
      offBeats += 1;
      scoring.add(atMs, `-${toEfficiency(OFF_BEAT_PENALTY)} Off beat`, "loss", textSpot());
      return;
    }
    const offset = Math.abs(beatMs - msIntoSong);
    const rule = JUDGEMENT_RULES.find((candidate) => offset <= candidate.windowMs) ?? MISS_RULE;
    record(index, rule, atMs);
  }

  function nearestOpenBeat(msIntoSong: number): number {
    let nearest = -1;
    layout.beatsMs.forEach((beatMs, index) => {
      const offset = Math.abs(beatMs - msIntoSong);
      const best = layout.beatsMs[nearest];
      if (
        judgements[index] === undefined &&
        offset <= WIDEST_WINDOW_MS &&
        (best === undefined || offset < Math.abs(best - msIntoSong))
      ) {
        nearest = index;
      }
    });
    return nearest;
  }

  function record(index: number, rule: JudgementRule, atMs: number) {
    judgements[index] = rule;
    scoring.add(atMs, rule.text, rule.tone, textSpot());
    finishIfDone(atMs);
  }

  function missPassedBeats(nowMs: number) {
    const msIntoSong = nowMs - startMs;
    layout.beatsMs.forEach((beatMs, index) => {
      if (judgements[index] === undefined && msIntoSong > beatMs + WIDEST_WINDOW_MS) {
        record(index, MISS_RULE, nowMs);
      }
    });
  }

  function finishIfDone(nowMs: number) {
    if (result !== undefined || judgements.some((judgement) => judgement === undefined)) {
      return;
    }
    const finalScore = score(0);
    if (finalScore < FAIL_BELOW[layout.part]) {
      scoring.add(nowMs, "Flatline", "loss", textSpot());
      result = failure(FAILURE_TEXT[layout.part]);
      return;
    }
    scoring.add(nowMs, `Efficiency ${toEfficiency(finalScore)}`, "gain", textSpot());
    result = success(finalScore, summary());
  }

  function summary(): string {
    const kept = judgements.filter((rule) => rule !== undefined && rule.value > 0).length;
    return `${KEPT_VERB[layout.part]} ${kept} of ${layout.beatsMs.length} beats.`;
  }

  function score(pendingValue: number): number {
    const value = judgements.reduce((total, rule) => total + (rule?.value ?? pendingValue), 0);
    return clampToUnit(value / Math.max(1, layout.beatsMs.length) - offBeats * OFF_BEAT_PENALTY);
  }

  function advanceTo(nowMs: number) {
    latestMs = Math.max(latestMs, nowMs);
    if (result === undefined) {
      missPassedBeats(nowMs);
    }
  }

  function phase(): HeartbeatPhase {
    if (result !== undefined) {
      return "finished";
    }
    return latestMs - startMs < layout.tapsFromMs ? "listening" : "tapping";
  }

  function efficiency(): number {
    return toEfficiency(result === undefined ? score(1) : result.score);
  }

  return {
    input,
    advanceTo,
    state: () => ({
      phase: phase(),
      layout,
      msSinceStart: latestMs - startMs,
      judgements: judgements.map((rule) => rule?.judgement),
      taps,
      efficiency: efficiency(),
      events: scoring.events(),
    }),
    result: () => result,
  };
}

function isTap(event: MinigameInput): boolean {
  if (event.kind === "key") {
    return event.key === TAP_KEY;
  }
  return event.kind === "press";
}

function textSpot() {
  return { x: HEART_CENTER.x, y: HEART_CENTER.y - 120 };
}
