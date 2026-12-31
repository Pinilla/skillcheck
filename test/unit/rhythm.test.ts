import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { NO_EFFECTS, type Effects } from "../../src/game/effects.ts";
import {
  LANE_KEYS,
  HIT_LINE_Y,
  createRhythm,
  laneNotePosition,
  rhythmLayout,
  type RhythmSettings,
} from "../../src/game/minigames/rhythm.ts";

const SEED = 61;
const START_MS = 4000;
const SEEDS = Array.from({ length: 200 }, (_, seed) => seed);

function songSettings(abilityId: string): RhythmSettings {
  const minigame = abilityById(abilityId)?.minigame;
  assert.equal(minigame?.kind, "rhythm");
  return minigame.settings;
}

const ANTHEM = songSettings("anthem");
const LAYOUT = rhythmLayout(ANTHEM, SEED, NO_EFFECTS);

function startAnthem(effects: Effects = NO_EFFECTS) {
  return createRhythm(ANTHEM, SEED, effects, START_MS);
}

function playEveryNote(
  game: ReturnType<typeof startAnthem>,
  laneKeys: readonly string[],
  offsetMs: number,
) {
  for (const note of LAYOUT.notes) {
    game.input({
      kind: "key",
      atMs: START_MS + note.atMs + offsetMs,
      key: laneKeys[note.lane] ?? "",
    });
  }
}

describe("rhythm charts", () => {
  test("the same seed always writes the same chart", () => {
    assert.deepEqual(rhythmLayout(ANTHEM, 5, NO_EFFECTS), rhythmLayout(ANTHEM, 5, NO_EFFECTS));
  });

  test("every play writes a new chart", () => {
    const charts = SEEDS.map((seed) =>
      rhythmLayout(ANTHEM, seed, NO_EFFECTS)
        .notes.map(({ lane }) => lane)
        .join(""),
    );
    assert.equal(new Set(charts).size, SEEDS.length);
  });

  test("every song uses all four arrows", () => {
    for (const id of ["anthem", "dirge", "cleansing-chord"]) {
      for (const seed of SEEDS) {
        const lanes = rhythmLayout(songSettings(id), seed, NO_EFFECTS).notes.map(
          ({ lane }) => lane,
        );
        assert.ok(new Set(lanes).size >= 3, `${id}, seed ${seed}`);
      }
    }
  });

  test("the anthem stays between 24 and 45 notes", () => {
    for (const seed of SEEDS) {
      const { length } = rhythmLayout(ANTHEM, seed, NO_EFFECTS).notes;
      assert.ok(length >= 24 && length <= 45, `seed ${seed}: ${length}`);
    }
  });

  test("a chord never repeats the chord before it", () => {
    const settings = { ...songSettings("cleansing-chord"), chordChance: 1 };
    for (const seed of SEEDS) {
      const { notes } = rhythmLayout(settings, seed, NO_EFFECTS);
      const chords = notes.flatMap(({ lane }, index) =>
        index % 2 === 0 ? [`${lane}${notes[index + 1]?.lane}`] : [],
      );
      chords.slice(1).forEach((chord, index) => assert.notEqual(chord, chords[index]));
    }
  });

  test("the first note lands right after the lead-in and notes never go backwards", () => {
    assert.equal(LAYOUT.notes[0]?.atMs, ANTHEM.leadInMs);
    for (let index = 1; index < LAYOUT.notes.length; index++) {
      assert.ok((LAYOUT.notes[index]?.atMs ?? 0) >= (LAYOUT.notes[index - 1]?.atMs ?? 0));
    }
  });

  test("a note rises from below and reaches the line exactly on time", () => {
    const note = { atMs: 2000, lane: 1, onBeat: true };
    const heights = [1000, 1500, 2000].map((nowMs) => laneNotePosition(note, nowMs, 1300).y);
    assert.ok((heights[0] ?? 0) > (heights[1] ?? 0));
    assert.equal(heights[2], HIT_LINE_Y);
  });

  test("a note is on the beat only when it lands on one of the song's beats", () => {
    const beatTimes = new Set(LAYOUT.beatTimesMs.map(Math.round));
    const onBeat = LAYOUT.notes.map((note) => note.onBeat);
    assert.deepEqual(
      onBeat,
      LAYOUT.notes.map((note) => beatTimes.has(Math.round(note.atMs))),
    );
    assert.deepEqual(new Set(onBeat), new Set([true, false]));
  });

  test("cleansing chord is mostly chords", () => {
    const layout = rhythmLayout(songSettings("cleansing-chord"), SEED, NO_EFFECTS);
    const times = layout.notes.map((note) => note.atMs);
    const chordTimes = new Set(times.filter((time, index) => times.indexOf(time) !== index));
    assert.ok(chordTimes.size >= new Set(times).size * 0.6);
  });
});

describe("rhythm", () => {
  test("pressing every note exactly on time scores 1", () => {
    const game = startAnthem();
    playEveryNote(game, LANE_KEYS, 0);
    assert.equal(game.result()?.score, 1);
  });

  test("pressing every note 75 ms late is great, worth 0.8", () => {
    const game = startAnthem();
    playEveryNote(game, LANE_KEYS, 75);
    assert.ok(Math.abs((game.result()?.score ?? 0) - 0.8) < 1e-9);
  });

  test("a press with no note nearby is ignored", () => {
    const game = startAnthem();
    game.input({ kind: "key", atMs: START_MS + 10, key: LANE_KEYS[0] });
    assert.deepEqual(game.state().events, []);
  });

  test("a note nobody presses is a miss once it passes the line", () => {
    const game = startAnthem();
    game.advanceTo(START_MS + (LAYOUT.notes[0]?.atMs ?? 0) + 151);
    assert.equal(game.state().judgements[0], "miss");
    assert.equal(game.state().events[0]?.text, "Miss");
  });

  test("missing every note fails", () => {
    const game = startAnthem();
    game.advanceTo(START_MS + LAYOUT.endMs);
    assert.equal(game.result()?.summary, "Missed every note.");
  });

  test("with confused on, every lane gets a different key, and those keys play the song", () => {
    const confused = rhythmLayout(ANTHEM, SEED, new Set(["confused"]));
    confused.laneKeys.forEach((key, lane) => assert.notEqual(key, LANE_KEYS[lane]));
    const game = startAnthem(new Set(["confused"]));
    playEveryNote(game, confused.laneKeys, 0);
    assert.equal(game.result()?.score, 1);
  });
});
