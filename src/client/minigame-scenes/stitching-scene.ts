import type { Effects } from "../../game/effects.ts";
import { clampToUnit, interpolate, type Point } from "../../game/geometry.ts";
import type { Gate, StitchingLayout } from "../../game/minigames/stitching-layout.ts";
import type { StitchingState, ThreadSection } from "../../game/minigames/stitching.ts";
import { INK, createBrush, oval, polygon, svg, type Canvas } from "../art/brush.ts";
import { paintedOnce } from "../art/still.ts";
import type { MinigameScene } from "./minigame-scene.ts";
import {
  FLESH,
  GOLD,
  STEEL,
  WALL,
  drawDarkness,
  drawHand,
  drawStartPad,
  paintPatient,
} from "./surgery-art.ts";

const THREAD = "#3f7fe0";
const GASH = "#8e1f33";
const HOLE = "#5e1628";
const EDGE_WIDTH = 11;
const SEWN_HOLE_RADIUS = 6;
const WOUND_MARGIN = 24;
const WOUND_HALF_HEIGHT = 40;
const WOUND_STEPS = 44;
const CLOSING_SLOPE = 110;
const CLOSING_MS = 160;
const NEEDLE_HALF_WIDTH = 13;

export function createStitchingScene(
  layout: StitchingLayout,
  effects: Effects,
): MinigameScene<StitchingState> {
  const drawTable = paintedOnce((ctx) => paintTable(ctx, layout));
  const blind = effects.has("blind");
  const closing = createClosing(layout);
  return {
    hud: (state) => ({
      timeLeft: 1 - state.elapsedMs / state.timeLimitMs,
      hint: `Slips ${state.slips}/${state.allowedSlips}`,
      signal: signalFor(state),
    }),
    draw(ctx, state, clockMs) {
      drawTable(ctx);
      drawWound(ctx, layout, closing.reachedAt(state, clockMs));
      drawHoles(ctx, layout, state.passedGates);
      drawThread(ctx, state.thread, true);
      if (!state.threaded) {
        drawWaitingNeedle(ctx, layout);
      }
      drawThread(ctx, state.thread, false);
      drawPad(ctx, layout, state, clockMs);
      if (blind) {
        drawDarkness(ctx, state.needle ?? layout.start);
      }
      drawNextGate(ctx, layout, state, clockMs);
      drawTool(ctx, state);
    },
  };
}

function signalFor(state: StitchingState): string {
  if (state.phase === "waiting") {
    return "Click the green pad";
  }
  if (state.phase === "finished") {
    return "";
  }
  if (state.strayed) {
    return "Go back!";
  }
  return state.threaded ? "" : "Thread the needle";
}

function paintTable(ctx: Canvas, layout: StitchingLayout) {
  paintPatient(ctx, "troll");
  const { left, right, top, bottom } = layout.flesh;
  const flesh = new Path2D();
  flesh.rect(left, top, right - left, bottom - top);
  createBrush(ctx).outline(flesh, EDGE_WIDTH + 8);
  ctx.fillStyle = FLESH;
  ctx.fill(flesh);
  ctx.strokeStyle = WALL;
  ctx.lineWidth = EDGE_WIDTH;
  ctx.stroke(flesh);
}

function createClosing({ flesh, gates, heading }: StitchingLayout) {
  const open = heading === 1 ? flesh.left : flesh.right;
  const shut = heading === 1 ? flesh.right + CLOSING_SLOPE : flesh.left - CLOSING_SLOPE;
  let reached = open;
  let latestMs: number | undefined;

  function goal({ passedGates }: StitchingState): number {
    if (passedGates === gates.length) {
      return shut;
    }
    const latestExit = gates.slice(0, passedGates).findLast(({ kind }) => kind === "out");
    return latestExit?.center.x ?? open;
  }

  return {
    reachedAt(state: StitchingState, clockMs: number): number {
      const passedMs = clockMs - (latestMs ?? clockMs);
      latestMs = clockMs;
      reached += (goal(state) - reached) * clampToUnit(passedMs / CLOSING_MS);
      return reached;
    },
  };
}

function drawWound(ctx: Canvas, { flesh, heading }: StitchingLayout, closedTo: number) {
  const middle = (flesh.top + flesh.bottom) / 2;
  const from = { x: flesh.left + WOUND_MARGIN, y: middle };
  const to = { x: flesh.right - WOUND_MARGIN, y: middle };
  const upper: Point[] = [];
  const lower: Point[] = [];
  for (let step = 0; step <= WOUND_STEPS; step++) {
    const share = step / WOUND_STEPS;
    const { x } = interpolate(from, to, share);
    const y = middle + Math.sin(share * 19) * 5;
    const stillOpen = clampToUnit(((x - closedTo) * heading) / CLOSING_SLOPE);
    const half = 2 + WOUND_HALF_HEIGHT * Math.sin(share * Math.PI) ** 0.6 * stillOpen;
    upper.push({ x, y: y - half });
    lower.unshift({ x, y: y + half });
  }
  createBrush(ctx).solid(polygon([...upper, ...lower].map(({ x, y }) => [x, y] as const)), GASH);
}

function drawHoles(ctx: Canvas, { gates }: StitchingLayout, passedGates: number) {
  const brush = createBrush(ctx);
  gates.forEach(({ kind, center, radius }, index) => {
    if (kind === "eye") {
      return;
    }
    const hole = oval(center.x, center.y, index < passedGates ? SEWN_HOLE_RADIUS : radius);
    brush.outline(hole, 7);
    brush.flat(hole, HOLE);
  });
}

function drawThread(ctx: Canvas, sections: readonly ThreadSection[], underSkin: boolean) {
  const thread = new Path2D();
  for (const section of sections) {
    if (section.underSkin === underSkin) {
      section.points.forEach(({ x, y }, index) =>
        index === 0 ? thread.moveTo(x, y) : thread.lineTo(x, y),
      );
    }
  }
  ctx.save();
  if (underSkin) {
    ctx.globalAlpha = 0.6;
    ctx.setLineDash([9, 9]);
  } else {
    createBrush(ctx).outline(thread, 9);
  }
  ctx.strokeStyle = THREAD;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(thread);
  ctx.restore();
}

function drawWaitingNeedle(ctx: Canvas, { gates, needleTip }: StitchingLayout) {
  const eye = gates[0];
  if (eye === undefined) {
    return;
  }
  const { x, y } = eye.center;
  const down = Math.sign(needleTip.y - y);
  const half = NEEDLE_HALF_WIDTH;
  const crown = y - down * (eye.radius + 20);
  const neck = y + down * (eye.radius + 20);
  const needle = svg(
    `M${x} ${needleTip.y} L${x - half} ${neck} Q${x - half - 4} ${y} ${x - 6} ${crown} ` +
      `Q${x} ${crown - down * 8} ${x + 6} ${crown} Q${x + half + 4} ${y} ${x + half} ${neck} z`,
  );
  const brush = createBrush(ctx);
  brush.solid(needle, STEEL);
  brush.flat(oval(x, y, 7, eye.radius), INK);
}

function drawPad(ctx: Canvas, layout: StitchingLayout, state: StitchingState, clockMs: number) {
  const pulse = state.phase === "waiting" ? 1 + Math.sin(clockMs / 160) * 0.07 : 1;
  drawStartPad(ctx, layout.start, layout.padRadius * pulse);
}

function drawNextGate(
  ctx: Canvas,
  layout: StitchingLayout,
  { phase, passedGates }: StitchingState,
  clockMs: number,
) {
  const gate = layout.gates[passedGates];
  if (phase === "finished" || gate === undefined) {
    return;
  }
  drawGuide(ctx, layout.guide[passedGates] ?? []);
  drawGlow(ctx, gate, clockMs);
}

function drawGuide(ctx: Canvas, stretch: readonly Point[]) {
  const [from, ...rest] = stretch;
  const to = rest[rest.length - 1];
  if (from === undefined || to === undefined) {
    return;
  }
  const bend = rest.length > 1 ? rest[0] : undefined;
  const guide = new Path2D();
  guide.moveTo(from.x, from.y);
  if (bend === undefined) {
    guide.lineTo(to.x, to.y);
  } else {
    guide.bezierCurveTo(bend.x, bend.y, bend.x, bend.y, to.x, to.y);
  }
  ctx.save();
  ctx.setLineDash([2, 13]);
  createBrush(ctx).outline(guide, 7);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.stroke(guide);
  ctx.restore();
}

function drawGlow(ctx: Canvas, { center, radius }: Gate, clockMs: number) {
  const ring = oval(center.x, center.y, radius + 5 + Math.sin(clockMs / 110) * 2.5);
  createBrush(ctx).outline(ring, 10);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 5.5;
  ctx.stroke(ring);
}

function drawTool(ctx: Canvas, { needle, threaded, strayed }: StitchingState) {
  if (needle === undefined) {
    return;
  }
  const brush = createBrush(ctx);
  ctx.save();
  ctx.translate(needle.x, needle.y);
  if (threaded) {
    brush.solid(svg("M0 0 Q30 14 58 56 L48 62 Q26 24 0 0 z"), STEEL);
  } else {
    brush.outline(svg("M0 0 Q20 30 50 50"), 9);
    ctx.strokeStyle = THREAD;
    ctx.lineWidth = 5;
    ctx.stroke(svg("M0 0 Q20 30 50 50"));
  }
  drawHand(brush);
  brush.solid(oval(0, 0, 4.5), strayed ? "#ff5a4a" : "#ffffff");
  ctx.restore();
}
