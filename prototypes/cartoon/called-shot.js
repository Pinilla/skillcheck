import { abilityById } from "../../src/game/abilities.ts";
import { NO_EFFECTS } from "../../src/game/effects.ts";
import {
  createCalledShot,
  weakSpotAt,
  weakSpotRadiusAt,
} from "../../src/game/minigames/called-shot.ts";
import { TARGET_RINGS } from "../../src/game/minigames/targets.ts";
import { createActor } from "./actor.js";
import { INK, at, createBrush, oval, svg } from "./brush.js";
import { createCave } from "./cave.js";
import { DRAGON_CLIPS, createDragon } from "./dragon.js";
import { createEffects } from "./effects.js";

const { settings } = abilityById("called-shot").minigame;
const DRAGON_SCALE = 1.12;
const FLANK = at(4, -142);
const FOLLOW = at(0.84, 0.18);
const STEP_LENGTH = 34;
const STEP_LIFT = 26;
const REVOLVER_SCALE = 1.45;
const READY_MS = 1500;
const AFTER_MS = 1900;
const STEEL = "#aab4c8";
const COAT = "#e07a2c";
const SKIN = "#f2b88c";
const GRIP = "#4a2a1c";

export function createCalledShotScene() {
  const cave = createCave();
  let clockMs = 0;
  let round;
  let aim = at(480, 300);

  function newRound() {
    const dragon = createDragon();
    const effects = createEffects();
    const place = at(0, 0);
    const game = createCalledShot(
      settings,
      Math.floor(Math.random() * 1e9),
      NO_EFFECTS,
      clockMs + READY_MS,
    );
    const actor = createActor({
      character: dragon,
      place,
      scale: DRAGON_SCALE,
      footwork: () => steppingFeet(place.x),
    });
    round = { game, effects, actor, place, startMs: clockMs + READY_MS, firedAtMs: undefined };
    moveDragon();
  }

  function msIntoRound() {
    return Math.max(0, (round.firedAtMs ?? clockMs) - round.startMs);
  }

  function moveDragon() {
    const { layout } = round.game.state();
    const spot = weakSpotAt(layout, msIntoRound());
    const flank = at(
      layout.center.x + (spot.x - layout.center.x) * FOLLOW.x,
      layout.center.y + (spot.y - layout.center.y) * FOLLOW.y,
    );
    round.place.x = flank.x - FLANK.x * DRAGON_SCALE;
    round.place.y = flank.y - FLANK.y * DRAGON_SCALE;
  }

  function fire() {
    if (clockMs < round.startMs || round.firedAtMs !== undefined) {
      return;
    }
    round.game.input({ kind: "press", atMs: clockMs, position: aim });
    round.firedAtMs = clockMs;
    showResult(round.game.result());
  }

  function showResult(result) {
    const { actor, effects } = round;
    effects.muzzle(muzzlePoint(aim), clockMs);
    effects.shake(clockMs, 9);
    if (result.failed) {
      effects.say(aim, clockMs, "Missed!", "#ff6b62", 38);
      actor.play(DRAGON_CLIPS.roar([]), clockMs);
      return;
    }
    effects.tracer(muzzlePoint(aim), aim, clockMs);
    effects.impact(aim, clockMs, 105);
    effects.say(at(aim.x, aim.y - 60), clockMs, "STAGGERED!", "#f2c14e", 50);
    effects.say(at(aim.x, aim.y + 10), clockMs + 1, result.summary, "#fff4c9", 24);
    actor.play(DRAGON_CLIPS.hurt(1.5), clockMs);
  }

  newRound();

  return {
    restart: newRound,
    aimAt(point) {
      aim = point;
    },
    fire,
    advance(passedMs) {
      clockMs += passedMs;
      round.actor.advance(clockMs);
      if (round.firedAtMs === undefined) {
        round.game.advanceTo(clockMs);
        if (round.game.result() !== undefined) {
          round.firedAtMs = clockMs;
          round.effects.say(at(480, 240), clockMs, "Too slow!", "#ff6b62", 44);
          round.actor.play(DRAGON_CLIPS.roar([]), clockMs);
        }
      }
      moveDragon();
      if (round.firedAtMs !== undefined && clockMs - round.firedAtMs > AFTER_MS) {
        newRound();
      }
    },
    draw(ctx) {
      const offset = round.effects.shakeOffset(clockMs);
      ctx.save();
      ctx.translate(offset.x, offset.y);
      drawZoomedCave(ctx, cave, clockMs);
      round.actor.draw(ctx, clockMs);
      if (round.firedAtMs === undefined && clockMs >= round.startMs) {
        const { layout } = round.game.state();
        drawWeakSpot(
          ctx,
          weakSpotAt(layout, msIntoRound()),
          weakSpotRadiusAt(layout, msIntoRound()),
        );
      }
      round.effects.draw(ctx, clockMs);
      ctx.restore();
      drawRevolver(ctx, aim, clockMs - (round.firedAtMs ?? -Infinity));
      drawCrosshair(ctx, aim);
      drawTimer(ctx, 1 - msIntoRound() / settings.windowMs);
      drawReady(ctx, round.startMs - clockMs);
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

function drawZoomedCave(ctx, cave, clockMs) {
  ctx.save();
  ctx.translate(480, 300);
  ctx.scale(1.35, 1.35);
  ctx.translate(-480, -270);
  cave.drawBehind(ctx, clockMs);
  ctx.restore();
}

function drawWeakSpot(ctx, spot, radius) {
  const brush = createBrush(ctx);
  ctx.save();
  ctx.translate(spot.x, spot.y);
  const crack = radius * 1.5;
  ctx.fillStyle = "rgba(255, 236, 150, 0.35)";
  ctx.beginPath();
  ctx.arc(0, 0, crack * 1.35, 0, Math.PI * 2);
  ctx.fill();
  [...TARGET_RINGS].reverse().forEach((ring, index) => {
    brush.flat(oval(0, 0, radius * ring.radiusFraction), index % 2 === 0 ? "#e5423a" : "#fff4dc");
  });
  brush.outline(oval(0, 0, radius), 3);
  ctx.restore();
}

function muzzlePoint(aim) {
  return at(520 + (aim.x - 480) * 0.42, 400 + (aim.y - 270) * 0.16);
}

function drawRevolver(ctx, aim, msSinceShot) {
  const kick = Math.max(0, 1 - msSinceShot / 260);
  const muzzle = muzzlePoint(aim);
  const brush = createBrush(ctx);
  ctx.save();
  ctx.translate(muzzle.x, muzzle.y + 12 - kick * 34);
  ctx.rotate((aim.x - 480) / 2600 + kick * 0.16);
  ctx.scale(REVOLVER_SCALE, REVOLVER_SCALE);
  brush.solid(svg("M22 118 Q70 108 96 140 L150 230 L20 230 z"), COAT);
  brush.solid(svg("M-20 86 h48 q12 40 20 80 h-60 q-12 -36 -8 -80 z"), GRIP);
  brush.solid(svg("M-15 8 h30 l6 66 h-42 z"), STEEL);
  brush.solid(svg("M-28 58 q28 -14 56 0 v38 q-28 12 -56 0 z"), STEEL);
  brush.outline(svg("M-10 54 v44 M10 54 v44"), 3);
  brush.solid(svg("M-4 -6 h8 v16 h-8 z"), GRIP);
  brush.solid(oval(0, 14, 11, 8), INK);
  brush.solid(svg("M-30 106 q4 -16 22 -12 q34 -8 52 14 q16 26 2 46 h-62 q-24 -20 -14 -48 z"), SKIN);
  brush.outline(svg("M-24 124 q22 -8 40 2 M-22 140 q20 -6 36 2"), 3);
  ctx.restore();
}

function drawCrosshair(ctx, { x, y }) {
  for (const [color, width] of [
    [INK, 6],
    ["#ffffff", 2.5],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      ctx.moveTo(x + dx * 9, y + dy * 9);
      ctx.lineTo(x + dx * 21, y + dy * 21);
    }
    ctx.stroke();
  }
}

function drawTimer(ctx, share) {
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(200, 8, 560, 16, 8);
  ctx.fill();
  ctx.fillStyle = share < 0.3 ? "#ff5a4a" : "#f2c14e";
  ctx.beginPath();
  ctx.roundRect(203, 11, 554 * Math.max(0.02, Math.min(1, share)), 10, 5);
  ctx.fill();
}

function drawReady(ctx, msLeft) {
  if (msLeft <= 0) {
    return;
  }
  ctx.font = '900 46px "Trebuchet MS", "Arial Black", sans-serif';
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = 12;
  ctx.strokeStyle = INK;
  ctx.strokeText("One bullet...", 480, 100);
  ctx.fillStyle = "#fff4c9";
  ctx.fillText("One bullet...", 480, 100);
}
