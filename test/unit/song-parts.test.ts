import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { chordAt, songFor, songParts } from "../../src/client/sound/song-parts.ts";
import { rhythmLayout, type RhythmSettings } from "../../src/game/minigames/rhythm.ts";

const SETTINGS: RhythmSettings = {
  beatsPerMinute: 120,
  beats: 8,
  notesPerBeat: 1,
  noteChance: 1,
  chordChance: 0,
  leadInMs: 2000,
};
const LAYOUT = rhythmLayout(SETTINGS, 7, new Set());
const SONG_IDS = ["anthem", "dirge", "cleansing-chord"];

describe("a bard song", () => {
  test("has its own chords for each ability", () => {
    assert.equal(new Set(SONG_IDS.map(songFor)).size, SONG_IDS.length);
  });

  test("counts in three beats before the first beat", () => {
    const countIn = songParts(songFor("anthem"), LAYOUT).filter((part) => part.atMs < 2000);
    assert.deepEqual(
      countIn.map((part) => part.atMs),
      [500, 1000, 1500],
    );
  });

  test("plays its bass on every beat of the chart", () => {
    for (const id of SONG_IDS) {
      const startTimes = new Set(songParts(songFor(id), LAYOUT).map((part) => part.atMs));
      assert.ok(LAYOUT.beatTimesMs.every((beatMs) => startTimes.has(beatMs)));
    }
  });

  test("gives each arrow a higher note of the chord than the arrow before it", () => {
    for (const id of SONG_IDS) {
      const { lanes } = chordAt(songFor(id), LAYOUT, 2000);
      assert.equal(lanes.length, 4);
      assert.deepEqual(
        lanes,
        lanes.toSorted((left, right) => left - right),
      );
    }
  });

  test("follows different chords in different plays", () => {
    for (const id of SONG_IDS) {
      const basses = [0, 0.99].map((tune) =>
        LAYOUT.beatTimesMs.map((beatMs) => chordAt(songFor(id), { ...LAYOUT, tune }, beatMs).bass),
      );
      assert.notDeepEqual(basses[0], basses[1]);
    }
  });

  test("changes chord every two beats", () => {
    const song = songFor("anthem");
    assert.equal(chordAt(song, LAYOUT, 2000).bass, chordAt(song, LAYOUT, 2500).bass);
    assert.notEqual(chordAt(song, LAYOUT, 2500).bass, chordAt(song, LAYOUT, 3000).bass);
  });
});
