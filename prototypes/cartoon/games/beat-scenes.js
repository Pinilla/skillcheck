import { BEAT_ROW_Y, HEART_CENTER, beatRowX } from "../../../src/game/minigames/heartbeat.ts";
import {
  HIT_LINE_Y,
  LANE_KEYS,
  NOTE_TRAVEL,
  laneNotePosition,
  laneX,
} from "../../../src/game/minigames/rhythm.ts";
import { at, createBrush, darker, oval, polygon, svg } from "../brush.js";
import { sharedCave } from "../cave.js";
import { createEffects } from "../effects.js";
import { createHero } from "../heroes.js";
import { PERSON_CLIPS } from "../person.js";
import { HEIGHT, WIDTH, dim, paintedOnce, vertical } from "../still.js";

const APPROACH_MS = 1300;
const ON_BEAT = "#f7c737";
const OFF_BEAT = "#4ea9ee";
const NOTE_SIZE = 31;
const SOCKET_SIZE = 35;
const PRESS_MS = 130;
const TRACK = { left: 280, right: 680, top: 92, bottom: 528 };
const LATE_FROM_Y = HIT_LINE_Y + NOTE_TRAVEL * 0.45;
const GONE_ABOVE_Y = HIT_LINE_Y - 20;
const QUARTER_TURNS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
const ARROW = [
  [0, -1],
  [1, 0.05],
  [0.44, 0.05],
  [0.44, 0.95],
  [-0.44, 0.95],
  [-0.44, 0.05],
  [-1, 0.05],
];

export function createSongScene(layout, { effects }) {
  const drawStage = paintedOnce(paintStage);
  const blind = effects.has("blind");
  const swapped = layout.laneKeys.some((key, lane) => key !== LANE_KEYS[lane]);
  const beatMs = (layout.beatTimesMs[1] ?? 500) - (layout.beatTimesMs[0] ?? 0);
  const sparks = createEffects();
  let beat = 0;
  const onBeat =
    (size, shift = 0) =>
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
  const seen = layout.notes.map(() => undefined);

  function sparkNewHits(state, clockMs) {
    state.judgements.forEach((judgement, index) => {
      if (judgement === seen[index]) {
        return;
      }
      seen[index] = judgement;
      if (judgement !== "miss") {
        const size = judgement === "perfect" ? 58 : 38;
        sparks.impact(at(laneX(layout.notes[index].lane), HIT_LINE_Y), clockMs, size);
      }
    });
  }

  return {
    hud: (state) => ({
      timeLeft: 1 - state.msSinceStart / layout.endMs,
      hint: songHint(swapped, blind),
    }),
    draw(ctx, state, clockMs) {
      beat = (state.msSinceStart - (layout.beatTimesMs[0] ?? 0)) / beatMs;
      sparkNewHits(state, clockMs);
      drawStage(ctx);
      drawBeams(ctx, beat);
      for (const actor of [bard, ...fans]) {
        actor.advance(clockMs);
        actor.draw(ctx, clockMs);
      }
      drawTrack(ctx, layout, state, beat);
      drawNotes(ctx, layout, state, blind);
      sparks.draw(ctx, clockMs);
    },
  };
}

function songHint(swapped, blind) {
  if (swapped) {
    return "Confused: arrows swapped";
  }
  return blind ? "Blind: arrows appear late" : "";
}

function paintStage(ctx) {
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

function drawBeams(ctx, beat) {
  const glow = 0.13 + 0.1 * Math.abs(Math.cos(beat * Math.PI));
  ctx.fillStyle = `rgba(255, 236, 160, ${glow})`;
  ctx.fill(svg("M180 -10 L10 540 H270 z"));
  ctx.fillStyle = `rgba(190, 150, 255, ${glow})`;
  ctx.fill(svg("M780 -10 L690 540 H960 z"));
}

function drawTrack(ctx, layout, state, beat) {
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
    brush.flat(socket, pressed ? "#fff4dc" : "#4b3670");
    ctx.strokeStyle = "#fff4dc";
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.stroke(socket);
  });
}

function drawNotes(ctx, layout, state, blind) {
  const brush = createBrush(ctx);
  const appearsAt = blind ? LATE_FROM_Y : TRACK.bottom - NOTE_SIZE - 6;
  layout.notes.forEach((note, index) => {
    const position = laneNotePosition(note, state.msSinceStart, APPROACH_MS);
    const visible = position.y <= appearsAt && position.y >= GONE_ABOVE_Y;
    if (state.judgements[index] === undefined && visible) {
      const color = note.onBeat ? ON_BEAT : OFF_BEAT;
      const key = layout.laneKeys[note.lane];
      brush.solid(arrowPath(key, position, NOTE_SIZE), color);
      ctx.strokeStyle = darker(color, 0.12);
      ctx.lineWidth = 2;
      ctx.stroke(arrowPath(key, position, NOTE_SIZE * 0.62));
    }
  });
}

function arrowPath(key, center, size) {
  const turn = (QUARTER_TURNS[key] * Math.PI) / 2;
  return polygon(
    ARROW.map(([x, y]) => [
      center.x + (x * Math.cos(turn) - y * Math.sin(turn)) * size,
      center.y + (x * Math.sin(turn) + y * Math.cos(turn)) * size,
    ]),
  );
}

const HEART_PULSE_MS = 240;
const TAP_RING_MS = 320;
const JUDGEMENT_COLORS = {
  perfect: "#f2c14e",
  great: "#6fe07a",
  good: "#7fc8f8",
  miss: "#33234c",
};

export function createReviveScene(layout) {
  const surgeon = createHero("surgeon", { place: at(716, 392), scale: 1.05, facing: -1 });
  const patient = createHero("gunslinger", { place: at(300, 392), scale: 1.05 });
  let started = false;
  let finished = false;

  function react(state, clockMs) {
    if (!started) {
      started = true;
      patient.play(PERSON_CLIPS.fall(), clockMs - 1000);
    }
    if (state.phase === "finished" && state.efficiency > 0 && !finished) {
      finished = true;
      patient.play(PERSON_CLIPS.rise(), clockMs);
      surgeon.cheer(clockMs);
    }
  }

  return {
    hud: (state) => ({
      timeLeft: 1 - state.msSinceStart / layout.endMs,
      hint: "Tap Space or click with the heartbeat",
      signal: state.phase === "listening" ? "Feel the beat..." : "",
    }),
    draw(ctx, state, clockMs) {
      react(state, clockMs);
      sharedCave().drawBehind(ctx, clockMs);
      dim(ctx, 0.25);
      for (const actor of [patient, surgeon]) {
        actor.advance(clockMs);
        actor.draw(ctx, clockMs);
      }
      const latest = layout.pulsesMs.findLast((pulse) => pulse <= state.msSinceStart);
      const pulse =
        latest === undefined ? 0 : Math.max(0, 1 - (state.msSinceStart - latest) / HEART_PULSE_MS);
      drawTapRing(ctx, state);
      ctx.globalAlpha = layout.blind ? 0.12 : 1;
      drawHeart(ctx, at(HEART_CENTER.x, HEART_CENTER.y - 30), 1 + pulse * 0.32, "#e8434f", true);
      ctx.globalAlpha = 1;
      drawBeatRow(ctx, state);
    },
  };
}

function drawHeart(ctx, { x, y }, scale, color, withFace) {
  const brush = createBrush(ctx, scale);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  brush.solid(
    svg("M0 56 C-92 -2 -74 -72 -34 -72 Q-10 -72 0 -46 Q10 -72 34 -72 C74 -72 92 -2 0 56 z"),
    color,
  );
  if (withFace) {
    brush.flat(oval(-36, -46, 9, 13, 0.6), "#ffb3b0");
    for (const side of [-1, 1]) {
      brush.flat(oval(side * 17, -18, 6, 8), "#3a1020");
      brush.flat(oval(side * 17 - 2, -21, 2.2, 2.8), "#ffffff");
    }
    brush.outline(svg("M-10 2 Q0 12 10 2"), brush.line);
  }
  ctx.restore();
}

function drawTapRing(ctx, state) {
  const share = (state.msSinceStart - (state.taps.at(-1) ?? -Infinity)) / TAP_RING_MS;
  if (share < 0 || share > 1) {
    return;
  }
  ctx.strokeStyle = `rgba(255, 244, 220, ${1 - share})`;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(HEART_CENTER.x, HEART_CENTER.y - 34, 92 + share * 60, 0, Math.PI * 2);
  ctx.stroke();
}

function drawBeatRow(ctx, state) {
  const beats = state.judgements.length;
  state.judgements.forEach((judgement, beat) => {
    const color = judgement === undefined ? "#7d6a9c" : JUDGEMENT_COLORS[judgement];
    drawHeart(ctx, at(beatRowX(beat, beats), BEAT_ROW_Y + 36), 0.27, color, false);
  });
}
