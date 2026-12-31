import type { Point } from "../../game/geometry.ts";
import type { Canvas } from "./brush.ts";
import { HEIGHT, WIDTH, paintedOnce, vertical } from "./still.ts";

export type Cave = {
  drawBehind(ctx: Canvas, nowMs: number): void;
  drawInFront(ctx: Canvas): void;
};

const FLOOR_Y = 330;

const EMBERS = 26;
const TORCHES = [
  { x: 112, y: 196 },
  { x: 337, y: 178 },
  { x: 818, y: 190 },
];

const FAR_ARCHES = [
  "M150 340 V210 Q150 120 232 120 Q314 120 314 210 V340 z",
  "M360 340 V196 Q360 92 452 92 Q544 92 544 196 V340 z",
  "M596 340 V206 Q596 112 684 112 Q772 112 772 206 V340 z",
];
const NEAR_ROCK =
  "M0 0 H960 V120 Q930 96 900 104 L884 150 L862 98 Q800 66 730 76 L712 124 L694 74 Q600 44 520 58 L506 92 L490 56 Q380 36 290 62 L276 116 L258 68 Q160 64 96 104 L82 168 L62 112 Q24 116 0 152 z";
const LEFT_PILLAR = "M0 130 Q46 180 40 260 Q34 320 62 352 H0 z";
const RIGHT_PILLAR = "M960 110 Q914 180 922 262 Q926 318 894 352 H960 z";
const FRONT_ROCKS =
  "M0 540 V486 Q22 462 54 474 Q82 484 92 512 Q120 506 134 540 z M960 540 V474 Q930 456 902 474 Q880 488 874 516 Q846 508 830 540 z";

let builtCave: Cave | undefined;

export function sharedCave(): Cave {
  builtCave ??= buildCave();
  return builtCave;
}

function buildCave(): Cave {
  const drawStill = paintedOnce(paintStillCave);
  const drawFront = paintedOnce(paintFrontRocks);
  return {
    drawBehind(ctx, nowMs) {
      drawStill(ctx);
      for (const [index, torch] of TORCHES.entries()) {
        drawTorch(ctx, torch, nowMs + index * 700);
      }
      drawEmbers(ctx, nowMs);
    },
    drawInFront(ctx) {
      drawFront(ctx);
    },
  };
}

function paintStillCave(ctx: Canvas) {
  ctx.fillStyle = vertical(ctx, 0, FLOOR_Y, ["#3a2550", "#59345f"]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (const arch of FAR_ARCHES) {
    ctx.fillStyle = vertical(ctx, 90, FLOOR_Y, ["#281a3c", "#3f2650"]);
    ctx.fill(new Path2D(arch));
  }
  paintBricks(ctx);
  paintFloor(ctx);
  ctx.fillStyle = "#24163a";
  ctx.fill(new Path2D(LEFT_PILLAR));
  ctx.fill(new Path2D(RIGHT_PILLAR));
  ctx.fillStyle = "#1c112e";
  ctx.fill(new Path2D(NEAR_ROCK));
  paintDimEdges(ctx);
}

function paintBricks(ctx: Canvas) {
  ctx.fillStyle = "rgba(255, 205, 170, 0.06)";
  for (const [x, y, width] of [
    [326, 150, 26],
    [330, 236, 22],
    [556, 180, 30],
    [560, 262, 24],
    [118, 250, 24],
    [784, 168, 30],
    [790, 246, 40],
    [206, 96, 34],
    [640, 84, 40],
  ] as const) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, 12, 4);
    ctx.fill();
  }
}

function paintFloor(ctx: Canvas) {
  ctx.fillStyle = vertical(ctx, FLOOR_Y, HEIGHT, ["#6d4668", "#4a2f56"]);
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y + 14);
  ctx.quadraticCurveTo(WIDTH / 2, FLOOR_Y - 16, WIDTH, FLOOR_Y + 14);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.fill();
  const light = ctx.createRadialGradient(480, 0, 20, 480, 0, 470);
  light.addColorStop(0, "rgba(255, 196, 140, 0.42)");
  light.addColorStop(1, "rgba(255, 196, 140, 0)");
  ctx.save();
  ctx.translate(0, 440);
  ctx.scale(1, 0.24);
  ctx.fillStyle = light;
  ctx.fillRect(0, -400, WIDTH, 820);
  ctx.restore();
  ctx.strokeStyle = "rgba(38, 20, 52, 0.35)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.stroke(
    new Path2D(
      "M150 402 q40 -10 84 -4 q18 10 60 6 M420 372 q34 8 70 2 M360 500 q50 -12 96 0 q30 12 74 4 M660 510 q40 -8 90 0 M700 372 q30 6 74 0 M60 442 q24 -6 50 0",
    ),
  );
}

function paintFrontRocks(ctx: Canvas) {
  ctx.fillStyle = "#160c24";
  ctx.fill(new Path2D(FRONT_ROCKS));
}

function paintDimEdges(ctx: Canvas) {
  const edges = ctx.createRadialGradient(480, 280, 300, 480, 280, 620);
  edges.addColorStop(0, "rgba(14, 6, 24, 0)");
  edges.addColorStop(1, "rgba(14, 6, 24, 0.6)");
  ctx.fillStyle = edges;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawTorch(ctx: Canvas, { x, y }: Point, clockMs: number) {
  const flicker = 1 + Math.sin(clockMs / 90) * 0.06 + Math.sin(clockMs / 37) * 0.04;
  const glow = ctx.createRadialGradient(x, y - 12, 4, x, y - 12, 150 * flicker);
  glow.addColorStop(0, "rgba(255, 176, 84, 0.5)");
  glow.addColorStop(1, "rgba(255, 140, 60, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - 170, y - 180, 340, 340);
  ctx.fillStyle = "#1c112e";
  ctx.fill(new Path2D(`M${x - 6} ${y} h12 l-3 42 h-6 z`));
  drawFlame(ctx, x, y + 2, 13 * flicker, clockMs, "#ff8a2b");
  drawFlame(ctx, x, y + 1, 7 * flicker, clockMs + 200, "#ffe07a");
}

function drawFlame(
  ctx: Canvas,
  x: number,
  y: number,
  size: number,
  clockMs: number,
  color: string,
) {
  const lick = Math.sin(clockMs / 130) * size * 0.4;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - size, y);
  ctx.quadraticCurveTo(x - size * 1.1, y - size * 1.4, x + lick, y - size * 2.9);
  ctx.quadraticCurveTo(x + size * 1.1, y - size * 1.4, x + size, y);
  ctx.quadraticCurveTo(x, y + size * 0.8, x - size, y);
  ctx.fill();
}

function drawEmbers(ctx: Canvas, nowMs: number) {
  for (let ember = 0; ember < EMBERS; ember++) {
    const lifeMs = 5200 + (ember % 7) * 700;
    const share = ((nowMs + ember * 977) % lifeMs) / lifeMs;
    const x = ((ember * 137) % WIDTH) + Math.sin(share * 7 + ember) * 22;
    const y = 470 - share * 400;
    ctx.fillStyle = `rgba(255, 190, 110, ${Math.sin(share * Math.PI) * 0.5})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.2 + (ember % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
}
