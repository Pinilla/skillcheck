import type { Effects } from "../effects.ts";
import { clampToUnit } from "../geometry.ts";
import { createRandom } from "../random.ts";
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
  widestWindowMs,
  type Judgement,
  type JudgementRule,
  type TimingWindows,
} from "./timing.ts";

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

const TIMING: TimingWindows = {
  perfect: { windowMs: 60, value: 1 },
  great: { windowMs: 120, value: 0.75 },
  good: { windowMs: 200, value: 0.45 },
};
const TEXT_SPOT = { x: HEART_CENTER.x, y: HEART_CENTER.y - 120 };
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
  const shift = -settings.countInBeats * beatMs;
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
    tapsFromMs: firstBeatMs - widestWindowMs(TIMING),
    endMs: lastBeatMs + widestWindowMs(TIMING),
    blind: effects.has("blind"),
  };
}

function createTapAlong(layout: HeartbeatLayout, startMs: number): Minigame<HeartbeatState> {
  const beats = createJudgedBeats(layout.beatsMs, TIMING);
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
    if (index === undefined) {
      offBeats += 1;
      scoring.penalize(atMs, OFF_BEAT_PENALTY, "Off beat", TEXT_SPOT);
      return;
    }
    announce(beats.judge(index, msIntoSong), atMs);
    finishIfDone(atMs);
  }

  function nearestOpenBeat(msIntoSong: number): number | undefined {
    const offsets = layout.beatsMs
      .map((beatMs, index) => ({ index, offset: Math.abs(beatMs - msIntoSong) }))
      .filter(({ index }) => beats.isInReach(index, msIntoSong))
      .sort((first, second) => first.offset - second.offset);
    return offsets[0]?.index;
  }

  function announce({ text, tone }: JudgementRule, atMs: number) {
    scoring.add(atMs, text, tone, TEXT_SPOT);
  }

  function finishIfDone(nowMs: number) {
    if (!beats.isDone()) {
      return;
    }
    const finalScore = score(0);
    if (finalScore < FAIL_BELOW[layout.part]) {
      scoring.add(nowMs, "Flatline", "loss", TEXT_SPOT);
      result = failure(FAILURE_TEXT[layout.part]);
      return;
    }
    result = scoring.succeed(nowMs, finalScore, summary(), TEXT_SPOT);
  }

  function summary(): string {
    const kept = beats.judgements().filter((judgement) => judgement !== "miss").length;
    return `${KEPT_VERB[layout.part]} ${kept} of ${layout.beatsMs.length} beats.`;
  }

  function score(valueOfOpenBeat: number): number {
    const share = beats.totalValue(valueOfOpenBeat) / Math.max(1, layout.beatsMs.length);
    return clampToUnit(share - offBeats * OFF_BEAT_PENALTY);
  }

  function advanceTo(nowMs: number) {
    latestMs = Math.max(latestMs, nowMs);
    if (result !== undefined) {
      return;
    }
    beats.missPassed(nowMs - startMs).forEach(() => announce(MISS, nowMs));
    finishIfDone(nowMs);
  }

  function phase(): HeartbeatPhase {
    if (result !== undefined) {
      return "finished";
    }
    return latestMs - startMs < layout.tapsFromMs ? "listening" : "tapping";
  }

  return {
    input,
    advanceTo,
    state: () => ({
      phase: phase(),
      layout,
      msSinceStart: latestMs - startMs,
      judgements: beats.judgements(),
      taps,
      efficiency: toEfficiency(result?.score ?? score(1)),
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
