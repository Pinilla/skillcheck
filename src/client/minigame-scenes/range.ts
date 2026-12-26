import type { Point } from "../../game/geometry.ts";
import { TARGET_RINGS } from "../../game/minigames/targets.ts";
import { INK, createBrush, oval, svg, type Brush, type Canvas } from "../art/brush.ts";
import { drawCrosshair, drawRevolver, muzzlePoint } from "../art/revolver.ts";
import { HEIGHT, WIDTH, dim, paintedOnce, vertical } from "../art/still.ts";
import { FONT } from "../art/words.ts";

export type Range = {
  drawBackdrop(ctx: Canvas): void;
  drawDarkness(ctx: Canvas): void;
  drawGun(
    ctx: Canvas,
    shots: readonly Point[],
    crosshair: Point | undefined,
    clockMs: number,
  ): void;
};

type Building = { x: number; width: number; top: number; sign: string; color: string };

const HORIZON = 372;
const BREAK_MS = 460;
const FLASH_MS = 110;
const BLIND_DARKNESS = 0.82;
const RED = "#e5423a";
const CREAM = "#fff4dc";

export function createRange(blind: boolean): Range {
  const drawTown = paintedOnce(paintTown);
  let shotsSeen = 0;
  let shotAtMs = -Infinity;

  return {
    drawBackdrop: (ctx) => drawTown(ctx),
    drawDarkness(ctx) {
      if (blind) {
        dim(ctx, BLIND_DARKNESS);
      }
    },
    drawGun(ctx, shots, crosshair, clockMs) {
      if (shots.length > shotsSeen) {
        shotsSeen = shots.length;
        shotAtMs = clockMs;
      }
      shots.forEach((shot) => drawBulletHole(ctx, shot));
      const aim = crosshair ?? { x: 480, y: 300 };
      const msSinceShot = clockMs - shotAtMs;
      if (msSinceShot < FLASH_MS) {
        drawFlash(ctx, muzzlePoint(aim), msSinceShot / FLASH_MS);
      }
      drawRevolver(ctx, aim, msSinceShot);
      drawCrosshair(ctx, aim);
    },
  };
}

export function drawTarget(ctx: Canvas, center: Point, radius: number) {
  const brush = createBrush(ctx);
  ctx.fillStyle = "rgba(28, 18, 38, 0.28)";
  ctx.fill(oval(center.x + radius * 0.14, center.y + radius * 0.16, radius * 1.08));
  drawRings(brush, center, radius);
  brush.outline(oval(center.x, center.y, radius), Math.max(3, radius * 0.09));
}

function drawRings(brush: Brush, center: Point, radius: number) {
  [...TARGET_RINGS].reverse().forEach((ring, index) => {
    const color = index % 2 === 0 ? RED : CREAM;
    brush.shaded(oval(center.x, center.y, radius * ring.radiusFraction), color);
  });
}

export function drawBrokenTarget(ctx: Canvas, center: Point, radius: number, msSinceHit: number) {
  const share = msSinceHit / BREAK_MS;
  if (share < 0 || share > 1) {
    return;
  }
  const brush = createBrush(ctx);
  ctx.save();
  ctx.globalAlpha = 1 - share ** 3;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(center.x + side * share * 70, center.y - share * 50 + share * share * 190);
    ctx.rotate(side * share * 1.8);
    const half = svg(
      `M0 ${-radius} L${side * radius * 0.2} ${-radius * 0.3} L${-side * radius * 0.12} ${radius * 0.2} L0 ${radius} A${radius} ${radius} 0 0 ${side < 0 ? 1 : 0} 0 ${-radius} z`,
    );
    brush.inside(half, () => drawRings(brush, { x: 0, y: 0 }, radius));
    brush.outline(half, 4);
    ctx.restore();
  }
  ctx.restore();
}

function drawBulletHole(ctx: Canvas, { x, y }: Point) {
  const brush = createBrush(ctx);
  brush.outline(
    svg(`M${x - 11} ${y - 5} L${x + 10} ${y + 6} M${x - 4} ${y + 11} L${x + 5} ${y - 11}`),
    2,
  );
  brush.flat(oval(x, y, 5.5), INK);
}

function drawFlash(ctx: Canvas, { x, y }: Point, share: number) {
  const brush = createBrush(ctx);
  const size = 54 * (0.7 + share * 0.6);
  const points = Array.from({ length: 16 }, (_, index) => {
    const reach = index % 2 === 0 ? size : size * 0.45;
    const angle = (index / 16) * Math.PI * 2;
    return `${x + Math.cos(angle) * reach} ${y - 14 + Math.sin(angle) * reach}`;
  });
  brush.solid(svg(`M${points.join(" L")} z`), "#f2c14e");
  brush.flat(oval(x, y - 14, size * 0.36), "#fffbe8");
}

function paintTown(ctx: Canvas) {
  ctx.fillStyle = vertical(ctx, 0, HORIZON, ["#54307a", "#c9506e", "#f58a4c", "#ffc868"]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#ffe7a0";
  ctx.fill(oval(480, 330, 74));
  ctx.fillStyle = "#a8456a";
  ctx.fill(
    svg(
      "M150 372 L176 286 H292 L318 330 H362 L384 372 z M600 372 L626 304 H680 L704 266 H800 L836 372 z",
    ),
  );
  paintStreet(ctx);
  paintBuilding(ctx, { x: -30, width: 210, top: 118, sign: "SALOON", color: "#5b2f55" });
  paintBuilding(ctx, { x: 790, width: 210, top: 150, sign: "BANK", color: "#663457" });
  paintCactus(ctx, 236, 392, 0.9);
  paintCactus(ctx, 742, 398, 1.05);
}

function paintStreet(ctx: Canvas) {
  ctx.fillStyle = vertical(ctx, HORIZON, HEIGHT, ["#d98350", "#9c4f4a"]);
  ctx.fillRect(0, HORIZON, WIDTH, HEIGHT - HORIZON);
  ctx.fillStyle = "rgba(255, 214, 140, 0.28)";
  ctx.fill(svg("M440 372 H520 L760 540 H200 z"));
  ctx.fillStyle = "rgba(90, 40, 60, 0.3)";
  for (const [x, y, width] of [
    [270, 420, 46],
    [610, 440, 60],
    [360, 492, 70],
    [540, 400, 30],
    [160, 500, 60],
  ] as const) {
    ctx.fill(oval(x, y, width, 4));
  }
}

function paintBuilding(ctx: Canvas, { x, width, top, sign, color }: Building) {
  const brush = createBrush(ctx);
  const front = svg(
    `M${x} 420 V${top + 34} H${x + 26} V${top} H${x + width - 26} V${top + 34} H${x + width} V420 z`,
  );
  brush.shaded(front, color);
  ctx.fillStyle = "#ffcf73";
  for (const windowX of [x + 40, x + width - 84]) {
    ctx.fillRect(windowX, top + 110, 44, 52);
  }
  ctx.fillStyle = "#3a1c3c";
  ctx.fillRect(x + width / 2 - 24, 330, 48, 90);
  for (const windowX of [x + 40, x + width - 84]) {
    ctx.fillRect(windowX + 20, top + 110, 4, 52);
    ctx.fillRect(windowX, top + 134, 44, 4);
  }
  ctx.fillRect(x - 10, top + 84, width + 20, 12);
  ctx.fillStyle = "#ffe0a0";
  ctx.font = `900 25px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(sign, x + width / 2, top + 56);
}

function paintCactus(ctx: Canvas, x: number, y: number, size: number) {
  const brush = createBrush(ctx);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  brush.shaded(
    svg(
      "M-11 0 V-34 H-20 Q-36 -34 -36 -50 V-66 Q-36 -74 -29 -74 Q-22 -74 -22 -66 V-52 Q-22 -48 -18 -48 H-11 V-92 Q-11 -104 0 -104 Q11 -104 11 -92 V-34 H18 Q22 -34 22 -38 V-56 Q22 -64 29 -64 Q36 -64 36 -56 V-36 Q36 -20 20 -20 H11 V0 z",
    ),
    "#4d6b52",
  );
  ctx.restore();
}
