import { Container, Graphics } from "pixi.js";
import type { Effects } from "../../game/effects.ts";
import {
  weakSpotRadiusAt,
  type CalledShotLayout,
  type CalledShotState,
} from "../../game/minigames/called-shot.ts";
import { PALETTE } from "../palette.ts";
import { createHud } from "./hud.ts";
import {
  drawRangeBackdrop,
  drawRangeDarkness,
  drawShotMarks,
  traceTarget,
} from "./shooting-range.ts";

export type CalledShotView = {
  view: Container;
  render(state: CalledShotState): void;
};

const BLINK_PERIOD_MS = 600;
const BLINK_VISIBLE_MS = 200;
const BODY_RADIUS = 150;

export function createCalledShotView(layout: CalledShotLayout, effects: Effects): CalledShotView {
  const view = new Container();
  const hud = createHud();
  const weakSpot = new Graphics();
  const marks = new Graphics();
  const darkness = drawRangeDarkness();
  const blind = effects.has("blind");
  darkness.visible = blind;
  view.addChild(drawRangeBackdrop(), drawDragonHide(layout), darkness, weakSpot, marks, hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(1 - state.msSinceStart / state.windowMs);
      hud.showLeftText(blind ? "Blind: the weak spot blinks" : "One bullet");
      hud.showEfficiency(state.efficiency);
      hud.showCenterText("");
      weakSpot.clear();
      if (!blind || state.phase === "finished" || isBlinkOn(state.msSinceStart)) {
        traceTarget(weakSpot, state.weakSpot, weakSpotRadiusAt(layout, state.msSinceStart));
      }
      drawShotMarks(marks, state.shot === undefined ? [] : [state.shot], state.crosshair);
    },
  };
}

function drawDragonHide(layout: CalledShotLayout): Graphics {
  return new Graphics()
    .ellipse(
      layout.center.x,
      layout.center.y,
      layout.swingX + BODY_RADIUS / 2,
      layout.swingY + BODY_RADIUS / 2,
    )
    .fill(PALETTE.dragonHide)
    .stroke({ width: 4, color: PALETTE.dragonHideEdge });
}

function isBlinkOn(msSinceStart: number): boolean {
  return msSinceStart % BLINK_PERIOD_MS < BLINK_VISIBLE_MS;
}
