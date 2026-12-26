import { weakSpotRadiusAt } from "../../../src/game/minigames/called-shot.ts";
import { fanTargetRadius } from "../../../src/game/minigames/fan-the-hammer.ts";
import { quickDrawRadius } from "../../../src/game/minigames/quick-draw.ts";
import { createActor } from "../actor.js";
import { at, createBrush, oval, svg } from "../brush.js";
import { sharedCave } from "../cave.js";
import { DRAGON_CLIPS, createDragon } from "../dragon.js";
import { createRange, drawBrokenTarget, drawTarget } from "./range.js";

const QUICK_GLIMPSE_MS = 250;
const FAN_GLIMPSE_MS = 300;
const BLINK = { everyMs: 600, visibleMs: 200 };
const DRAGON_SCALE = 1.12;
const FLANK = at(4, -142);
const FOLLOW = at(0.84, 0.18);
const STEP_LENGTH = 34;
const STEP_LIFT = 26;
const TUMBLE_MS = 2600;

export function createQuickDrawScene(layout, { effects }) {
  const blind = effects.has("blind");
  const range = createRange({ blind });
  let hitAtMs;
  return {
    hud: (state) => ({
      timeLeft: 1 - state.msSinceDraw / layout.reactionWindowMs,
      hint: blind ? "Blind: the target shows for a moment" : "",
      signal: { steady: "Steady...", draw: "DRAW!" }[state.phase] ?? "",
    }),
    draw(ctx, state, clockMs) {
      const radius = quickDrawRadius(layout, state.msSinceDraw);
      const hit = state.phase === "finished" && isInside(state.shot, layout.target, radius);
      range.drawBackdrop(ctx);
      if (state.phase === "steady") {
        drawTumbleweed(ctx, clockMs);
      }
      if (hit) {
        hitAtMs ??= clockMs;
        drawBrokenTarget(ctx, layout.target, radius, clockMs - hitAtMs);
      } else if (state.phase === "finished" || isShown(state, blind)) {
        drawTarget(ctx, layout.target, radius);
      }
      range.drawDarkness(ctx);
      range.drawGun(ctx, state.shot === undefined ? [] : [state.shot], state.crosshair, clockMs);
    },
  };
}

function isShown({ phase, msSinceDraw }, blind) {
  return phase === "draw" && (!blind || msSinceDraw <= QUICK_GLIMPSE_MS);
}

function isInside(shot, center, radius) {
  return shot !== undefined && Math.hypot(shot.x - center.x, shot.y - center.y) <= radius;
}

export function createFanTheHammerScene(layout, { effects }) {
  const blind = effects.has("blind");
  const range = createRange({ blind });
  const hits = new Map();

  function noteHit(index, state, clockMs) {
    if (!hits.has(index)) {
      const target = layout.targets[index];
      hits.set(index, {
        atMs: clockMs,
        radius: fanTargetRadius(layout, target, state.msSinceStart),
      });
    }
    return hits.get(index);
  }

  return {
    hud: (state) => ({
      timeLeft:
        1 -
        state.statuses.filter((status) => /hit|escaped/.test(status)).length /
          state.statuses.length,
      signal: state.phase === "steady" ? "Get ready..." : "",
    }),
    draw(ctx, state, clockMs) {
      range.drawBackdrop(ctx);
      layout.targets.forEach((target, index) => {
        const age = state.msSinceStart - target.appearAfterMs;
        if (state.statuses[index] === "hit") {
          const { atMs, radius } = noteHit(index, state, clockMs);
          drawBrokenTarget(ctx, target.position, radius, clockMs - atMs);
        } else if (state.statuses[index] === "showing" && (!blind || age <= FAN_GLIMPSE_MS)) {
          const radius = fanTargetRadius(layout, target, state.msSinceStart);
          drawTarget(ctx, target.position, radius);
        }
      });
      range.drawDarkness(ctx);
      range.drawGun(ctx, state.shots, state.crosshair, clockMs);
      drawBullets(ctx, state.bulletsLeft, state.statuses.length);
    },
  };
}

function drawBullets(ctx, left, total) {
  const brush = createBrush(ctx);
  for (let bullet = 0; bullet < total; bullet++) {
    const x = 26 + bullet * 19;
    const loaded = bullet < left;
    brush.solid(svg(`M${x - 6} 526 V504 h12 v22 z`), loaded ? "#f2c14e" : "#5a4a6b");
    brush.solid(
      svg(`M${x - 6} 504 Q${x - 6} 488 ${x} 486 Q${x + 6} 488 ${x + 6} 504 z`),
      loaded ? "#c9763f" : "#463a55",
    );
  }
}

export function createCalledShotScene(layout, { effects }) {
  const blind = effects.has("blind");
  const range = createRange({ blind });
  const place = at(0, 0);
  const dragon = createActor({
    character: createDragon(),
    place,
    scale: DRAGON_SCALE,
    footwork: () => steppingFeet(place.x),
  });
  let reacted = false;

  function follow(spot) {
    const flank = at(
      layout.center.x + (spot.x - layout.center.x) * FOLLOW.x,
      layout.center.y + (spot.y - layout.center.y) * FOLLOW.y,
    );
    place.x = flank.x - FLANK.x * DRAGON_SCALE;
    place.y = flank.y - FLANK.y * DRAGON_SCALE;
  }

  function react(state, hit, clockMs) {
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
      dragon.advance(clockMs);
      dragon.draw(ctx, clockMs);
      range.drawDarkness(ctx);
      if (!hit && (!blind || state.msSinceStart % BLINK.everyMs < BLINK.visibleMs)) {
        drawWeakSpot(ctx, state.weakSpot, radius);
      }
      range.drawGun(ctx, state.shot === undefined ? [] : [state.shot], state.crosshair, clockMs);
    },
  };
}

function steppingFeet(x) {
  const stride = Math.sin(x / STEP_LENGTH);
  return {
    footLy: -Math.max(0, stride) * STEP_LIFT,
    footRy: -Math.max(0, -stride) * STEP_LIFT,
    lean: stride * 0.035,
    wing: 0.25 + stride * 0.12,
  };
}

function drawCloseCave(ctx, clockMs) {
  ctx.save();
  ctx.translate(480, 300);
  ctx.scale(1.35, 1.35);
  ctx.translate(-480, -270);
  sharedCave().drawBehind(ctx, clockMs);
  ctx.restore();
}

function drawWeakSpot(ctx, spot, radius) {
  ctx.fillStyle = "rgba(255, 236, 150, 0.35)";
  ctx.fill(oval(spot.x, spot.y, radius * 1.8));
  drawTarget(ctx, spot, radius);
}

function drawTumbleweed(ctx, clockMs) {
  const share = (clockMs % TUMBLE_MS) / TUMBLE_MS;
  const brush = createBrush(ctx);
  const x = -40 + share * 1040;
  const y = 440 - Math.abs(Math.sin(share * Math.PI * 5)) * 46;
  ctx.fillStyle = "rgba(60, 25, 45, 0.35)";
  ctx.fill(oval(x, 470, 26, 6));
  brush.turned(at(x, y), share * 16, () => {
    brush.solid(oval(0, 0, 28), "#c08a4a");
    brush.outline(
      svg("M-24 -8 Q0 -30 22 -10 M-26 6 Q4 26 25 6 M-12 -24 Q12 0 -8 25 M12 -24 Q-14 4 14 23"),
      3,
    );
    brush.outline(oval(0, 0, 13), 3);
  });
}
