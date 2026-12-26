import { pointAlongPolyline, polylineLength } from "../../../src/game/geometry.ts";
import { WALL_THICKNESS } from "../../../src/game/minigames/operation-path.ts";
import { INK, blob, createBrush, oval, polygon, svg, tube } from "../brush.js";
import { HEIGHT, WIDTH, paintedOnce } from "../still.js";

const DRAPE = "#2f8c88";
const DRAPE_FOLD = "#26736f";
const FLESH = "#ffc4ae";
const WALL = "#d5404a";
const GERM = "#a65ad8";
const GOLD = "#f2c14e";
const GO = "#58b85c";
const STEEL = "#c3cbda";
const GLOVE = "#7fd3dc";
const SLEEVE = "#f3f6fb";
const STITCH_GAP = 24;
const BLIND_LIGHT = 74;
const PATIENTS = {
  troll: { skin: "#7fb04a", paint: paintWarts },
  person: { skin: "#f2b88c", paint: paintFreckles },
  dragon: { skin: "#f4dc8a", paint: paintBellyPlates },
};

export function createOperationScene(layout, { effects, patient }) {
  const drawTable = paintedOnce((ctx) => paintTable(ctx, layout, PATIENTS[patient]));
  const blind = effects.has("blind");
  const track = tracedPath(layout.path);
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
        drawDarkness(ctx, state.needle ?? layout.path[0]);
      }
      drawGoal(ctx, state, clockMs);
      drawResumePoint(ctx, state);
      ctx.restore();
      drawTool(ctx, state, clockMs);
    },
  };
}

function signalFor(state) {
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

function touchesText({ allowedTouches, touches }) {
  return allowedTouches === 0 ? "Don't touch the sides" : `Touches ${touches}/${allowedTouches}`;
}

function tracedPath(points) {
  const path = new Path2D();
  points.forEach(({ x, y }, index) => (index === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
  return path;
}

function strokeTrack(ctx, track, width, color) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(track);
}

function paintTable(ctx, layout, { skin, paint }) {
  const brush = createBrush(ctx);
  ctx.fillStyle = DRAPE;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = DRAPE_FOLD;
  for (const x of [-20, 150, 330, 540, 720, 890]) {
    ctx.fill(svg(`M${x} 0 h40 Q${x + 80} 270 ${x + 20} 540 h-46 Q${x + 30} 270 ${x} 0 z`));
  }
  const body = blob([
    [30, 70],
    [480, 48],
    [930, 70],
    [944, 300],
    [925, 528],
    [480, 548],
    [35, 528],
    [16, 300],
  ]);
  brush.solid(body, skin);
  brush.inside(body, () => paint(ctx, brush));
  brush.outline(body, 7);
  const track = tracedPath(layout.path);
  const { corridorWidth } = layout;
  strokeTrack(ctx, track, corridorWidth + WALL_THICKNESS * 2 + 9, INK);
  strokeTrack(ctx, track, corridorWidth + WALL_THICKNESS * 2, WALL);
  strokeTrack(ctx, track, corridorWidth, FLESH);
}

function paintWarts(ctx, brush) {
  for (const [x, y, radius] of [
    [70, 250, 9],
    [890, 330, 11],
    [905, 180, 7],
    [60, 420, 7],
    [500, 96, 8],
    [300, 505, 7],
  ]) {
    brush.solid(oval(x, y, radius), "#9cc862");
  }
}

function paintFreckles(ctx) {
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
  ]) {
    ctx.fill(oval(x, y, 4));
  }
}

function paintBellyPlates(ctx, brush) {
  for (let y = 100; y < HEIGHT; y += 74) {
    brush.outline(svg(`M0 ${y} Q480 ${y + 36} 960 ${y}`), 4);
  }
}

function drawBuzz(ctx, track, { corridorWidth }, clockMs) {
  const bright = Math.floor(clockMs / 60) % 2 === 0;
  ctx.save();
  strokeTrack(ctx, track, corridorWidth + WALL_THICKNESS * 2, bright ? "#fff27a" : "#ff8a2b");
  strokeTrack(ctx, track, corridorWidth, FLESH);
  ctx.restore();
}

function drawStitches(ctx, layout, doneLength) {
  const brush = createBrush(ctx);
  for (let along = STITCH_GAP; along < doneLength; along += STITCH_GAP) {
    const from = pointAlongPolyline(layout.path, along - 4);
    const to = pointAlongPolyline(layout.path, along + 4);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    brush.turned(pointAlongPolyline(layout.path, along), angle, () => {
      brush.outline(svg("M-7 -9 L7 9 M7 -9 L-7 9"), 3.5);
    });
  }
}

function drawStart(ctx, layout, state, clockMs) {
  const { x, y } = layout.path[0];
  const brush = createBrush(ctx);
  const pulse = state.phase === "waiting" ? 1 + Math.sin(clockMs / 160) * 0.07 : 1;
  brush.solid(oval(x, y, layout.padRadius * pulse), GO);
  brush.flat(svg(`M${x - 5} ${y - 14} h10 v9 h9 v10 h-9 v9 h-10 v-9 h-9 v-10 h9 z`), "#ffffff");
}

function drawGoal(ctx, { layout, carrying, goal }, clockMs) {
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

function starAt({ x, y }, radius) {
  return polygon(
    Array.from({ length: 10 }, (_, index) => {
      const reach = index % 2 === 0 ? radius : radius * 0.5;
      const angle = (index / 10) * Math.PI * 2 - Math.PI / 2;
      return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach];
    }),
  );
}

function drawGerm(brush, { x, y }, radius, clockMs) {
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

function drawResumePoint(ctx, state) {
  if (state.phase !== "operating" || state.onTrack) {
    return;
  }
  const radius = 16 + Math.sin(state.elapsedMs / 90) * 4;
  for (const [color, width] of [
    [INK, 9],
    ["#7fc8f8", 4.5],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(state.resumePoint.x, state.resumePoint.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawDarkness(ctx, light) {
  const shade = new Path2D();
  shade.rect(0, 0, WIDTH, HEIGHT);
  shade.arc(light.x, light.y, BLIND_LIGHT, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(8, 3, 16, 0.97)";
  ctx.fill(shade, "evenodd");
}

function drawTool(ctx, { needle, carrying, touching, layout }, clockMs) {
  if (needle === undefined) {
    return;
  }
  const brush = createBrush(ctx);
  ctx.save();
  ctx.translate(needle.x, needle.y);
  if (carrying) {
    drawGerm(brush, { x: 0, y: 0 }, layout.carryRadius, clockMs);
  }
  brush.solid(tube({ x: 84, y: 96 }, { x: 190, y: 190 }, { x: 330, y: 520 }, 44, 110), SLEEVE);
  brush.solid(
    polygon([
      [0, 0],
      [54, 44],
      [68, 74],
      [40, 60],
    ]),
    STEEL,
  );
  brush.solid(oval(72, 80, 27, 23, 0.7), GLOVE);
  brush.solid(tube({ x: 74, y: 66 }, { x: 58, y: 52 }, { x: 44, y: 46 }, 17, 13), GLOVE);
  brush.solid(tube({ x: 58, y: 88 }, { x: 46, y: 76 }, { x: 42, y: 62 }, 17, 13), GLOVE);
  brush.solid(oval(0, 0, 5.5), touching ? "#ff5a4a" : "#ffffff");
  ctx.restore();
}
