import type { Effects } from "../../game/effects.ts";
import type { Point } from "../../game/geometry.ts";
import {
  HIT_LINE_Y,
  LANE_KEYS,
  NOTE_TRAVEL,
  laneNotePosition,
  laneX,
  type LaneKey,
  type RhythmLayout,
  type RhythmState,
} from "../../game/minigames/rhythm.ts";
import type { Judgement } from "../../game/minigames/timing.ts";
import { at, createBrush, darker, polygon, svg, type Canvas, type Corner } from "../art/brush.ts";
import { CREAM } from "../art/colors.ts";
import { createEffects } from "../art/effects.ts";
import { createHero } from "../art/heroes.ts";
import { HEIGHT, WIDTH, paintedOnce, vertical } from "../art/still.ts";
import type { MinigameScene } from "./minigame-scene.ts";

const APPROACH_MS = 1300;
const ON_BEAT = "#f7c737";
const OFF_BEAT = "#4ea9ee";
const NOTE_SIZE = 31;
const SOCKET_SIZE = 35;
const PRESS_MS = 130;
const TRACK = { left: 280, right: 680, top: 92, bottom: 528 };
const LATE_FROM_Y = HIT_LINE_Y + NOTE_TRAVEL * 0.45;
const GONE_ABOVE_Y = HIT_LINE_Y - 20;
const QUARTER_TURNS: Record<LaneKey, number> = {
  ArrowUp: 0,
  ArrowRight: 1,
  ArrowDown: 2,
  ArrowLeft: 3,
};
const ARROW: readonly Corner[] = [
  [0, -1],
  [1, 0.05],
  [0.44, 0.05],
  [0.44, 0.95],
  [-0.44, 0.95],
  [-0.44, 0.05],
  [-1, 0.05],
];

export function createSongScene(
  layout: RhythmLayout,
  effects: Effects,
): MinigameScene<RhythmState> {
  const drawStage = paintedOnce(paintStage);
  const blind = effects.has("blind");
  const swapped = layout.laneKeys.some((key, lane) => key !== LANE_KEYS[lane]);
  const beatMs = (layout.beatTimesMs[1] ?? 500) - (layout.beatTimesMs[0] ?? 0);
  const firstNoteMs = layout.notes[0]?.atMs ?? 0;
  const sparks = createEffects();
  let beat = 0;
  const onBeat =
    (size: number, shift = 0) =>
    () => {
      const bounce = Math.abs(Math.cos((beat + shift) * Math.PI));
      const lean = Math.sin((beat + shift) * Math.PI) * 0.09;
      return { hipY: bounce * size, lean, headTurn: lean * 1.4 };
    };
  const strumming = () => ({
    ...onBeat(8)(),
    handLy: Math.sin(beat * Math.PI * 2) * 12,
    mouth: 0.7,
    squint: 0.5,
  });
  const bard = createHero("bard", { place: at(136, 508), scale: 1.42, posture: strumming });
  const fans = [
    createHero("troll", { place: at(866, 470), scale: 0.86, facing: -1, posture: onBeat(12) }),
    createHero("gunslinger", {
      place: at(752, 506),
      scale: 0.9,
      facing: -1,
      posture: onBeat(9, 0.5),
    }),
    createHero("surgeon", {
      place: at(898, 522),
      scale: 0.9,
      facing: -1,
      posture: onBeat(10, 0.25),
    }),
  ];
  const seen: (Judgement | undefined)[] = layout.notes.map(() => undefined);

  function sparkNewHits(state: RhythmState, clockMs: number) {
    state.judgements.forEach((judgement, index) => {
      if (judgement === seen[index]) {
        return;
      }
      seen[index] = judgement;
      if (judgement !== undefined && judgement !== "miss") {
        const size = judgement === "perfect" ? 58 : 38;
        sparks.impact(at(laneX(layout.notes[index]?.lane ?? 0), HIT_LINE_Y), clockMs, size);
      }
    });
  }

  return {
    hud: (state) => ({
      timeLeft: 1 - state.msSinceStart / layout.endMs,
      hint: songHint(swapped, blind),
      signal: state.msSinceStart < firstNoteMs - APPROACH_MS ? "Get ready..." : "",
    }),
    draw(ctx, state, clockMs) {
      beat = (state.msSinceStart - (layout.beatTimesMs[0] ?? 0)) / beatMs;
      sparkNewHits(state, clockMs);
      drawStage(ctx);
      drawBeams(ctx, beat);
      for (const actor of [bard, ...fans]) {
        actor.draw(ctx, clockMs);
      }
      drawTrack(ctx, layout, state, beat);
      drawNotes(ctx, layout, state, blind);
      sparks.draw(ctx, clockMs);
    },
  };
}

function songHint(swapped: boolean, blind: boolean): string {
  if (swapped) {
    return "Confused: arrows swapped";
  }
  return blind ? "Blind: arrows appear late" : "";
}

function paintStage(ctx: Canvas) {
  ctx.fillStyle = vertical(ctx, 0, 420, ["#2a1650", "#5a2a7c"]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const brush = createBrush(ctx);
  for (const side of [-1, 1]) {
    const x = side < 0 ? 0 : WIDTH;
    const drape = svg(
      `M${x} 0 H${x - side * 150} Q${x - side * 120} 170 ${x - side * 34} 300 Q${x - side * 54} 400 ${x - side * 28} 470 H${x} z`,
    );
    brush.solid(drape, "#b8323c");
    brush.outline(
      svg(
        `M${x - side * 100} 6 Q${x - side * 80} 150 ${x - side * 14} 290 M${x - side * 50} 6 Q${x - side * 40} 130 ${x - side * 4} 250`,
      ),
      3,
    );
  }
  ctx.fillStyle = vertical(ctx, 420, HEIGHT, ["#a8683c", "#7a4630"]);
  ctx.fillRect(0, 424, WIDTH, HEIGHT - 424);
  brush.outline(svg("M0 424 H960"), 5);
  for (const x of [90, 230, 720, 850]) {
    brush.outline(svg(`M${480 + (x - 480) * 0.86} 426 L${x} 540`), 2.5);
  }
}

function drawBeams(ctx: Canvas, beat: number) {
  const glow = 0.13 + 0.1 * Math.abs(Math.cos(beat * Math.PI));
  ctx.fillStyle = `rgba(255, 236, 160, ${glow})`;
  ctx.fill(svg("M180 -10 L10 540 H270 z"));
  ctx.fillStyle = `rgba(190, 150, 255, ${glow})`;
  ctx.fill(svg("M780 -10 L690 540 H960 z"));
}

function drawTrack(ctx: Canvas, layout: RhythmLayout, state: RhythmState, beat: number) {
  const brush = createBrush(ctx);
  const { left, right, top, bottom } = TRACK;
  const board = new Path2D();
  board.roundRect(left, top, right - left, bottom - top, 20);
  brush.solid(board, "#22143c");
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  for (const lane of [1, 3]) {
    ctx.fillRect(laneX(lane) - 50, top + 4, 100, bottom - top - 8);
  }
  const pulse = 1 + 0.05 * Math.max(0, Math.cos(beat * Math.PI * 2));
  layout.laneKeys.forEach((key, lane) => {
    const pressedAtMs = state.lastPressByLane[lane];
    const pressed = pressedAtMs !== undefined && state.msSinceStart - pressedAtMs < PRESS_MS;
    const socket = arrowPath(
      key,
      at(laneX(lane), HIT_LINE_Y),
      SOCKET_SIZE * (pressed ? 0.9 : pulse),
    );
    brush.flat(socket, pressed ? CREAM : "#4b3670");
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.stroke(socket);
  });
}

function drawNotes(ctx: Canvas, layout: RhythmLayout, state: RhythmState, blind: boolean) {
  const brush = createBrush(ctx);
  const appearsAt = blind ? LATE_FROM_Y : TRACK.bottom - NOTE_SIZE - 6;
  layout.notes.forEach((note, index) => {
    const position = laneNotePosition(note, state.msSinceStart, APPROACH_MS);
    const visible = position.y <= appearsAt && position.y >= GONE_ABOVE_Y;
    if (state.judgements[index] === undefined && visible) {
      const color = note.onBeat ? ON_BEAT : OFF_BEAT;
      const key = layout.laneKeys[note.lane] ?? "ArrowUp";
      brush.solid(arrowPath(key, position, NOTE_SIZE), color);
      ctx.strokeStyle = darker(color, 0.12);
      ctx.lineWidth = 2;
      ctx.stroke(arrowPath(key, position, NOTE_SIZE * 0.62));
    }
  });
}

function arrowPath(key: LaneKey, center: Point, size: number): Path2D {
  const turn = (QUARTER_TURNS[key] * Math.PI) / 2;
  return polygon(
    ARROW.map(([x, y]) => [
      center.x + (x * Math.cos(turn) - y * Math.sin(turn)) * size,
      center.y + (x * Math.sin(turn) + y * Math.cos(turn)) * size,
    ]),
  );
}
