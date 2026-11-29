import { Container, Graphics } from "pixi.js";
import type { Effects } from "../../game/effects.ts";
import type { Point } from "../../game/geometry.ts";
import {
  TARGET_RINGS,
  type QuickDrawLayout,
  type QuickDrawState,
} from "../../game/minigames/quick-draw.ts";
import { PALETTE } from "../palette.ts";
import { traceArenaBelow, traceArenaOutline } from "./arena-shapes.ts";
import { createHud } from "./hud.ts";

export type QuickDrawView = {
  view: Container;
  render(state: QuickDrawState): void;
};

const HORIZON_Y = 330;
const BLIND_GLIMPSE_MS = 250;
const BLIND_DARKNESS_ALPHA = 0.8;
const CROSSHAIR_SIZE = 14;

export function createQuickDrawView(layout: QuickDrawLayout, effects: Effects): QuickDrawView {
  const view = new Container();
  const hud = createHud();
  const target = drawTarget(layout);
  const marks = new Graphics();
  const darkness = traceArenaOutline(new Graphics()).fill({
    color: PALETTE.darkness,
    alpha: BLIND_DARKNESS_ALPHA,
  });
  const blind = effects.has("blind");
  darkness.visible = blind;
  view.addChild(drawBackdrop(), target, darkness, marks, hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(1 - state.msSinceDraw / state.reactionWindowMs);
      hud.showLeftText(blind ? "Blind: the target shows for a moment" : "");
      hud.showEfficiency(state.efficiency);
      hud.showCenterText(signalText(state));
      target.visible = isTargetVisible(state, blind);
      drawMarks(marks, state);
    },
  };
}

function signalText(state: QuickDrawState): string {
  if (state.phase === "steady") {
    return "Steady...";
  }
  return state.phase === "draw" ? "DRAW!" : "";
}

function isTargetVisible(state: QuickDrawState, blind: boolean): boolean {
  if (state.phase === "steady") {
    return false;
  }
  if (state.phase === "finished") {
    return true;
  }
  return !blind || state.msSinceDraw <= BLIND_GLIMPSE_MS;
}

function drawBackdrop(): Graphics {
  const backdrop = traceArenaOutline(new Graphics()).fill(PALETTE.sky);
  traceArenaBelow(backdrop, HORIZON_Y).fill(PALETTE.ground);
  return traceArenaOutline(backdrop).stroke({ width: 3, color: PALETTE.panelEdge });
}

function drawTarget(layout: QuickDrawLayout): Graphics {
  const { x, y } = layout.target;
  const target = new Graphics();
  const outermostFirst = [...TARGET_RINGS].reverse();
  outermostFirst.forEach((ring, index) => {
    const color = index % 2 === 0 ? PALETTE.targetRing : PALETTE.targetCenter;
    target.circle(x, y, layout.targetRadius * ring.radiusFraction).fill(color);
  });
  target.visible = false;
  return target;
}

function drawMarks(marks: Graphics, state: QuickDrawState) {
  marks.clear();
  if (state.shot !== undefined) {
    marks.circle(state.shot.x, state.shot.y, 5).fill(PALETTE.bulletHole);
  }
  if (state.crosshair !== undefined) {
    drawCrosshair(marks, state.crosshair);
  }
}

function drawCrosshair(marks: Graphics, at: Point) {
  marks
    .moveTo(at.x - CROSSHAIR_SIZE, at.y)
    .lineTo(at.x + CROSSHAIR_SIZE, at.y)
    .moveTo(at.x, at.y - CROSSHAIR_SIZE)
    .lineTo(at.x, at.y + CROSSHAIR_SIZE)
    .stroke({ width: 2, color: PALETTE.crosshair })
    .circle(at.x, at.y, CROSSHAIR_SIZE * 0.6)
    .stroke({ width: 2, color: PALETTE.crosshair });
}
