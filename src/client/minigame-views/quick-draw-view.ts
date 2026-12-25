import { Container, Graphics } from "pixi.js";
import type { Effects } from "../../game/effects.ts";
import {
  quickDrawRadius,
  type QuickDrawLayout,
  type QuickDrawState,
} from "../../game/minigames/quick-draw.ts";
import { createHud } from "./hud.ts";
import {
  drawRangeBackdrop,
  drawRangeDarkness,
  drawShotMarks,
  traceTarget,
} from "./shooting-range.ts";

export type QuickDrawView = {
  view: Container;
  render(state: QuickDrawState): void;
};

const BLIND_GLIMPSE_MS = 250;

export function createQuickDrawView(layout: QuickDrawLayout, effects: Effects): QuickDrawView {
  const view = new Container();
  const hud = createHud();
  const target = new Graphics();
  const marks = new Graphics();
  const darkness = drawRangeDarkness();
  const blind = effects.has("blind");
  darkness.visible = blind;
  view.addChild(drawRangeBackdrop(), target, darkness, marks, hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(1 - state.msSinceDraw / layout.reactionWindowMs);
      hud.showLeftText(blind ? "Blind: the target shows for a moment" : "");
      hud.showEfficiency(state.efficiency);
      hud.showCenterText(signalText(state));
      target.clear();
      if (isTargetVisible(state, blind)) {
        traceTarget(target, layout.target, quickDrawRadius(layout, state.msSinceDraw));
      }
      drawShotMarks(marks, state.shot === undefined ? [] : [state.shot], state.crosshair);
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
