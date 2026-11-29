import { Container, Graphics } from "pixi.js";
import {
  BEAT_ROW_Y,
  HEART_CENTER,
  beatRowX,
  type HeartbeatLayout,
  type HeartbeatPart,
  type HeartbeatState,
} from "../../game/minigames/heartbeat.ts";
import type { Judgement } from "../../game/minigames/rhythm.ts";
import { PALETTE } from "../palette.ts";
import { drawArenaPanel } from "./arena-shapes.ts";
import { createHud } from "./hud.ts";

export type HeartbeatView = {
  view: Container;
  render(state: HeartbeatState): void;
};

const HEART_SIZE = 70;
const PULSE_MS = 220;
const PULSE_GROWTH = 0.35;
const TAP_RING_MS = 300;
const BLIND_HEART_ALPHA = 0.12;
const DOT_RADIUS = 10;

const HINTS: Record<HeartbeatPart, string> = {
  lead: "Tap Space or click with the heartbeat",
  follow: "These are your teammate's taps. Tap along",
};

const LISTEN_TEXT: Record<HeartbeatPart, string> = {
  lead: "Feel the beat...",
  follow: "Listen...",
};

const JUDGEMENT_COLORS: Record<Judgement, number> = {
  perfect: PALETTE.critText,
  great: PALETTE.gainText,
  good: PALETTE.marker,
  miss: PALETTE.lossText,
};

export function createHeartbeatView(layout: HeartbeatLayout): HeartbeatView {
  const view = new Container();
  const hud = createHud();
  const heart = drawHeart();
  const tapRing = new Graphics();
  const dots = new Graphics();
  heart.position.set(HEART_CENTER.x, HEART_CENTER.y);
  heart.alpha = layout.blind ? BLIND_HEART_ALPHA : 1;
  view.addChild(drawArenaPanel(), tapRing, heart, dots, hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(1 - state.msSinceStart / layout.endMs);
      hud.showLeftText(layout.blind ? "Blind: listen for the heartbeat" : HINTS[layout.part]);
      hud.showEfficiency(state.efficiency);
      hud.showCenterText(state.phase === "listening" ? LISTEN_TEXT[layout.part] : "");
      heart.scale.set(1 + PULSE_GROWTH * pulseStrength(layout.pulsesMs, state.msSinceStart));
      drawTapRing(tapRing, state);
      drawBeatDots(dots, state);
    },
  };
}

function drawHeart(): Graphics {
  const size = HEART_SIZE;
  return new Graphics()
    .moveTo(0, size * 0.35)
    .bezierCurveTo(-size * 1.1, -size * 0.35, -size * 0.45, -size, 0, -size * 0.45)
    .bezierCurveTo(size * 0.45, -size, size * 1.1, -size * 0.35, 0, size * 0.35)
    .closePath()
    .fill(PALETTE.targetRing)
    .stroke({ width: 4, color: PALETTE.hudText });
}

function pulseStrength(pulsesMs: readonly number[], msSinceStart: number): number {
  const latest = pulsesMs.findLast((pulse) => pulse <= msSinceStart);
  if (latest === undefined) {
    return 0;
  }
  return Math.max(0, 1 - (msSinceStart - latest) / PULSE_MS);
}

function drawTapRing(ring: Graphics, state: HeartbeatState) {
  ring.clear();
  const latestTap = state.taps[state.taps.length - 1];
  if (latestTap === undefined) {
    return;
  }
  const progress = (state.msSinceStart - latestTap) / TAP_RING_MS;
  if (progress < 0 || progress > 1) {
    return;
  }
  ring
    .circle(HEART_CENTER.x, HEART_CENTER.y - 10, HEART_SIZE + 20 + progress * 60)
    .stroke({ width: 4, color: PALETTE.hudText, alpha: 1 - progress });
}

function drawBeatDots(dots: Graphics, state: HeartbeatState) {
  dots.clear();
  const beats = state.judgements.length;
  state.judgements.forEach((judgement, beat) => {
    const x = beatRowX(beat, beats);
    if (judgement === undefined) {
      dots.circle(x, BEAT_ROW_Y, DOT_RADIUS).stroke({ width: 2, color: PALETTE.panelEdge });
      return;
    }
    dots.circle(x, BEAT_ROW_Y, DOT_RADIUS).fill(JUDGEMENT_COLORS[judgement]);
  });
}
