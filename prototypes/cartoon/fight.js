import { createActor } from "./actor.js";
import { at } from "./brush.js";
import { createCave } from "./cave.js";
import { DRAGON_CLIPS, createDragon } from "./dragon.js";
import { createEffects } from "./effects.js";
import { GUNSLINGER, GUNSLINGER_CLIPS } from "./gunslinger.js";
import { TROLL, TROLL_CLIPS } from "./troll.js";

const DAMAGE = "#ff5a4a";
const TROLL_SCALE = 0.62;
const GUNSLINGER_SCALE = 0.68;
const DRAGON_SCALE = 1.22;
const GUNSLINGER_PLACE = at(150, 404);
const TROLL_PLACE = at(286, 484);
const DRAGON_PLACE = at(724, 514);
const SMASH_REACH = 246;
const BITE_REACH = -96;
const DRAGON_CHEST = pointOn(DRAGON_PLACE, DRAGON_SCALE, at(-71, -176));
const FIRE_MOUTH = pointOn(DRAGON_PLACE, DRAGON_SCALE, at(-221, -224));
const MUZZLE = pointOn(GUNSLINGER_PLACE, GUNSLINGER_SCALE, at(110, -112));
const SMASH_POINT = pointOn(TROLL_PLACE, TROLL_SCALE, at(SMASH_REACH / TROLL_SCALE + 160, -95));
const BITE_POINT = pointOn(TROLL_PLACE, TROLL_SCALE, at(44, -156));
const HIT_STOP_MS = 85;

function pointOn(place, scale, offset) {
  return at(place.x + offset.x * scale, place.y + offset.y * scale);
}

export function createFight() {
  const cave = createCave();
  const effects = createEffects();
  const dragon = createDragon();
  const gunslingerActor = createActor({
    character: GUNSLINGER,
    place: GUNSLINGER_PLACE,
    scale: GUNSLINGER_SCALE,
  });
  const trollActor = createActor({
    character: TROLL,
    place: TROLL_PLACE,
    scale: TROLL_SCALE,
    phase: 900,
  });
  const dragonActor = createActor({
    character: dragon,
    place: DRAGON_PLACE,
    scale: DRAGON_SCALE,
    phase: 400,
  });
  let clockMs = 0;
  let frozenMs = 0;
  let down = false;
  let enraged = false;
  let queue = [];

  function hit(point, text, size) {
    effects.impact(point, clockMs, size);
    effects.say(at(point.x, point.y - 40), clockMs, text, DAMAGE, 30 + size * 0.14);
    effects.shake(clockMs, size * 0.12);
    frozenMs = HIT_STOP_MS;
  }

  function shoot() {
    gunslingerActor.play(
      GUNSLINGER_CLIPS.shoot([
        {
          at: 735,
          run: (nowMs) => {
            effects.muzzle(MUZZLE, nowMs);
            effects.tracer(MUZZLE, DRAGON_CHEST, nowMs);
          },
        },
        {
          at: 775,
          run: (nowMs) => {
            hit(DRAGON_CHEST, "45", 62);
            dragonActor.play(DRAGON_CLIPS.hurt(0.8), nowMs);
          },
        },
      ]),
      clockMs,
    );
  }

  function smash() {
    trollActor.play(
      TROLL_CLIPS.smash(SMASH_REACH, [
        {
          at: 900,
          run: (nowMs) =>
            effects.dust(at(TROLL_PLACE.x + SMASH_REACH * 0.75, TROLL_PLACE.y), nowMs),
        },
        {
          at: 1285,
          run: (nowMs) => {
            hit(SMASH_POINT, "SMASH! 60", 100);
            effects.dust(at(SMASH_POINT.x - 10, TROLL_PLACE.y), nowMs);
            effects.shake(nowMs, 15, 460);
            dragonActor.play(DRAGON_CLIPS.hurt(1.3), nowMs);
          },
        },
      ]),
      clockMs,
    );
  }

  function bite() {
    dragonActor.play(
      DRAGON_CLIPS.bite(BITE_REACH, [
        {
          at: 945,
          run: (nowMs) => {
            hit(BITE_POINT, "28", 74);
            trollActor.play(TROLL_CLIPS.hurt(), nowMs);
          },
        },
      ]),
      clockMs,
    );
  }

  function breatheFire() {
    const aim = at(GUNSLINGER_PLACE.x, GUNSLINGER_PLACE.y - 50);
    const puffs = Array.from({ length: 34 }, (_, index) => ({
      at: 800 + index * 27,
      run: (nowMs) => effects.fireBreath(at(FIRE_MOUTH.x, FIRE_MOUTH.y + index * 0.4), aim, nowMs),
    }));
    const burns = {
      at: 1240,
      run: (nowMs) => {
        hit(at(TROLL_PLACE.x, TROLL_PLACE.y - 86), "15", 40);
        hit(at(GUNSLINGER_PLACE.x, GUNSLINGER_PLACE.y - 80), "15", 40);
        trollActor.play(TROLL_CLIPS.hurt(), nowMs);
        if (!down) {
          gunslingerActor.play(GUNSLINGER_CLIPS.hurt(), nowMs);
        }
      },
    };
    const cues = [...puffs, burns].sort((one, other) => one.at - other.at);
    dragonActor.play(DRAGON_CLIPS.fire(cues), clockMs);
  }

  function toggleRage() {
    dragonActor.play(
      DRAGON_CLIPS.roar([
        {
          at: 620,
          run: (nowMs) => {
            enraged = !enraged;
            dragon.setEnraged(enraged);
            effects.say(at(400, 110), nowMs, enraged ? "RAAAWR!" : "rawr?", "#f2c14e", 46);
            effects.shake(nowMs, 12, 900);
          },
        },
      ]),
      clockMs,
    );
  }

  function toggleKnockout() {
    down = !down;
    const clip = down ? GUNSLINGER_CLIPS.fall() : GUNSLINGER_CLIPS.rise();
    gunslingerActor.play(clip, clockMs);
    if (down) {
      effects.say(
        at(GUNSLINGER_PLACE.x, GUNSLINGER_PLACE.y - 100),
        clockMs,
        "Knocked out!",
        DAMAGE,
        26,
      );
    }
  }

  const acts = {
    shoot: { run: shoot, ms: 1950, needsGunslinger: true },
    smash: { run: smash, ms: 2750 },
    bite: { run: bite, ms: 2150 },
    fire: { run: breatheFire, ms: 2400 },
    rage: { run: toggleRage, ms: 2050 },
    knockout: { run: toggleKnockout, ms: 900 },
  };
  let freeAtMs = 0;

  function startNextAct() {
    if (queue.length === 0 || clockMs < freeAtMs) {
      return;
    }
    const act = acts[queue.shift()];
    if (act.needsGunslinger && down) {
      queue.unshift("shoot");
      acts.knockout.run();
      freeAtMs = clockMs + acts.knockout.ms;
      return;
    }
    act.run();
    freeAtMs = clockMs + act.ms;
  }

  return {
    perform(names) {
      queue = [...queue, ...names].slice(-6);
    },
    advance(passedMs) {
      if (frozenMs > 0) {
        frozenMs -= passedMs;
        return;
      }
      clockMs += passedMs;
      startNextAct();
      for (const actor of [gunslingerActor, trollActor, dragonActor]) {
        actor.advance(clockMs);
      }
    },
    draw(ctx) {
      const offset = effects.shakeOffset(clockMs);
      ctx.save();
      ctx.translate(offset.x, offset.y);
      cave.drawBehind(ctx, clockMs);
      gunslingerActor.draw(ctx, clockMs);
      dragonActor.draw(ctx, clockMs);
      trollActor.draw(ctx, clockMs);
      effects.draw(ctx, clockMs);
      ctx.restore();
      cave.drawInFront(ctx);
    },
  };
}
