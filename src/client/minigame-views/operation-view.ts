import { Container, Graphics } from "pixi.js";
import type { Effects } from "../../game/effects.ts";
import type { Point } from "../../game/geometry.ts";
import type { OperationLayout, OperationState } from "../../game/minigames/operation.ts";
import { WALL_THICKNESS } from "../../game/minigames/operation-path.ts";
import { PALETTE } from "../palette.ts";
import { drawArenaPanel, traceArenaOutline } from "./arena-shapes.ts";
import { createHud } from "./hud.ts";

export type OperationView = {
  view: Container;
  render(state: OperationState): void;
};

const NEEDLE_RADIUS = 5;
const BLIND_LIGHT_RADIUS = 70;
const MARKER_RADIUS = 14;

export function createOperationView(layout: OperationLayout, effects: Effects): OperationView {
  const view = new Container();
  const hud = createHud();
  const needle = new Graphics();
  const marker = new Graphics();
  const touchFlash = traceArenaOutline(new Graphics()).fill(PALETTE.touchFlash);
  const darkness = new Graphics();
  const goal = new Graphics();
  const blind = effects.has("blind");
  const startPad = drawPad(layout, firstPoint(layout.path), PALETTE.startPad);
  touchFlash.alpha = 0;
  view.addChild(drawArenaPanel(), drawCorridor(layout), startPad);
  if (blind) {
    goal.alpha = 0.6;
    view.addChild(touchFlash, darkness, goal);
  } else {
    view.addChild(goal, touchFlash);
  }
  view.addChild(marker, needle, hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(1 - state.elapsedMs / state.timeLimitMs);
      hud.showLeftText(touchesText(state));
      hud.showEfficiency(state.efficiency);
      hud.showCenterText(instructionText(state));
      touchFlash.alpha = state.touching ? 0.25 : 0;
      drawGoal(goal, state);
      drawResumeMarker(marker, state);
      drawNeedle(needle, state);
      if (blind) {
        drawDarkness(darkness, state.needle ?? firstPoint(layout.path));
      }
    },
  };
}

function instructionText(state: OperationState): string {
  if (state.phase === "waiting") {
    return "Click the green pad";
  }
  if (state.phase !== "operating") {
    return "";
  }
  if (!state.onTrack) {
    return "Back to the marker";
  }
  if (state.carrying) {
    return "Bring it back to the green pad";
  }
  return state.layout.route === "there-and-back" ? "Grab the purple blob" : "";
}

function drawGoal(goal: Graphics, state: OperationState) {
  const { layout } = state;
  goal.clear();
  if (state.carrying) {
    goal
      .circle(state.goal.x, state.goal.y, layout.padRadius + 6)
      .stroke({ width: 5, color: PALETTE.endPad });
    return;
  }
  if (layout.route === "there-and-back") {
    goal
      .circle(state.goal.x, state.goal.y, layout.carryRadius * 1.4)
      .fill(PALETTE.carriedBlob)
      .stroke({ width: 3, color: PALETTE.background });
    return;
  }
  goal.circle(state.goal.x, state.goal.y, layout.padRadius).fill(PALETTE.endPad);
}

function drawResumeMarker(marker: Graphics, state: OperationState) {
  marker.clear();
  if (state.phase !== "operating" || state.onTrack) {
    return;
  }
  const pulse = MARKER_RADIUS + Math.sin(state.elapsedMs / 90) * 3;
  marker
    .circle(state.resumePoint.x, state.resumePoint.y, pulse)
    .stroke({ width: 4, color: PALETTE.marker })
    .circle(state.resumePoint.x, state.resumePoint.y, 3)
    .fill(PALETTE.marker);
}

function drawCorridor(layout: OperationLayout): Graphics {
  const corridor = new Graphics();
  traceLine(corridor, layout.path).stroke({
    width: layout.corridorWidth + WALL_THICKNESS * 2,
    color: PALETTE.wall,
    cap: "round",
    join: "round",
  });
  traceLine(corridor, layout.path).stroke({
    width: layout.corridorWidth,
    color: PALETTE.corridor,
    cap: "round",
    join: "round",
  });
  return corridor;
}

function traceLine(graphics: Graphics, points: readonly Point[]): Graphics {
  const [first, ...rest] = points;
  if (first === undefined) {
    return graphics;
  }
  graphics.moveTo(first.x, first.y);
  for (const point of rest) {
    graphics.lineTo(point.x, point.y);
  }
  return graphics;
}

function drawPad(layout: OperationLayout, center: Point, color: number): Graphics {
  return new Graphics().circle(center.x, center.y, layout.padRadius).fill(color);
}

function drawNeedle(needle: Graphics, state: OperationState) {
  needle.clear();
  if (state.needle === undefined) {
    return;
  }
  const { x, y } = state.needle;
  if (state.carrying) {
    needle
      .circle(x, y, state.layout.carryRadius)
      .fill({ color: PALETTE.carriedBlob, alpha: 0.85 })
      .stroke({ width: 2, color: PALETTE.background });
  }
  const color = state.touching ? PALETTE.touchFlash : PALETTE.needle;
  needle.circle(x, y, NEEDLE_RADIUS).fill(color).stroke({ width: 2, color: PALETTE.background });
}

function drawDarkness(darkness: Graphics, light: Point) {
  traceArenaOutline(darkness.clear())
    .fill({ color: PALETTE.darkness, alpha: 0.97 })
    .circle(light.x, light.y, BLIND_LIGHT_RADIUS)
    .cut();
}

function touchesText(state: OperationState): string {
  if (state.allowedTouches === 0) {
    return "No wall touches allowed";
  }
  return `Wall touches ${state.touches}/${state.allowedTouches}`;
}

function firstPoint(points: readonly Point[]): Point {
  return points[0] ?? { x: 0, y: 0 };
}
