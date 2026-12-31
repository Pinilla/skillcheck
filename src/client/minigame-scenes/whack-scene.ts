import type { Effects } from "../../game/effects.ts";
import type { Point } from "../../game/geometry.ts";
import type { ScoringEvent } from "../../game/minigames/minigame.ts";
import {
  holeCenter,
  risenShare,
  type HoleKey,
  type PopKind,
  type PopState,
  type WhackLayout,
  type WhackState,
} from "../../game/minigames/whack.ts";
import { INK, at, createBrush, oval, svg, type Brush, type Canvas } from "../art/brush.ts";
import { GOLD } from "../art/colors.ts";
import { drawTurnedMallet } from "../art/carnie.ts";
import { drawBomb, drawBunny, drawMole } from "../art/critters.ts";
import { createHero } from "../art/heroes.ts";
import { WIDTH, HEIGHT, paintedOnce, vertical } from "../art/still.ts";
import { FONT, drawWords } from "../art/words.ts";
import type { MinigameScene } from "./minigame-scene.ts";

const BOARD = { x: 176, y: 104, width: 608, height: 424 };
const HOLE = { x: 66, y: 21 };
const POP_HEIGHT = 104;
const FEET = 24;
const SQUASH_MS = 160;
const SWING_MS = 200;
const BLIND_VISIBLE_MS = 500;
const WOOD = "#b9763f";
const RIM = "#7a4a2c";
const RED = "#d93a3f";
const CREAM = "#fff1d8";
const BULBS = 16;

export function createWhackScene(layout: WhackLayout, effects: Effects): MinigameScene<WhackState> {
  const drawBooth = paintedOnce((ctx) => paintBooth(ctx, layout));
  const carnie = createHero("carnie", {
    place: at(90, 526),
    scale: 1.08,
    posture: () => ({ emptyHanded: 1, handRy: -34, handLy: -6 }),
  });
  const blind = effects.has("blind");
  let seenEvents = 0;

  function reactToNews(events: readonly ScoringEvent[], clockMs: number) {
    for (const { tone, text } of events.slice(seenEvents)) {
      if (tone === "gain") {
        carnie.cheer(clockMs);
      } else if (/Boom|Bunny/.test(text)) {
        carnie.hurt(clockMs);
      }
    }
    seenEvents = events.length;
  }

  return {
    hud: (state) => ({
      timeLeft: 1 - state.msSinceStart / layout.endMs,
      hint: hintFor(effects),
    }),
    draw(ctx, state, clockMs) {
      reactToNews(state.events, clockMs);
      drawBooth(ctx);
      drawBulbs(ctx, clockMs);
      carnie.draw(ctx, clockMs);
      layout.holeKeys.forEach((_, hole) => {
        const shown = visiblePopIn(hole, state, blind);
        if (shown !== undefined) {
          drawPop(ctx, hole, shown.kind, shown.pop, layout.upMs, clockMs);
        }
      });
      state.msSinceWhackByHole.forEach((ms, hole) => {
        if (ms !== undefined && ms < SWING_MS) {
          drawSwing(ctx, holeCenter(hole), ms / SWING_MS);
        }
      });
    },
  };
}

function hintFor(effects: Effects): string {
  if (effects.has("confused")) {
    return "Upside down!";
  }
  return effects.has("blind") ? "Blind: they duck into the dark" : "";
}

function visiblePopIn(
  hole: number,
  state: WhackState,
  blind: boolean,
): { kind: PopKind; pop: PopState } | undefined {
  for (const [index, { kind, hole: ownHole }] of state.layout.pops.entries()) {
    const pop = state.pops[index];
    if (ownHole === hole && pop !== undefined && isVisible(pop, blind)) {
      return { kind, pop };
    }
  }
  return undefined;
}

function isVisible(pop: PopState, blind: boolean): boolean {
  if (pop.status === "up") {
    return !blind || pop.msSinceRise < BLIND_VISIBLE_MS;
  }
  return pop.status === "whacked" && (pop.msSinceEnd ?? Infinity) < SQUASH_MS;
}

function drawPop(
  ctx: Canvas,
  hole: number,
  kind: PopKind,
  pop: PopState,
  upMs: number,
  clockMs: number,
) {
  const center = holeCenter(hole);
  const whacked = pop.status === "whacked";
  const wobble = whacked ? 0 : Math.sin(clockMs / 90 + hole) * 0.03;
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.clip(svg(`M-90 -150 H90 V0 H${HOLE.x} A${HOLE.x} ${HOLE.y} 0 0 1 ${-HOLE.x} 0 H-90 z`));
  ctx.translate(0, FEET + POP_HEIGHT * (1 - risenShare(pop, upMs)));
  ctx.rotate(wobble);
  ctx.scale(whacked ? 1.25 : 1, whacked ? 0.5 : 1);
  drawCritter(createBrush(ctx), kind, pop, clockMs);
  ctx.restore();
}

function drawCritter(brush: Brush, kind: PopKind, pop: PopState, clockMs: number) {
  const dazed = pop.status === "whacked";
  switch (kind) {
    case "bomb":
      drawBomb(brush, clockMs);
      return;
    case "bunny":
      drawBunny(brush, dazed);
      return;
    default:
      drawMole(brush, { helmet: kind === "helmet" && !pop.helmetOff, dazed });
  }
}

function drawSwing(ctx: Canvas, center: Point, share: number) {
  const brush = createBrush(ctx, 0.9);
  const swing = Math.min(1, share * 3.5);
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - share) * 4);
  ctx.translate(center.x + 88, center.y - 34);
  ctx.scale(0.9, 0.9);
  drawTurnedMallet(brush, at(0, 0), -0.5 - swing * 1.15);
  ctx.restore();
  if (swing >= 1) {
    const size = 34 + share * 20;
    brush.outline(
      svg(
        `M${center.x - size - 16} ${center.y - 44} l-18 -10 M${center.x - size + 4} ${center.y - 72} l-10 -18 M${center.x + 30} ${center.y - 78} l8 -18`,
      ),
      5,
    );
  }
}

function paintBooth(ctx: Canvas, layout: WhackLayout) {
  paintTent(ctx);
  const brush = createBrush(ctx);
  paintBoard(ctx, brush);
  layout.holeKeys.forEach((key, hole) => paintHole(ctx, brush, holeCenter(hole), key));
  paintAwning(brush);
  paintBalloons(brush);
}

function paintTent(ctx: Canvas) {
  ctx.fillStyle = "#4a2350";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#5c2c5e";
  for (let stripe = 0; stripe < 12; stripe++) {
    const left = 480 + (stripe - 6) * 40;
    const foot = 480 + (stripe - 6) * 170;
    ctx.fill(svg(`M${left} -20 h20 L${foot + 85} 540 h-85 z`));
  }
  ctx.fillStyle = vertical(ctx, 460, HEIGHT, ["#3a1b40", "#2a1330"]);
  ctx.fillRect(0, 486, WIDTH, HEIGHT - 486);
}

function paintBoard(ctx: Canvas, brush: Brush) {
  const { x, y, width, height } = BOARD;
  const board = new Path2D();
  board.roundRect(x, y, width, height, 22);
  brush.solid(board, WOOD);
  brush.inside(board, () => {
    for (const plank of [135, 270, 403]) {
      brush.outline(svg(`M${x} ${y + plank - 4} H${x + width}`), 3);
    }
    ctx.fillStyle = "rgba(90, 45, 20, 0.35)";
    for (const [grainX, grainY, length] of [
      [210, 150, 60],
      [590, 270, 70],
      [220, 400, 50],
      [700, 160, 50],
      [380, 285, 60],
      [570, 420, 44],
    ] as const) {
      ctx.fillRect(grainX, grainY, length, 4);
    }
  });
  brush.outline(board, 6);
}

function paintHole(ctx: Canvas, brush: Brush, center: Point, key: HoleKey) {
  brush.solid(oval(center.x, center.y + 2, HOLE.x + 13, HOLE.y + 10), RIM);
  brush.solid(oval(center.x, center.y, HOLE.x, HOLE.y), "#1d0f1c");
  const sign = new Path2D();
  sign.roundRect(center.x - 34, center.y + 26, 68, 25, 8);
  brush.solid(sign, CREAM);
  ctx.save();
  ctx.fillStyle = INK;
  ctx.font = `900 17px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${key.digit}  ${key.letter.toUpperCase()}`, center.x, center.y + 39.5);
  ctx.restore();
}

function paintAwning(brush: Brush) {
  const left = BOARD.x - 26;
  const stripe = (BOARD.width + 52) / 11;
  for (let index = 0; index < 11; index++) {
    const x = left + index * stripe;
    brush.solid(
      svg(
        `M${x} 52 H${x + stripe} V92 Q${x + stripe} 116 ${x + stripe / 2} 116 Q${x} 116 ${x} 92 z`,
      ),
      index % 2 === 0 ? RED : CREAM,
    );
  }
}

function paintBalloons(brush: Brush) {
  for (const [x, y, color] of [
    [838, 250, "#4fa8dc"],
    [902, 220, GOLD],
    [874, 160, "#e2588f"],
  ] as const) {
    brush.outline(svg(`M${x} ${y + 40} Q${x + 14} 380 872 500`), 3);
    brush.solid(oval(x, y, 33, 40), color);
    brush.solid(svg(`M${x - 6} ${y + 46} L${x} ${y + 37} L${x + 6} ${y + 46} z`), color);
    brush.flat(oval(x - 11, y - 15, 6, 10, 0.5), "rgba(255,255,255,0.65)");
  }
}

function drawBulbs(ctx: Canvas, clockMs: number) {
  const brush = createBrush(ctx);
  for (let bulb = 0; bulb < BULBS; bulb++) {
    const x = BOARD.x - 6 + (bulb * (BOARD.width + 12)) / (BULBS - 1);
    const lit = (bulb + Math.floor(clockMs / 260)) % 2 === 0;
    brush.solid(oval(x, 54, 6.5), lit ? "#fff0a0" : "#c98a3a");
  }
  drawWords(ctx, "WHACK!", at(480, 83), { size: 27, color: "#ffe9a3" });
}
