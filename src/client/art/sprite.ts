import type { Canvas } from "./brush.ts";
import { contextOf } from "./still.ts";

export type Reach = { left: number; right: number; up: number; down: number };

export type Sprite = {
  show(ctx: Canvas, nowMs: number, paint: (ctx: Canvas) => void): void;
  expire(): void;
};

type Painting = { canvas: HTMLCanvasElement; left: number; up: number; pixelsPerUnit: number };

const REPAINT = { everyMs: 33, everyFrames: 2 };
const TURN_MS = 11;

let spritesMade = 0;

export function createSprite(reach: Reach): Sprite {
  const turn = spritesMade++;
  const canvas = document.createElement("canvas");
  let painting: Painting | undefined;
  let paintedSlot = 0;
  let framesShown = 0;

  function isDue(slot: number): boolean {
    return framesShown >= REPAINT.everyFrames && slot !== paintedSlot;
  }

  return {
    show(ctx, nowMs, paint) {
      const slot = Math.floor((nowMs + turn * TURN_MS) / REPAINT.everyMs);
      if (painting === undefined || isDue(slot)) {
        framesShown = painting === undefined ? turn % REPAINT.everyFrames : 0;
        painting = paintedAt(pixelsPerUnitOf(ctx), canvas, reach, paint);
        paintedSlot = slot;
      }
      framesShown += 1;
      stamp(ctx, painting);
    },
    expire() {
      painting = undefined;
    },
  };
}

function pixelsPerUnitOf(ctx: Canvas): number {
  const { a, b } = ctx.getTransform();
  return Math.hypot(a, b);
}

function paintedAt(
  pixelsPerUnit: number,
  canvas: HTMLCanvasElement,
  reach: Reach,
  paint: (ctx: Canvas) => void,
): Painting {
  const left = Math.ceil(reach.left * pixelsPerUnit);
  const up = Math.ceil(reach.up * pixelsPerUnit);
  const width = left + Math.ceil(reach.right * pixelsPerUnit);
  const height = up + Math.ceil(reach.down * pixelsPerUnit);
  const ctx = clearedContext(canvas, width, height);
  ctx.save();
  ctx.translate(left, up);
  ctx.scale(pixelsPerUnit, pixelsPerUnit);
  paint(ctx);
  ctx.restore();
  return { canvas, left, up, pixelsPerUnit };
}

function clearedContext(canvas: HTMLCanvasElement, width: number, height: number): Canvas {
  const ctx = contextOf(canvas);
  if (canvas.width === width && canvas.height === height) {
    ctx.clearRect(0, 0, width, height);
  } else {
    canvas.width = width;
    canvas.height = height;
  }
  return ctx;
}

function stamp(ctx: Canvas, { canvas, left, up, pixelsPerUnit }: Painting) {
  const { a, b, c, d, e, f } = ctx.getTransform();
  ctx.save();
  ctx.setTransform(
    a / pixelsPerUnit,
    b / pixelsPerUnit,
    c / pixelsPerUnit,
    d / pixelsPerUnit,
    Math.round(e),
    Math.round(f),
  );
  ctx.drawImage(canvas, -left, -up);
  ctx.restore();
}
