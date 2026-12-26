export const WIDTH = 960;
export const HEIGHT = 540;

const DENSITY = 2;

export function paintedOnce(paint) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * DENSITY;
  canvas.height = HEIGHT * DENSITY;
  const ctx = canvas.getContext("2d");
  ctx.scale(DENSITY, DENSITY);
  paint(ctx);
  return (target) => target.drawImage(canvas, 0, 0, WIDTH, HEIGHT);
}

export function vertical(ctx, top, bottom, colors) {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
  return gradient;
}

export function dim(ctx, strength) {
  ctx.fillStyle = `rgba(8, 3, 16, ${strength})`;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}
