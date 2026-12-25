import { Container, Graphics } from "pixi.js";
import type { Effects } from "../../game/effects.ts";
import {
  HIT_LINE_Y,
  LANE_KEYS,
  LANE_X,
  NOTE_TRAVEL,
  laneNotePosition,
  laneX,
  type RhythmLayout,
  type RhythmNote,
  type RhythmState,
} from "../../game/minigames/rhythm.ts";
import { PALETTE } from "../palette.ts";
import { drawArenaPanel } from "./arena-shapes.ts";
import { traceArrow } from "./arrow-shape.ts";
import { createHud } from "./hud.ts";

export type RhythmView = {
  view: Container;
  render(state: RhythmState): void;
};

const APPROACH_MS = 1300;
const LANE_WIDTH = 90;
const NOTE_HALF_SIZE = 30;
const OUTLINE_HALF_SIZE = 34;
const PRESS_GLOW_MS = 120;
const SUDDEN_APPEARS_AT_Y = HIT_LINE_Y + NOTE_TRAVEL * 0.45;
const TRACK_TOP = HIT_LINE_Y - 42;
const TRACK_BOTTOM = 525;
const GONE_ABOVE_Y = HIT_LINE_Y - 18;

export function createRhythmView(layout: RhythmLayout, effects: Effects): RhythmView {
  const view = new Container();
  const hud = createHud();
  const glow = new Graphics();
  const notes = new Graphics();
  const blind = effects.has("blind");
  const chordTimes = chordStartTimes(layout.notes);
  const swapped = layout.laneKeys.some((key, lane) => key !== LANE_KEYS[lane]);
  view.addChild(drawArenaPanel(), drawTrack(), glow, drawOutlines(layout), notes, hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(1 - state.msSinceStart / layout.endMs);
      hud.showLeftText(rhythmHint(swapped, blind));
      hud.showEfficiency(state.efficiency);
      hud.showCenterText(isBeforeFirstNote(layout, state) ? "Get ready..." : "");
      drawPressGlow(glow, layout, state);
      drawNotes(notes, layout, state, chordTimes, blind);
    },
  };
}

function rhythmHint(swapped: boolean, blind: boolean): string {
  if (swapped) {
    return "Confused: arrows swapped";
  }
  return blind ? "Blind: arrows appear late" : "Arrow keys";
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
  return track;
}

function drawOutlines(layout: RhythmLayout): Graphics {
  const outlines = new Graphics();
  layout.laneKeys.forEach((key, lane) => {
    traceArrow(outlines, key, { x: laneX(lane), y: HIT_LINE_Y }, OUTLINE_HALF_SIZE).stroke({
      width: 3,
      color: PALETTE.hitLine,
      join: "round",
    });
  });
  return outlines;
}

function drawPressGlow(glow: Graphics, layout: RhythmLayout, state: RhythmState) {
  glow.clear();
  layout.laneKeys.forEach((key, lane) => {
    const pressedAtMs = state.lastPressByLane[lane];
    if (pressedAtMs !== undefined && state.msSinceStart - pressedAtMs < PRESS_GLOW_MS) {
      traceArrow(glow, key, { x: laneX(lane), y: HIT_LINE_Y }, OUTLINE_HALF_SIZE).fill({
        color: PALETTE.hitLine,
        alpha: 0.45,
      });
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
  const appearsAtY = blind ? SUDDEN_APPEARS_AT_Y : TRACK_BOTTOM - NOTE_HALF_SIZE;
  graphics.clear();
  layout.notes.forEach((note, index) => {
    const key = layout.laneKeys[note.lane];
    if (state.judgements[index] !== undefined || key === undefined) {
      return;
    }
    const position = laneNotePosition(note, state.msSinceStart, APPROACH_MS);
    if (position.y > appearsAtY || position.y < GONE_ABOVE_Y) {
      return;
    }
    const color = chordTimes.has(note.atMs) ? PALETTE.noteChord : PALETTE.note;
    traceArrow(graphics, key, position, NOTE_HALF_SIZE).fill(color);
  });
}

function chordStartTimes(notes: readonly RhythmNote[]): Set<number> {
  const counts = new Map<number, number>();
  for (const note of notes) {
    counts.set(note.atMs, (counts.get(note.atMs) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, count]) => count > 1).map(([atMs]) => atMs));
}
