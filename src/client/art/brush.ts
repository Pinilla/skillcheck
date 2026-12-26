import type { Point } from "../../game/geometry.ts";

export type Canvas = CanvasRenderingContext2D;
export type Brush = ReturnType<typeof createBrush>;
export type Corner = readonly [number, number];

export const INK = "#1c1226";

const OUTLINE = 4.5;
const LIGHT_SHIFT = { x: -5, y: -6 };
const CURVE_STEPS = 10;

export function createBrush(ctx: Canvas, scale = 1) {
  const line = OUTLINE / Math.sqrt(scale);
  const light = { x: LIGHT_SHIFT.x / scale, y: LIGHT_SHIFT.y / scale };

  function outline(path: Path2D, width = line) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke(path);
  }

  function shaded(path: Path2D, color: string) {
    ctx.fillStyle = darker(color);
    ctx.fill(path);
    lightUp(path, color);
  }

  function lightUp(path: Path2D, color: string) {
    ctx.save();
    ctx.clip(path);
    ctx.translate(light.x, light.y);
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  }

  return {
    ctx,
    line,
    outline,
    shaded,
    solid(path: Path2D, color: string) {
      shaded(path, color);
      outline(path);
    },
    flat(path: Path2D, color: string) {
      ctx.fillStyle = color;
      ctx.fill(path);
    },
    fused(paths: readonly Path2D[], color: string) {
      for (const path of paths) {
        outline(path, line * 2);
      }
      for (const path of paths) {
        ctx.fillStyle = darker(color);
        ctx.fill(path);
      }
      for (const path of paths) {
        lightUp(path, color);
      }
    },
    inside(path: Path2D, draw: () => void) {
      ctx.save();
      ctx.clip(path);
      draw();
      ctx.restore();
    },
    turned(pivot: Point, angle: number, draw: () => void) {
      ctx.save();
      ctx.translate(pivot.x, pivot.y);
      ctx.rotate(angle);
      draw();
      ctx.restore();
    },
  };
}

export function at(x: number, y: number): Point {
  return { x, y };
}

export function blob(points: readonly Corner[]): Path2D {
  const path = new Path2D();
  const corners = points.map(([x, y]) => at(x, y));
  corners.forEach((corner, index) => {
    if (index === 0) {
      const start = middle(corners.at(-1) ?? corner, corner);
      path.moveTo(start.x, start.y);
    }
    const next = middle(corner, corners[index + 1] ?? corners[0] ?? corner);
    path.quadraticCurveTo(corner.x, corner.y, next.x, next.y);
  });
  path.closePath();
  return path;
}

export function polygon(points: readonly Corner[]): Path2D {
  const path = new Path2D();
  points.forEach(([x, y]) => path.lineTo(x, y));
  path.closePath();
  return path;
}

export function oval(x: number, y: number, radiusX: number, radiusY = radiusX, turn = 0): Path2D {
  const path = new Path2D();
  path.ellipse(x, y, radiusX, radiusY, turn, 0, Math.PI * 2);
  return path;
}

export function svg(data: string): Path2D {
  return new Path2D(data);
}

export function tube(
  from: Point,
  bend: Point,
  to: Point,
  startWidth: number,
  endWidth: number,
): Path2D {
  const left: Point[] = [];
  const right: Point[] = [];
  for (let step = 0; step <= CURVE_STEPS; step++) {
    const share = step / CURVE_STEPS;
    const point = curvePoint(from, bend, to, share);
    const normal = curveNormal(from, bend, to, share);
    const half = (startWidth + (endWidth - startWidth) * share) / 2;
    left.push(at(point.x + normal.x * half, point.y + normal.y * half));
    right.unshift(at(point.x - normal.x * half, point.y - normal.y * half));
  }
  const path = new Path2D();
  left.forEach(({ x, y }) => path.lineTo(x, y));
  addRoundEnd(path, to, endWidth / 2, curveNormal(from, bend, to, 1));
  right.forEach(({ x, y }) => path.lineTo(x, y));
  addRoundEnd(path, from, startWidth / 2, opposite(curveNormal(from, bend, to, 0)));
  path.closePath();
  return path;
}

function addRoundEnd(path: Path2D, center: Point, radius: number, normal: Point) {
  const angle = Math.atan2(normal.y, normal.x);
  path.arc(center.x, center.y, radius, angle, angle - Math.PI, true);
}

function opposite({ x, y }: Point): Point {
  return at(-x, -y);
}

export function curvePoint(from: Point, bend: Point, to: Point, share: number): Point {
  const rest = 1 - share;
  return at(
    rest * rest * from.x + 2 * rest * share * bend.x + share * share * to.x,
    rest * rest * from.y + 2 * rest * share * bend.y + share * share * to.y,
  );
}

function curveNormal(from: Point, bend: Point, to: Point, share: number): Point {
  const x = 2 * (1 - share) * (bend.x - from.x) + 2 * share * (to.x - bend.x);
  const y = 2 * (1 - share) * (bend.y - from.y) + 2 * share * (to.y - bend.y);
  const length = Math.hypot(x, y) || 1;
  return at(-y / length, x / length);
}

export function bendOf(from: Point, to: Point, length: number, side: number): Point {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const distance = Math.hypot(x, y) || 1;
  const slack = Math.sqrt(Math.max(0, length * length - distance * distance));
  const center = middle(from, to);
  return at(center.x - (y / distance) * slack * side, center.y + (x / distance) * slack * side);
}

export function rotated(point: Point, pivot: Point, angle: number): Point {
  const x = point.x - pivot.x;
  const y = point.y - pivot.y;
  return at(
    pivot.x + x * Math.cos(angle) - y * Math.sin(angle),
    pivot.y + x * Math.sin(angle) + y * Math.cos(angle),
  );
}

function middle(one: Point, other: Point): Point {
  return at((one.x + other.x) / 2, (one.y + other.y) / 2);
}

export function darker(color: string, share = 0.26): string {
  const value = Number.parseInt(color.slice(1), 16);
  const ink = Number.parseInt(INK.slice(1), 16);
  const mixed = [16, 8, 0].map((shift) => {
    const own = (value >> shift) & 255;
    const dark = (ink >> shift) & 255;
    return Math.round(own + (dark - own) * share);
  });
  return `rgb(${mixed.join(",")})`;
}
