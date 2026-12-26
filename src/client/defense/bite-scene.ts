import { biteLayout, jawGap, snapCue, type SnapCue } from "../../game/defenses/bite.ts";
import type { DefenseSetup } from "../../game/defenses/defense.ts";
import { INK, at, blob, createBrush, oval, svg, type Brush, type Canvas } from "../art/brush.ts";
import { dragonColors, type DragonColors } from "../art/dragon.ts";
import { HEIGHT, WIDTH } from "../art/still.ts";
import { CREAM, GOLD, GREEN, drawWords } from "../art/words.ts";
import { createDefenders, type Cast, type DefenseScene } from "./scene-parts.ts";

const TOOTH = "#fffaf0";
const GUM = "#e86a86";
const MOUTH_CENTER = at(480, 290);
const RING = { x: 92, y: 88 };
const TEETH = 8;
const TOOTH_GAP = 84;
const GUM_DEPTH = 64;
const REACH = { closed: 18, open: 158 };
const BLOCK_FLASH_MS = 250;
const PROPPED_GAP = 0.52;
const OPENING_EASE = 0.25;

export function createBiteScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = biteLayout(setup);
  const colors = dragonColors(setup.fierce);
  let shownGap = 1;
  let propping = false;
  const defenders = createDefenders(setup, cast, {
    scale: 0.92,
    postureOf: () =>
      propping
        ? { handLy: -118, handLx: 14, handRy: -112, handRx: -22, clubTurn: 0.5, glare: 1 }
        : {},
  });
  defenders.stand(layout.defenderId, MOUTH_CENTER.x, MOUTH_CENTER.y + 82);

  function easeGap(cue: SnapCue | undefined) {
    const wanted = propping ? Math.max(PROPPED_GAP, jawGap(cue)) : jawGap(cue);
    shownGap = wanted < shownGap ? wanted : shownGap + (wanted - shownGap) * OPENING_EASE;
  }

  return {
    placeOf: () => at(MOUTH_CENTER.x, MOUTH_CENTER.y - 50),
    hop: defenders.hop,
    react: defenders.react,
    draw(ctx, { nowMs, clockMs, verdicts }) {
      const cue = snapCue(layout, nowMs);
      const settled = verdicts.some(({ beat, tone }) => beat === cue?.beat && tone !== "slip");
      propping = verdicts.some(
        ({ tone, atMs }) => tone === "good" && nowMs - atMs < BLOCK_FLASH_MS,
      );
      easeGap(cue);
      drawGullet(ctx, clockMs);
      defenders.draw(ctx, clockMs);
      const reach = REACH.closed + shownGap * REACH.open;
      drawJaw(ctx, MOUTH_CENTER.y - reach, -1, colors);
      drawJaw(ctx, MOUTH_CENTER.y + reach, 1, colors);
      drawCue(ctx, settled ? undefined : cue, propping);
    },
  };
}

function drawGullet(ctx: Canvas, clockMs: number) {
  const brush = createBrush(ctx);
  ctx.fillStyle = "#4a1030";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#340a24";
  ctx.fill(oval(480, 250, 300, 170));
  ctx.fillStyle = "#23061a";
  ctx.fill(oval(480, 236, 190, 116));
  const swing = Math.sin(clockMs / 500) * 7;
  brush.solid(
    svg(
      `M456 96 H504 Q506 140 ${492 + swing} 152 Q${480 + swing} 176 ${468 + swing} 152 Q454 140 456 96 z`,
    ),
    GUM,
  );
  brush.solid(
    blob([
      [190, 420],
      [330, 356],
      [480, 380],
      [630, 356],
      [770, 420],
      [740, 540],
      [220, 540],
    ]),
    GUM,
  );
  brush.outline(svg("M480 392 Q474 440 482 500"), 5);
}

function drawJaw(ctx: Canvas, tipsY: number, side: number, colors: DragonColors) {
  const brush = createBrush(ctx);
  const gum = tipsY + side * GUM_DEPTH;
  for (let tooth = 0; tooth < TEETH; tooth++) {
    const x = MOUTH_CENTER.x + (tooth - (TEETH - 1) / 2) * TOOTH_GAP;
    const long = tooth % 3 === 1 ? 0 : 12;
    brush.solid(
      svg(
        `M${x - 38} ${gum + side * 12} Q${x - 22} ${gum - side * 20} ${x + 2} ${tipsY + side * long} Q${x + 26} ${gum - side * 18} ${x + 38} ${gum + side * 12} z`,
      ),
      TOOTH,
    );
  }
  brush.solid(
    svg(
      `M-20 ${gum + side * 8} Q480 ${gum - side * 20} 980 ${gum + side * 8} V${gum + side * 130} H-20 z`,
    ),
    GUM,
  );
  const back = gum + side * 480;
  brush.solid(
    svg(
      `M-30 ${gum + side * 120} Q20 ${gum + side * 26} 130 ${gum + side * 22} Q480 ${gum + side * 2} 830 ${gum + side * 22} Q940 ${gum + side * 26} 990 ${gum + side * 120} V${back} H-30 z`,
    ),
    colors.hide,
  );
  if (side < 0) {
    drawSnout(brush, gum, colors);
  } else {
    brush.outline(svg(`M300 ${gum + 74} Q480 ${gum + 96} 660 ${gum + 74}`), 5);
  }
}

function drawSnout(brush: Brush, gum: number, colors: DragonColors) {
  for (const flip of [-1, 1]) {
    brush.flat(oval(480 + flip * 66, gum - 42, 19, 12, flip * 0.3), INK);
    const x = 480 + flip * 215;
    const y = gum - 104;
    brush.solid(oval(x, y, 54, 46), colors.eye);
    brush.flat(oval(x - flip * 10, y + 8, 11, 28), INK);
    brush.solid(
      svg(
        `M${x + flip * 72} ${y - 62} Q${x} ${y - 66} ${x - flip * 70} ${y + 4} L${x - flip * 62} ${y - 34} Q${x} ${y - 96} ${x + flip * 74} ${y - 84} z`,
      ),
      colors.hide,
    );
  }
}

function drawCue(ctx: Canvas, cue: SnapCue | undefined, propping: boolean) {
  if (propping) {
    drawRing(ctx, 1, 14, "#7fc8f8");
    return;
  }
  if (cue === undefined) {
    return;
  }
  const above = at(MOUTH_CENTER.x, MOUTH_CENTER.y - 124);
  if (cue.broken) {
    ctx.setLineDash([26, 22]);
    drawRing(ctx, 1.7, 8, "#b8a8cc");
    ctx.setLineDash([]);
    drawWords(ctx, "FAKE!", above, { size: 46, color: "#cbb8dc" });
    return;
  }
  drawRing(ctx, 1, 5, CREAM);
  drawRing(ctx, 1 + cue.left * 1.6, 11, cue.ready ? GREEN : GOLD);
  if (cue.ready) {
    drawWords(ctx, "NOW!", above, { size: 54, color: GREEN });
  }
}

function drawRing(ctx: Canvas, scale: number, width: number, color: string) {
  for (const [stroke, extra] of [
    [INK, 7],
    [color, 0],
  ] as const) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width + extra;
    ctx.stroke(oval(MOUTH_CENTER.x, MOUTH_CENTER.y, RING.x * scale, RING.y * scale));
  }
}
