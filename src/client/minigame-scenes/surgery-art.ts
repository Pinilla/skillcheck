import type { Point } from "../../game/geometry.ts";
import { blob, createBrush, oval, svg, tube, type Brush, type Canvas } from "../art/brush.ts";
import { SKIN } from "../art/colors.ts";
import { HEIGHT, WIDTH } from "../art/still.ts";

export const FLESH = "#ffc4ae";
export const WALL = "#d5404a";
export const BLADE = "#c3cbda";

const DRAPE = "#2f8c88";
const DRAPE_FOLD = "#26736f";
const GO = "#58b85c";
const GLOVE = "#7fd3dc";
const BLIND_LIGHT = 74;

const PATIENTS = {
  troll: { skin: "#7fb04a", paint: paintWarts },
  person: { skin: SKIN, paint: paintFreckles },
  dragon: { skin: "#f4dc8a", paint: paintBellyPlates },
};

export type Patient = keyof typeof PATIENTS;

export function paintPatient(ctx: Canvas, patient: Patient) {
  const { skin, paint } = PATIENTS[patient];
  const brush = createBrush(ctx);
  ctx.fillStyle = DRAPE;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = DRAPE_FOLD;
  for (const x of [-20, 150, 330, 540, 720, 890]) {
    ctx.fill(svg(`M${x} 0 h40 Q${x + 80} 270 ${x + 20} 540 h-46 Q${x + 30} 270 ${x} 0 z`));
  }
  const body = blob([
    [28, 28],
    [480, 30],
    [932, 28],
    [954, 290],
    [932, 552],
    [480, 554],
    [28, 552],
    [6, 290],
  ]);
  brush.solid(body, skin);
  brush.inside(body, () => paint(brush));
  brush.outline(body, 7);
}

function paintWarts(brush: Brush) {
  for (const [x, y, radius] of [
    [70, 250, 9],
    [890, 330, 11],
    [905, 180, 7],
    [60, 420, 7],
    [500, 96, 8],
    [300, 505, 7],
  ] as const) {
    brush.solid(oval(x, y, radius), "#9cc862");
  }
}

function paintFreckles(brush: Brush) {
  for (const [x, y] of [
    [64, 230],
    [80, 250],
    [60, 262],
    [890, 340],
    [906, 356],
    [884, 366],
    [500, 94],
    [520, 104],
  ] as const) {
    brush.flat(oval(x, y, 4), "#d9946a");
  }
}

function paintBellyPlates(brush: Brush) {
  for (let y = 100; y < HEIGHT; y += 74) {
    brush.outline(svg(`M0 ${y} Q480 ${y + 36} 960 ${y}`), 4);
  }
}

export function drawDarkness(ctx: Canvas, light: Point) {
  const shade = new Path2D();
  shade.rect(0, 0, WIDTH, HEIGHT);
  shade.arc(light.x, light.y, BLIND_LIGHT, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(8, 3, 16, 0.97)";
  ctx.fill(shade, "evenodd");
}

export function drawStartPad(ctx: Canvas, { x, y }: Point, radius: number) {
  const brush = createBrush(ctx);
  brush.solid(oval(x, y, radius), GO);
  brush.flat(svg(`M${x - 5} ${y - 14} h10 v9 h9 v10 h-9 v9 h-10 v-9 h-9 v-10 h9 z`), "#ffffff");
}

export function drawBeckoningPad(ctx: Canvas, center: Point, radius: number, clockMs: number) {
  drawStartPad(ctx, center, radius * (1 + Math.sin(clockMs / 160) * 0.07));
}

export function drawHand(brush: Brush) {
  brush.solid(tube({ x: 78, y: 88 }, { x: 88, y: 99 }, { x: 98, y: 111 }, 34, 42), GLOVE);
  brush.solid(oval(72, 80, 27, 23, 0.7), GLOVE);
  brush.solid(tube({ x: 74, y: 66 }, { x: 58, y: 52 }, { x: 44, y: 46 }, 17, 13), GLOVE);
  brush.solid(tube({ x: 58, y: 88 }, { x: 46, y: 76 }, { x: 42, y: 62 }, 17, 13), GLOVE);
}
