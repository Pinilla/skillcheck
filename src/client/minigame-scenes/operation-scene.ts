import type { Effects } from "../../game/effects.ts";
import { pointAlongPolyline, polylineLength, type Point } from "../../game/geometry.ts";
import { WALL_THICKNESS } from "../../game/minigames/operation-path.ts";
import type { OperationLayout, OperationState } from "../../game/minigames/operation.ts";
import {
  INK,
  blob,
  createBrush,
  oval,
  polygon,
  svg,
  tube,
  type Brush,
  type Canvas,
} from "../art/brush.ts";
import { HEIGHT, WIDTH, paintedOnce } from "../art/still.ts";
import type { MinigameScene } from "./minigame-scene.ts";

const DRAPE = "#2f8c88";
const DRAPE_FOLD = "#26736f";
const FLESH = "#ffc4ae";
const WALL = "#d5404a";
const GERM = "#a65ad8";
const GOLD = "#f2c14e";
const GO = "#58b85c";
const STEEL = "#c3cbda";
const GLOVE = "#7fd3dc";
const ARROW = "#ef9f8b";
const STITCH_GAP = 24;
const ARROW_GAP = 72;
const BLIND_LIGHT = 74;
type Skin = { skin: string; paint(ctx: Canvas, brush: Brush): void };

const PATIENTS = {
  troll: { skin: "#7fb04a", paint: paintWarts },
  person: { skin: "#f2b88c", paint: paintFreckles },
  dragon: { skin: "#f4dc8a", paint: paintBellyPlates },
};

export type Patient = keyof typeof PATIENTS;

export function createOperationScene(
  layout: OperationLayout,
  effects: Effects,
  patient: Patient,
): MinigameScene<OperationState> {
  const drawTable = paintedOnce((ctx) => paintTable(ctx, layout, PATIENTS[patient]));
  const blind = effects.has("blind");
  const track = tracedCorridors(layout);
  const length = polylineLength(layout.path);
  return {
    hud: (state) => ({
      timeLeft: 1 - state.elapsedMs / state.timeLimitMs,
      hint: touchesText(state),
      signal: signalFor(state),
    }),
    draw(ctx, state, clockMs) {
      const buzz = state.touching ? Math.sin(clockMs / 9) * 3 : 0;
      ctx.save();
      ctx.translate(buzz, 0);
      drawTable(ctx);
      if (state.touching) {
        drawBuzz(ctx, track, layout, clockMs);
      }
      if (layout.route === "one-way" && state.phase !== "waiting") {
        drawStitches(ctx, layout, state.progress * length);
      }
      drawStart(ctx, layout, state, clockMs);
      if (blind) {
        drawDarkness(ctx, state.needle ?? state.resumePoint);
      }
      drawGoal(ctx, state, clockMs);
      drawResumePoint(ctx, state);
      ctx.restore();
      drawTool(ctx, state, clockMs);
    },
  };
}

function signalFor(state: OperationState): string {
  if (state.phase === "waiting") {
    return "Click the green pad";
  }
  if (state.phase !== "operating") {
    return "";
  }
  if (!state.onTrack) {
    return "Back to the ring!";
  }
  if (state.carrying) {
    return "Bring it back!";
  }
  return state.layout.route === "there-and-back" ? "Grab the germ" : "";
}

function touchesText({ allowedTouches, touches }: OperationState): string {
  return allowedTouches === 0 ? "Don't touch the sides" : `Touches ${touches}/${allowedTouches}`;
}

function tracedCorridors({ path, deadEnds }: OperationLayout): Path2D {
  const track = new Path2D();
  for (const corridor of [path, ...deadEnds]) {
    corridor.forEach(({ x, y }, index) => (index === 0 ? track.moveTo(x, y) : track.lineTo(x, y)));
  }
  return track;
}

function paintArrows(brush: Brush, layout: OperationLayout) {
  for (let along = ARROW_GAP; along < layout.length - layout.padRadius; along += ARROW_GAP) {
    const { place, angle } = headingAt(layout.path, along);
    brush.turned(place, angle, () => brush.flat(svg("M-6 -9 L7 0 L-6 9 L-2 0 z"), ARROW));
  }
}

function headingAt(path: readonly Point[], along: number): { place: Point; angle: number } {
  const from = pointAlongPolyline(path, along - 4);
  const to = pointAlongPolyline(path, along + 4);
  return {
    place: pointAlongPolyline(path, along),
    angle: Math.atan2(to.y - from.y, to.x - from.x),
  };
}

function strokeTrack(ctx: Canvas, track: Path2D, width: number, color: string) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(track);
}

function paintTable(ctx: Canvas, layout: OperationLayout, { skin, paint }: Skin) {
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
  brush.inside(body, () => paint(ctx, brush));
  brush.outline(body, 7);
  const track = tracedCorridors(layout);
  const { corridorWidth } = layout;
  strokeTrack(ctx, track, corridorWidth + WALL_THICKNESS * 2 + 9, INK);
  strokeTrack(ctx, track, corridorWidth + WALL_THICKNESS * 2, WALL);
  strokeTrack(ctx, track, corridorWidth, FLESH);
  if (layout.deadEnds.length === 0) {
    paintArrows(brush, layout);
  }
}

function paintWarts(ctx: Canvas, brush: Brush) {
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

function paintFreckles(ctx: Canvas) {
  ctx.fillStyle = "#d9946a";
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
    ctx.fill(oval(x, y, 4));
  }
}

function paintBellyPlates(ctx: Canvas, brush: Brush) {
  for (let y = 100; y < HEIGHT; y += 74) {
    brush.outline(svg(`M0 ${y} Q480 ${y + 36} 960 ${y}`), 4);
  }
}

function drawBuzz(ctx: Canvas, track: Path2D, { corridorWidth }: OperationLayout, clockMs: number) {
  const bright = Math.floor(clockMs / 60) % 2 === 0;
  ctx.save();
  strokeTrack(ctx, track, corridorWidth + WALL_THICKNESS * 2, bright ? "#fff27a" : "#ff8a2b");
  strokeTrack(ctx, track, corridorWidth, FLESH);
  ctx.restore();
}

function drawStitches(ctx: Canvas, layout: OperationLayout, doneLength: number) {
  const brush = createBrush(ctx);
  for (let along = STITCH_GAP; along < doneLength; along += STITCH_GAP) {
    const { place, angle } = headingAt(layout.path, along);
    brush.turned(place, angle, () => {
      brush.outline(svg("M-7 -9 L7 9 M7 -9 L-7 9"), 3.5);
    });
  }
}

function drawStart(ctx: Canvas, layout: OperationLayout, state: OperationState, clockMs: number) {
  const { x, y } = layout.path[0] ?? state.resumePoint;
  const brush = createBrush(ctx);
  const pulse = state.phase === "waiting" ? 1 + Math.sin(clockMs / 160) * 0.07 : 1;
  brush.solid(oval(x, y, layout.padRadius * pulse), GO);
  brush.flat(svg(`M${x - 5} ${y - 14} h10 v9 h9 v10 h-9 v9 h-10 v-9 h-9 v-10 h9 z`), "#ffffff");
}

function drawGoal(ctx: Canvas, { layout, carrying, goal }: OperationState, clockMs: number) {
  const brush = createBrush(ctx);
  if (carrying) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(goal.x, goal.y, layout.padRadius + 8 + Math.sin(clockMs / 120) * 3, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  if (layout.route === "there-and-back") {
    drawGerm(brush, goal, layout.carryRadius * 1.4, clockMs);
    return;
  }
  brush.solid(oval(goal.x, goal.y, layout.padRadius), GOLD);
  brush.solid(starAt(goal, layout.padRadius * 0.62), "#fff4c9");
}

function starAt({ x, y }: Point, radius: number): Path2D {
  return polygon(
    Array.from({ length: 10 }, (_, index) => {
      const reach = index % 2 === 0 ? radius : radius * 0.5;
      const angle = (index / 10) * Math.PI * 2 - Math.PI / 2;
      return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach] as const;
    }),
  );
}

function drawGerm(brush: Brush, { x, y }: Point, radius: number, clockMs: number) {
  brush.turned({ x, y }, Math.sin(clockMs / 200) * 0.2, () => {
    for (let spike = 0; spike < 8; spike++) {
      const angle = (spike / 8) * Math.PI * 2;
      const tip = { x: Math.cos(angle) * radius * 1.4, y: Math.sin(angle) * radius * 1.4 };
      brush.outline(svg(`M0 0 L${tip.x} ${tip.y}`), 4);
      brush.flat(oval(tip.x, tip.y, radius * 0.22), GERM);
    }
    brush.solid(oval(0, 0, radius), GERM);
    for (const side of [-1, 1]) {
      brush.flat(oval(side * radius * 0.38, -radius * 0.15, radius * 0.3), "#ffffff");
      brush.flat(oval(side * radius * 0.32, -radius * 0.08, radius * 0.14), INK);
    }
    brush.outline(
      svg(`M${-radius * 0.35} ${radius * 0.5} q${radius * 0.35} -6 ${radius * 0.7} 0`),
      2.5,
    );
  });
}

function drawResumePoint(ctx: Canvas, state: OperationState) {
  if (state.phase !== "operating" || state.onTrack) {
    return;
  }
  const radius = 16 + Math.sin(state.elapsedMs / 90) * 4;
  for (const [color, width] of [
    [INK, 9],
    ["#7fc8f8", 4.5],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(state.resumePoint.x, state.resumePoint.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawDarkness(ctx: Canvas, light: Point) {
  const shade = new Path2D();
  shade.rect(0, 0, WIDTH, HEIGHT);
  shade.arc(light.x, light.y, BLIND_LIGHT, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(8, 3, 16, 0.97)";
  ctx.fill(shade, "evenodd");
}

function drawTool(
  ctx: Canvas,
  { needle, carrying, touching, layout }: OperationState,
  clockMs: number,
) {
  if (needle === undefined) {
    return;
  }
  const brush = createBrush(ctx);
  ctx.save();
  ctx.translate(needle.x, needle.y);
  if (carrying) {
    drawGerm(brush, { x: 0, y: 0 }, layout.carryRadius, clockMs);
  }
  brush.solid(
    polygon([
      [0, 0],
      [54, 44],
      [68, 74],
      [40, 60],
    ]),
    STEEL,
  );
  brush.solid(tube({ x: 78, y: 88 }, { x: 88, y: 99 }, { x: 98, y: 111 }, 34, 42), GLOVE);
  brush.solid(oval(72, 80, 27, 23, 0.7), GLOVE);
  brush.solid(tube({ x: 74, y: 66 }, { x: 58, y: 52 }, { x: 44, y: 46 }, 17, 13), GLOVE);
  brush.solid(tube({ x: 58, y: 88 }, { x: 46, y: 76 }, { x: 42, y: 62 }, 17, 13), GLOVE);
  brush.solid(oval(0, 0, 5.5), touching ? "#ff5a4a" : "#ffffff");
  ctx.restore();
}
