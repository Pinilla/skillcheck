import type { Point } from "../game/geometry.ts";
import type { Canvas } from "./art/brush.ts";
import { contextOf } from "./art/still.ts";

export type Size = { width: number; height: number };

export type Picture = (ctx: Canvas, size: Size, nowMs: number) => void;

export type Screen = {
  canvas: HTMLCanvasElement;
  size(): Size;
  pointOf(event: PointerEvent): Point;
  show(picture: Picture): () => void;
};

const BACKGROUND = "#1b1424";
const SHARPEST = 2;

export function openScreen(parent: HTMLElement): Screen {
  const canvas = document.createElement("canvas");
  const ctx = contextOf(canvas);
  const pictures = new Set<Picture>();
  parent.prepend(canvas);

  function size(): Size {
    return { width: canvas.clientWidth, height: canvas.clientHeight };
  }

  function fitWindow({ width, height }: Size) {
    const density = Math.min(SHARPEST, window.devicePixelRatio || 1);
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(density, 0, 0, density, 0, 0);
  }

  function drawFrame() {
    requestAnimationFrame(drawFrame);
    const current = size();
    fitWindow(current);
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, current.width, current.height);
    for (const picture of [...pictures]) {
      ctx.save();
      picture(ctx, current, performance.now());
      ctx.restore();
    }
  }

  requestAnimationFrame(drawFrame);
  return {
    canvas,
    size,
    pointOf(event) {
      const bounds = canvas.getBoundingClientRect();
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    },
    show(picture) {
      pictures.add(picture);
      return () => pictures.delete(picture);
    },
  };
}
