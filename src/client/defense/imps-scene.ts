import {
  DEFENSE_FLOOR,
  type DefenseSetup,
  type MovesByDefender,
} from "../../game/defenses/defense.ts";
import {
  impFate,
  impPosition,
  impsLayout,
  type FlyingImp,
  type ImpFate,
  type ImpsLayout,
} from "../../game/defenses/imps.ts";
import type { Point } from "../../game/geometry.ts";
import { poseWith } from "../art/actor.ts";
import { createBrush, svg, type Canvas } from "../art/brush.ts";
import { sharedCave } from "../art/cave.ts";
import { IMP } from "../art/imp.ts";
import {
  createDefenders,
  createWatchingDragon,
  type Cast,
  type DefenseScene,
} from "./scene-parts.ts";

const IMP_SCALE = 0.74;
const SPLAT_MS = 420;
const SWAT_MS = 240;

export function createImpsScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = impsLayout(setup);
  const dragon = createWatchingDragon(setup, () => ({ jaw: 0.2 }));
  const defenders = createDefenders(setup, cast, { scale: 0.76 });
  for (const { id, x } of layout.swatters) {
    defenders.stand(id, x, DEFENSE_FLOOR + 40);
  }
  return {
    placeOf({ defenderId, tone, beat, atMs }) {
      const imp = layout.imps[beat];
      return tone === "good" && imp !== undefined
        ? impPosition(layout, imp, atMs)
        : defenders.headOf(defenderId);
    },
    hop: defenders.hop,
    react: defenders.react,
    draw(ctx, { nowMs, clockMs, moves, verdicts }) {
      sharedCave().drawBehind(ctx, clockMs);
      dragon.draw(ctx, clockMs);
      defenders.draw(ctx, clockMs);
      layout.imps.forEach((imp, beat) => {
        if (nowMs >= imp.atMs) {
          drawFlyingImp(ctx, layout, imp, impFate(verdicts, beat), nowMs, clockMs + beat * 90);
        }
      });
      drawSwats(ctx, moves, nowMs);
      sharedCave().drawInFront(ctx);
    },
  };
}

function drawFlyingImp(
  ctx: Canvas,
  layout: ImpsLayout,
  imp: FlyingImp,
  fate: ImpFate,
  nowMs: number,
  clockMs: number,
) {
  if (fate !== undefined && !("swattedAtMs" in fate)) {
    return;
  }
  const splat = fate === undefined ? 0 : (nowMs - fate.swattedAtMs) / SPLAT_MS;
  if (splat >= 1) {
    return;
  }
  const flownMs = fate === undefined ? Math.min(nowMs, imp.atMs + imp.flightMs) : fate.swattedAtMs;
  const spot = impPosition(layout, imp, flownMs);
  const facing = imp.from.x < (layout.swatters[imp.target]?.x ?? 0) ? -1 : 1;
  const near = (nowMs - imp.atMs) / imp.flightMs;
  ctx.save();
  ctx.translate(spot.x, spot.y + splat * splat * 190 - Math.sin(splat * Math.PI) * 50);
  ctx.rotate(splat * 9);
  ctx.scale(IMP_SCALE * facing, IMP_SCALE * (1 - splat * 0.4));
  ctx.globalAlpha = 1 - splat ** 3;
  const pose = poseWith({
    lean: -0.15,
    claw: near * 1.2,
    jaw: 0.4 + near * 0.6,
    blink: splat > 0 ? 1 : 0,
  });
  ctx.translate(0, 16);
  IMP.draw(createBrush(ctx, IMP_SCALE), pose, clockMs);
  ctx.restore();
}

function drawSwats(ctx: Canvas, moves: MovesByDefender, nowMs: number) {
  for (const move of Object.values(moves).flat()) {
    const share = (nowMs - move.atMs) / SWAT_MS;
    if (move.kind === "press" && share >= 0 && share < 1) {
      drawSwatter(ctx, move.at, share);
    }
  }
}

function drawSwatter(ctx: Canvas, spot: Point, share: number) {
  const brush = createBrush(ctx);
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - share) * 2.5);
  ctx.translate(spot.x, spot.y);
  ctx.rotate(-0.5 + Math.min(1, share * 4) * 0.5);
  brush.solid(svg("M-5 30 H5 L9 150 H-9 z"), "#a87445");
  const net = new Path2D();
  net.roundRect(-34, -38, 68, 72, 12);
  brush.solid(net, "#4fa8dc");
  brush.outline(svg("M-17 -34 V30 M0 -36 V32 M17 -34 V30 M-30 -18 H30 M-30 0 H30 M-30 16 H30"), 3);
  ctx.restore();
}
