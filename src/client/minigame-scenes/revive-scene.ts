import {
  BEAT_ROW_Y,
  HEART_CENTER,
  beatRowX,
  type HeartbeatLayout,
  type HeartbeatPart,
  type HeartbeatState,
} from "../../game/minigames/heartbeat.ts";
import type { Point } from "../../game/geometry.ts";
import type { Judgement } from "../../game/minigames/timing.ts";
import { at, createBrush, oval, svg, type Canvas } from "../art/brush.ts";
import { BLUE, GOLD, GREEN } from "../art/colors.ts";
import { sharedCave } from "../art/cave.ts";
import { createHero } from "../art/heroes.ts";
import { dim } from "../art/still.ts";
import type { MinigameScene } from "./minigame-scene.ts";

const HEART_PULSE_MS = 240;
const TAP_RING_MS = 320;
const LONG_AGO_MS = 1000;
const BLIND_HEART_ALPHA = 0.12;
const SMALL_HEART_SCALE = 0.27;
const HEART = "M0 56 C-92 -2 -74 -72 -34 -72 Q-10 -72 0 -46 Q10 -72 34 -72 C74 -72 92 -2 0 56 z";
const HINTS: Record<HeartbeatPart, string> = {
  lead: "Tap Space or click on the beat",
  follow: "Your teammate's taps. Tap along",
};
const SIGNALS: Record<HeartbeatPart, string> = {
  lead: "Feel the beat...",
  follow: "Listen...",
};
const JUDGEMENT_COLORS: Record<Judgement, string> = {
  perfect: GOLD,
  great: GREEN,
  good: BLUE,
  miss: "#33234c",
};

export function createReviveScene(layout: HeartbeatLayout): MinigameScene<HeartbeatState> {
  const surgeon = createHero("surgeon", { place: at(716, 392), scale: 1.05, facing: -1 });
  const patient = createHero("gunslinger", { place: at(300, 392), scale: 1.05 });
  let started = false;
  let finished = false;

  function react(state: HeartbeatState, clockMs: number) {
    if (!started) {
      started = true;
      patient.fall(clockMs - LONG_AGO_MS);
    }
    if (state.phase === "finished" && state.efficiency > 0 && !finished) {
      finished = true;
      patient.rise(clockMs);
      surgeon.cheer(clockMs);
    }
  }

  return {
    hud: (state) => ({
      timeLeft: 1 - state.msSinceStart / layout.endMs,
      hint: layout.blind ? "Blind: listen for the heartbeat" : HINTS[layout.part],
      signal: state.phase === "listening" ? SIGNALS[layout.part] : "",
    }),
    draw(ctx, state, clockMs) {
      react(state, clockMs);
      sharedCave().drawBehind(ctx, clockMs);
      dim(ctx, 0.25);
      for (const actor of [patient, surgeon]) {
        actor.draw(ctx, clockMs);
      }
      drawTapRing(ctx, state);
      ctx.globalAlpha = layout.blind ? BLIND_HEART_ALPHA : 1;
      drawBeatingHeart(ctx, 1 + pulseAt(layout, state.msSinceStart) * 0.32);
      ctx.globalAlpha = 1;
      drawBeatRow(ctx, state);
    },
  };
}

function pulseAt(layout: HeartbeatLayout, msSinceStart: number): number {
  const latest = layout.pulsesMs.findLast((pulse) => pulse <= msSinceStart) ?? -Infinity;
  return Math.max(0, 1 - (msSinceStart - latest) / HEART_PULSE_MS);
}

function drawBeatingHeart(ctx: Canvas, scale: number) {
  const brush = createBrush(ctx, scale);
  ctx.save();
  ctx.translate(HEART_CENTER.x, HEART_CENTER.y - 30);
  ctx.scale(scale, scale);
  brush.solid(svg(HEART), "#e8434f");
  brush.flat(oval(-36, -46, 9, 13, 0.6), "#ffb3b0");
  for (const side of [-1, 1]) {
    brush.flat(oval(side * 17, -18, 6, 8), "#3a1020");
    brush.flat(oval(side * 17 - 2, -21, 2.2, 2.8), "#ffffff");
  }
  brush.outline(svg("M-10 2 Q0 12 10 2"), brush.line);
  ctx.restore();
}

function drawSmallHeart(ctx: Canvas, { x, y }: Point, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(SMALL_HEART_SCALE, SMALL_HEART_SCALE);
  createBrush(ctx, SMALL_HEART_SCALE).solid(svg(HEART), color);
  ctx.restore();
}

function drawTapRing(ctx: Canvas, state: HeartbeatState) {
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

function drawBeatRow(ctx: Canvas, state: HeartbeatState) {
  const beats = state.judgements.length;
  state.judgements.forEach((judgement, beat) => {
    const color = judgement === undefined ? "#7d6a9c" : JUDGEMENT_COLORS[judgement];
    drawSmallHeart(ctx, at(beatRowX(beat, beats), BEAT_ROW_Y + 36), color);
  });
}
