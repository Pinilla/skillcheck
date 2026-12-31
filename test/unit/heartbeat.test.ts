import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { REVIVE } from "../../src/game/abilities.ts";
import { NO_EFFECTS } from "../../src/game/effects.ts";
import {
  createHeartbeatFollow,
  createHeartbeatLead,
  heartbeatFollowLayout,
  heartbeatLeadLayout,
  type HeartbeatSettings,
} from "../../src/game/minigames/heartbeat.ts";
import type { Minigame, MinigameState } from "../../src/game/minigames/minigame.ts";

const SEED = 77;
const START_MS = 9000;

function reviveSettings(): HeartbeatSettings {
  assert.equal(REVIVE.minigame.kind, "heartbeat");
  return REVIVE.minigame.settings;
}

const SETTINGS = reviveSettings();
const LEAD = heartbeatLeadLayout(SETTINGS, SEED, NO_EFFECTS);

function tapAt(game: Minigame<MinigameState>, msIntoSong: number) {
  game.input({ kind: "key", atMs: START_MS + msIntoSong, key: " " });
}

function leadTapsOffBy(offsetMs: number): number[] {
  return LEAD.beatsMs.map((beat) => beat + offsetMs);
}

type FollowLayout = ReturnType<typeof heartbeatFollowLayout>;

function leaderPulsesToTap(layout: FollowLayout): number[] {
  return layout.pulsesMs.slice(SETTINGS.listenBeats);
}

function realBeats(layout: FollowLayout): number[] {
  return layout.beatsMs;
}

function followTaps(leadTaps: readonly number[], tapsFor: (layout: FollowLayout) => number[]) {
  const layout = heartbeatFollowLayout(SETTINGS, SEED, NO_EFFECTS, leadTaps);
  const game = createHeartbeatFollow(SETTINGS, SEED, NO_EFFECTS, START_MS, leadTaps);
  for (const time of tapsFor(layout)) {
    tapAt(game, time);
  }
  game.advanceTo(START_MS + layout.endMs + 1);
  return game;
}

describe("heartbeat lead", () => {
  test("the tempo comes from the seed and stays inside the allowed range", () => {
    assert.deepEqual(
      heartbeatLeadLayout(SETTINGS, 5, NO_EFFECTS),
      heartbeatLeadLayout(SETTINGS, 5, NO_EFFECTS),
    );
    assert.ok(LEAD.beatsPerMinute >= SETTINGS.minBeatsPerMinute);
    assert.ok(LEAD.beatsPerMinute <= SETTINGS.maxBeatsPerMinute);
  });

  test("the heart pulses through the count-in and every beat to tap", () => {
    assert.equal(LEAD.pulsesMs.length, SETTINGS.countInBeats + SETTINGS.tapBeats);
    assert.equal(LEAD.beatsMs.length, SETTINGS.tapBeats);
    assert.equal(LEAD.beatsMs[0], LEAD.pulsesMs[SETTINGS.countInBeats]);
  });

  test("tapping on every beat scores 100", () => {
    const game = createHeartbeatLead(SETTINGS, SEED, NO_EFFECTS, START_MS);
    for (const beat of LEAD.beatsMs) {
      tapAt(game, beat);
    }
    assert.equal(game.result()?.score, 1);
    assert.equal(
      game.result()?.summary,
      `Kept ${SETTINGS.tapBeats} of ${SETTINGS.tapBeats} beats.`,
    );
  });

  test("taps during the count-in are ignored and not recorded", () => {
    const game = createHeartbeatLead(SETTINGS, SEED, NO_EFFECTS, START_MS);
    tapAt(game, LEAD.pulsesMs[0] ?? 0);
    assert.deepEqual(game.state().taps, []);
    assert.equal(game.state().phase, "listening");
  });

  test("every tap in the tapping window is recorded for the reviver", () => {
    const game = createHeartbeatLead(SETTINGS, SEED, NO_EFFECTS, START_MS);
    const taps = leadTapsOffBy(30);
    for (const tap of taps) {
      tapAt(game, tap);
    }
    const recorded = game.state().taps;
    assert.equal(recorded.length, taps.length);
    recorded.forEach((tap, index) => assert.ok(Math.abs(tap - (taps[index] ?? 0)) < 1e-6));
  });

  test("a tap far from any beat costs efficiency as an off beat", () => {
    const game = createHeartbeatLead(SETTINGS, SEED, NO_EFFECTS, START_MS);
    const firstBeat = LEAD.beatsMs[0] ?? 0;
    const secondBeat = LEAD.beatsMs[1] ?? 0;
    tapAt(game, firstBeat);
    tapAt(game, (firstBeat + secondBeat) / 2);
    assert.ok(game.state().events.some((event) => event.text === "-5 Off beat"));
  });

  test("never tapping fails once the last beat has passed", () => {
    const game = createHeartbeatLead(SETTINGS, SEED, NO_EFFECTS, START_MS);
    game.advanceTo(START_MS + LEAD.endMs + 1);
    assert.equal(game.result()?.failed, true);
  });
});

describe("heartbeat follow", () => {
  test("the reviver hears the leader's taps at the same spacing", () => {
    const leadTaps = leadTapsOffBy(40);
    const layout = heartbeatFollowLayout(SETTINGS, SEED, NO_EFFECTS, leadTaps);
    const gaps = (times: readonly number[]) =>
      times.slice(1).map((time, index) => time - (times[index] ?? 0));
    assert.deepEqual(gaps(layout.pulsesMs), gaps(leadTaps));
  });

  test("the reviver only taps the beats after the listening ones", () => {
    const layout = heartbeatFollowLayout(SETTINGS, SEED, NO_EFFECTS, leadTapsOffBy(0));
    assert.equal(layout.beatsMs.length, SETTINGS.tapBeats - SETTINGS.listenBeats);
    assert.equal(layout.beatsMs[0], layout.pulsesMs[SETTINGS.listenBeats]);
  });

  test("matching a steady leader exactly scores 100", () => {
    const game = followTaps(leadTapsOffBy(0), leaderPulsesToTap);
    assert.equal(game.result()?.score, 1);
  });

  test("the reviver is judged on the real heartbeat, so a late leader drags the score down", () => {
    const game = followTaps(leadTapsOffBy(110), leaderPulsesToTap);
    assert.ok((game.result()?.score ?? 1) < 1);
    assert.ok(game.state().judgements.every((judgement) => judgement === "great"));
  });

  test("a reviver who keeps the real tempo scores well even when the leader drifted", () => {
    const game = followTaps(leadTapsOffBy(110), realBeats);
    assert.equal(game.result()?.score, 1);
  });

  test("a reviver who never taps leaves the teammate down", () => {
    const leadTaps = leadTapsOffBy(0);
    const layout = heartbeatFollowLayout(SETTINGS, SEED, NO_EFFECTS, leadTaps);
    const game = createHeartbeatFollow(SETTINGS, SEED, NO_EFFECTS, START_MS, leadTaps);
    game.advanceTo(START_MS + layout.endMs + 1);
    assert.equal(game.result()?.failed, true);
    assert.equal(game.result()?.summary, "The heartbeat never caught.");
  });
});
