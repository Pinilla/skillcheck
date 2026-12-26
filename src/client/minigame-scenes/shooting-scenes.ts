import type { Effects } from "../../game/effects.ts";
import { distanceBetween, type Point } from "../../game/geometry.ts";
import {
  weakSpotRadiusAt,
  type CalledShotLayout,
  type CalledShotState,
} from "../../game/minigames/called-shot.ts";
import {
  fanTargetRadius,
  type FanTheHammerLayout,
  type FanTheHammerState,
} from "../../game/minigames/fan-the-hammer.ts";
import {
  quickDrawRadius,
  type QuickDrawLayout,
  type QuickDrawState,
} from "../../game/minigames/quick-draw.ts";
import { createActor, type PoseChange } from "../art/actor.ts";
import { at, createBrush, oval, svg, type Canvas } from "../art/brush.ts";
import { GOLD } from "../art/colors.ts";
import { sharedCave } from "../art/cave.ts";
import { DRAGON_CLIPS, createDragon } from "../art/dragon.ts";
import type { MinigameScene } from "./minigame-scene.ts";
import { createRange, drawBrokenTarget, drawTarget } from "./range.ts";

const QUICK_GLIMPSE_MS = 250;
const FAN_GLIMPSE_MS = 300;
const QUICK_DRAW_SIGNALS = { steady: "Steady...", draw: "DRAW!", finished: "" };
const BLINK = { everyMs: 600, visibleMs: 200 };
const DRAGON_SCALE = 1.12;
const FLANK = at(4, -142);
const FOLLOW = at(0.84, 0.18);
const STEP_LENGTH = 34;
const STEP_LIFT = 26;

type Hit = { atMs: number; radius: number };

export function createQuickDrawScene(
  layout: QuickDrawLayout,
  effects: Effects,
): MinigameScene<QuickDrawState> {
  const blind = effects.has("blind");
  const range = createRange(blind);
  let hitAtMs: number | undefined;
  return {
    hud: (state) => ({
      timeLeft: 1 - state.msSinceDraw / layout.reactionWindowMs,
      hint: blind ? "Blind: the target shows for a moment" : "",
      signal: QUICK_DRAW_SIGNALS[state.phase],
    }),
    draw(ctx, state, clockMs) {
      const radius = quickDrawRadius(layout, state.msSinceDraw);
      const hit = state.phase === "finished" && isInside(state.shot, layout.target, radius);
      range.drawBackdrop(ctx);
      if (hit) {
        hitAtMs ??= clockMs;
        drawBrokenTarget(ctx, layout.target, radius, clockMs - hitAtMs);
      } else if (state.phase === "finished" || isShown(state, blind)) {
        drawTarget(ctx, layout.target, radius);
      }
      range.drawDarkness(ctx);
      range.drawGun(ctx, shotsIn(state), state.crosshair, clockMs);
    },
  };
}

function isShown({ phase, msSinceDraw }: QuickDrawState, blind: boolean): boolean {
  return phase === "draw" && (!blind || msSinceDraw <= QUICK_GLIMPSE_MS);
}

function isInside(shot: Point | undefined, center: Point, radius: number): boolean {
  return shot !== undefined && distanceBetween(shot, center) <= radius;
}

function shotsIn({ shot }: { shot: Point | undefined }): readonly Point[] {
  return shot === undefined ? [] : [shot];
}

export function createFanTheHammerScene(
  layout: FanTheHammerLayout,
  effects: Effects,
): MinigameScene<FanTheHammerState> {
  const blind = effects.has("blind");
  const range = createRange(blind);
  const hits = new Map<number, Hit>();

  function noteHit(index: number, radius: number, clockMs: number): Hit {
    const hit = hits.get(index) ?? { atMs: clockMs, radius };
    hits.set(index, hit);
    return hit;
  }

  return {
    hud: (state) => ({
      timeLeft:
        1 -
        state.statuses.filter((status) => /hit|escaped/.test(status)).length /
          state.statuses.length,
      hint: blind ? "Blind: targets show for a moment" : "",
      signal: state.phase === "steady" ? "Get ready..." : "",
    }),
    draw(ctx, state, clockMs) {
      range.drawBackdrop(ctx);
      layout.targets.forEach((target, index) => {
        const age = state.msSinceStart - target.appearAfterMs;
        const radius = fanTargetRadius(layout, target, state.msSinceStart);
        if (state.statuses[index] === "hit") {
          const hit = noteHit(index, radius, clockMs);
          drawBrokenTarget(ctx, target.position, hit.radius, clockMs - hit.atMs);
        } else if (state.statuses[index] === "showing" && (!blind || age <= FAN_GLIMPSE_MS)) {
          drawTarget(ctx, target.position, radius);
        }
      });
      range.drawDarkness(ctx);
      range.drawGun(ctx, state.shots, state.crosshair, clockMs);
      drawBullets(ctx, state.bulletsLeft, state.statuses.length);
    },
  };
}

function drawBullets(ctx: Canvas, left: number, total: number) {
  const brush = createBrush(ctx);
  for (let bullet = 0; bullet < total; bullet++) {
    const x = 26 + bullet * 19;
    const loaded = bullet < left;
    brush.solid(svg(`M${x - 6} 526 V504 h12 v22 z`), loaded ? GOLD : "#5a4a6b");
    brush.solid(
      svg(`M${x - 6} 504 Q${x - 6} 488 ${x} 486 Q${x + 6} 488 ${x + 6} 504 z`),
      loaded ? "#c9763f" : "#463a55",
    );
  }
}

export function createCalledShotScene(
  layout: CalledShotLayout,
  effects: Effects,
): MinigameScene<CalledShotState> {
  const blind = effects.has("blind");
  const range = createRange(blind);
  const place = at(0, 0);
  const dragon = createActor({
    character: createDragon(),
    place,
    scale: DRAGON_SCALE,
    posture: () => steppingFeet(place.x),
  });
  let reacted = false;

  function follow(spot: Point) {
    const flank = at(
      layout.center.x + (spot.x - layout.center.x) * FOLLOW.x,
      layout.center.y + (spot.y - layout.center.y) * FOLLOW.y,
    );
    place.x = flank.x - FLANK.x * DRAGON_SCALE;
    place.y = flank.y - FLANK.y * DRAGON_SCALE;
  }

  function react(state: CalledShotState, hit: boolean, clockMs: number) {
    if (state.phase === "finished" && !reacted) {
      reacted = true;
      dragon.play(hit ? DRAGON_CLIPS.hurt(1.5) : DRAGON_CLIPS.roar([]), clockMs);
    }
  }

  return {
    hud: (state) => ({
      timeLeft: 1 - state.msSinceStart / state.windowMs,
      hint: blind ? "Blind: the weak spot blinks" : "One bullet",
    }),
    draw(ctx, state, clockMs) {
      const radius = weakSpotRadiusAt(layout, state.msSinceStart);
      const hit = isInside(state.shot, state.weakSpot, radius);
      follow(state.weakSpot);
      react(state, hit, clockMs);
      drawCloseCave(ctx, clockMs);
      dragon.draw(ctx, clockMs);
      range.drawDarkness(ctx);
      if (!hit && (!blind || state.msSinceStart % BLINK.everyMs < BLINK.visibleMs)) {
        drawWeakSpot(ctx, state.weakSpot, radius);
      }
      range.drawGun(ctx, shotsIn(state), state.crosshair, clockMs);
    },
  };
}

function steppingFeet(x: number): PoseChange {
  const stride = Math.sin(x / STEP_LENGTH);
  return {
    footLy: -Math.max(0, stride) * STEP_LIFT,
    footRy: -Math.max(0, -stride) * STEP_LIFT,
    lean: stride * 0.035,
    wing: 0.25 + stride * 0.12,
  };
}

function drawCloseCave(ctx: Canvas, clockMs: number) {
  ctx.save();
  ctx.translate(480, 300);
  ctx.scale(1.35, 1.35);
  ctx.translate(-480, -270);
  sharedCave().drawBehind(ctx, clockMs);
  ctx.restore();
}

function drawWeakSpot(ctx: Canvas, spot: Point, radius: number) {
  ctx.fillStyle = "rgba(255, 236, 150, 0.35)";
  ctx.fill(oval(spot.x, spot.y, radius * 1.8));
  drawTarget(ctx, spot, radius);
}
