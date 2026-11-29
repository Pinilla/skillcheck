import { Container, Graphics, Text } from "pixi.js";
import type { Effects } from "../../game/effects.ts";
import {
  HIT_LINE_Y,
  LANE_KEYS,
  LANE_X,
  laneNotePosition,
  type RhythmLayout,
  type RhythmNote,
  type RhythmState,
} from "../../game/minigames/rhythm.ts";
import { PALETTE } from "../palette.ts";
import { drawArenaPanel } from "./arena-shapes.ts";
import { createHud } from "./hud.ts";

export type RhythmView = {
  view: Container;
  render(state: RhythmState): void;
};

const APPROACH_MS = 1300;
const LANE_WIDTH = 90;
const NOTE_HEIGHT = 18;
const PRESS_GLOW_MS = 120;
const SUDDEN_APPEARS_AT_Y = HIT_LINE_Y * 0.55;
const TRACK_TOP = 40;
const TRACK_BOTTOM = HIT_LINE_Y + 70;

export function createRhythmView(layout: RhythmLayout, effects: Effects): RhythmView {
  const view = new Container();
  const hud = createHud();
  const glow = new Graphics();
  const notes = new Graphics();
  const blind = effects.has("blind");
  const chordTimes = chordStartTimes(layout.notes);
  const swapped = layout.laneKeys.some((key, lane) => key !== LANE_KEYS[lane]);
  view.addChild(drawArenaPanel(), drawTrack(), glow, notes, ...keyLabels(layout), hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(1 - state.msSinceStart / layout.endMs);
      hud.showLeftText(rhythmHint(swapped, blind));
      hud.showEfficiency(state.efficiency);
      hud.showCenterText(isBeforeFirstNote(layout, state) ? "Get ready..." : "");
      drawPressGlow(glow, state);
      drawNotes(notes, layout, state, chordTimes, blind);
    },
  };
}

function rhythmHint(swapped: boolean, blind: boolean): string {
  if (swapped) {
    return "Confused: the keys are swapped";
  }
  return blind ? "Blind: notes appear late" : "Keys D F J K";
}

function isBeforeFirstNote(layout: RhythmLayout, state: RhythmState): boolean {
  const firstNote = layout.notes[0];
  return firstNote !== undefined && state.msSinceStart < firstNote.atMs - APPROACH_MS;
}

function drawTrack(): Graphics {
  const track = new Graphics();
  for (const x of LANE_X) {
    track
      .rect(x - LANE_WIDTH / 2, TRACK_TOP, LANE_WIDTH, TRACK_BOTTOM - TRACK_TOP)
      .fill(PALETTE.laneTrack)
      .stroke({ width: 2, color: PALETTE.laneDivider });
  }
  const left = (LANE_X[0] ?? 0) - LANE_WIDTH / 2;
  const right = (LANE_X[LANE_X.length - 1] ?? 0) + LANE_WIDTH / 2;
  return track.rect(left, HIT_LINE_Y - 2, right - left, 4).fill(PALETTE.hitLine);
}

function keyLabels(layout: RhythmLayout): Text[] {
  return layout.laneKeys.map((key, lane) => {
    const label = new Text({
      text: key.toUpperCase(),
      style: { fontFamily: "monospace", fontSize: 26, fontWeight: "bold", fill: PALETTE.hudText },
    });
    label.anchor.set(0.5);
    label.position.set(LANE_X[lane] ?? 0, HIT_LINE_Y + 38);
    return label;
  });
}

function drawPressGlow(glow: Graphics, state: RhythmState) {
  glow.clear();
  state.lastPressByLane.forEach((pressedAtMs, lane) => {
    if (pressedAtMs !== undefined && state.msSinceStart - pressedAtMs < PRESS_GLOW_MS) {
      glow
        .rect((LANE_X[lane] ?? 0) - LANE_WIDTH / 2, HIT_LINE_Y - 30, LANE_WIDTH, 60)
        .fill({ color: PALETTE.hitLine, alpha: 0.25 });
    }
  });
}

function drawNotes(
  graphics: Graphics,
  layout: RhythmLayout,
  state: RhythmState,
  chordTimes: ReadonlySet<number>,
  blind: boolean,
) {
  graphics.clear();
  layout.notes.forEach((note, index) => {
    if (state.judgements[index] !== undefined) {
      return;
    }
    const position = laneNotePosition(note, state.msSinceStart, APPROACH_MS);
    const pastTheLine = position.y > HIT_LINE_Y + NOTE_HEIGHT;
    if (position.y < TRACK_TOP || pastTheLine || (blind && position.y < SUDDEN_APPEARS_AT_Y)) {
      return;
    }
    const color = chordTimes.has(note.atMs) ? PALETTE.noteChord : PALETTE.note;
    graphics
      .roundRect(
        position.x - LANE_WIDTH / 2 + 8,
        position.y - NOTE_HEIGHT / 2,
        LANE_WIDTH - 16,
        NOTE_HEIGHT,
        6,
      )
      .fill(color);
  });
}

function chordStartTimes(notes: readonly RhythmNote[]): Set<number> {
  const counts = new Map<number, number>();
  for (const note of notes) {
    counts.set(note.atMs, (counts.get(note.atMs) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, count]) => count > 1).map(([atMs]) => atMs));
}
