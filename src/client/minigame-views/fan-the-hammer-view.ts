import { Container, Graphics } from "pixi.js";
import type { Effects } from "../../game/effects.ts";
import {
  fanTargetRadius,
  type FanTheHammerLayout,
  type FanTheHammerState,
  type FanTarget,
} from "../../game/minigames/fan-the-hammer.ts";
import { createHud } from "./hud.ts";
import {
  drawRangeBackdrop,
  drawRangeDarkness,
  drawShotMarks,
  traceTarget,
} from "./shooting-range.ts";

export type FanTheHammerView = {
  view: Container;
  render(state: FanTheHammerState): void;
};

const BLIND_GLIMPSE_MS = 300;

export function createFanTheHammerView(
  layout: FanTheHammerLayout,
  effects: Effects,
): FanTheHammerView {
  const view = new Container();
  const hud = createHud();
  const targets = new Graphics();
  const marks = new Graphics();
  const darkness = drawRangeDarkness();
  const blind = effects.has("blind");
  darkness.visible = blind;
  view.addChild(drawRangeBackdrop(), targets, darkness, marks, hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(1 - shareOfTargetsDone(state));
      hud.showLeftText(`Bullets ${state.bulletsLeft}`);
      hud.showEfficiency(state.efficiency);
      hud.showCenterText(state.phase === "steady" ? "Get ready..." : "");
      drawVisibleTargets(targets, layout, state, blind);
      drawShotMarks(marks, state.shots, state.crosshair);
    },
  };
}

function shareOfTargetsDone(state: FanTheHammerState): number {
  const done = state.statuses.filter((status) => status === "hit" || status === "escaped");
  return done.length / state.statuses.length;
}

function drawVisibleTargets(
  targets: Graphics,
  layout: FanTheHammerLayout,
  state: FanTheHammerState,
  blind: boolean,
) {
  targets.clear();
  layout.targets.forEach((target, index) => {
    if (state.statuses[index] === "showing" && isVisible(target, state, blind)) {
      traceTarget(targets, target.position, fanTargetRadius(layout, target, state.msSinceStart));
    }
  });
}

function isVisible(target: FanTarget, state: FanTheHammerState, blind: boolean): boolean {
  return !blind || state.msSinceStart - target.appearAfterMs <= BLIND_GLIMPSE_MS;
}
