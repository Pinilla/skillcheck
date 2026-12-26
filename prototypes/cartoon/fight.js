import { createActor } from "./actor.js";
import { BARD, BARD_CLIPS } from "./bard.js";
import { at } from "./brush.js";
import { CARNIE, CARNIE_CLIPS } from "./carnie.js";
import { sharedCave } from "./cave.js";
import { DRAGON_CLIPS, createDragon } from "./dragon.js";
import { createEffects } from "./effects.js";
import { GUNSLINGER, GUNSLINGER_CLIPS } from "./gunslinger.js";
import { IMP, IMP_CLIPS } from "./imp.js";
import { PERSON_CLIPS } from "./person.js";
import { SURGEON, SURGEON_CLIPS } from "./surgeon.js";
import { TROLL, TROLL_CLIPS } from "./troll.js";

const DAMAGE = "#ff5a4a";
const HEALING = "#6fe07a";
const HELP = "#f2c14e";
const HIT_STOP_MS = 85;
const LONGEST_QUEUE = 10;
const SMASH_REACH = 224;
const STRIKE_REACH = 372;
const BITE_REACH = -74;
const IMP_SCALE = 0.76;

export function createFight() {
  const cave = sharedCave();
  const effects = createEffects();
  const dragonArt = createDragon();
  const dragon = createActor({
    character: dragonArt,
    place: at(724, 514),
    scale: 1.22,
    phase: 400,
  });
  const surgeon = createActor({ character: SURGEON, place: at(58, 382), scale: 0.66, phase: 300 });
  const bard = createActor({ character: BARD, place: at(172, 382), scale: 0.66, phase: 1300 });
  const gunslinger = createActor({ character: GUNSLINGER, place: at(286, 384), scale: 0.68 });
  const carnie = createActor({ character: CARNIE, place: at(112, 500), scale: 0.68, phase: 2100 });
  const troll = createActor({ character: TROLL, place: at(306, 492), scale: 0.62, phase: 900 });
  const imps = [surgeon, bard].map((prey, index) => ({
    prey,
    actor: createActor({
      character: IMP,
      place: at(prey.place.x + 24, prey.place.y + 4),
      scale: IMP_SCALE,
      phase: index * 430,
    }),
  }));
  const backRow = [surgeon, bard, gunslinger];
  const frontRow = [troll, carnie];
  const party = [...backRow, ...frontRow];
  let clockMs = 0;
  let frozenMs = 0;
  let freeAtMs = 0;
  let isGunslingerDown = false;
  let isEnraged = false;
  let queue = [];

  function hit(point, text, size) {
    effects.impact(point, clockMs, size);
    effects.say(at(point.x, point.y - 40), clockMs, text, DAMAGE, 30 + size * 0.14);
    effects.shake(clockMs, size * 0.12);
    frozenMs = HIT_STOP_MS;
  }

  function standing() {
    return party.filter((fighter) => fighter !== gunslinger || !isGunslingerDown);
  }

  function hurt(fighter) {
    fighter.play(fighter === troll ? TROLL_CLIPS.hurt() : PERSON_CLIPS.hurt(), clockMs);
  }

  function shoot() {
    const muzzle = gunslinger.pointAt(110, -112);
    const chest = dragon.pointAt(-71, -176);
    const fireGun = (nowMs) => {
      effects.muzzle(muzzle, nowMs);
      effects.tracer(muzzle, chest, nowMs);
    };
    const landShot = (nowMs) => {
      hit(chest, "45", 62);
      dragon.play(DRAGON_CLIPS.hurt(0.8), nowMs);
    };
    gunslinger.play(
      GUNSLINGER_CLIPS.shoot([
        { at: 735, run: fireGun },
        { at: 775, run: landShot },
      ]),
      clockMs,
    );
  }

  function smash() {
    const clubEnd = troll.pointAt(160, -95);
    const target = at(clubEnd.x + SMASH_REACH, clubEnd.y);
    const leap = (nowMs) =>
      effects.dust(at(troll.place.x + SMASH_REACH * 0.75, troll.place.y), nowMs);
    const land = (nowMs) => {
      hit(target, "SMASH! 60", 100);
      effects.dust(at(target.x - 10, troll.place.y), nowMs);
      effects.shake(nowMs, 15, 460);
      dragon.play(DRAGON_CLIPS.hurt(1.3), nowMs);
    };
    troll.play(
      TROLL_CLIPS.smash(SMASH_REACH, [
        { at: 900, run: leap },
        { at: 1285, run: land },
      ]),
      clockMs,
    );
  }

  function strike() {
    const malletEnd = carnie.pointAt(150, -30);
    const target = at(malletEnd.x + STRIKE_REACH, malletEnd.y);
    const top = at(target.x - 30, 70);
    const land = (nowMs) => {
      hit(target, "60", 90);
      effects.dust(at(target.x, carnie.place.y), nowMs);
      effects.send("puck", target, top, nowMs, { ms: 420, arc: 0 });
      dragon.play(DRAGON_CLIPS.hurt(1.1), nowMs);
    };
    const ringBell = (nowMs) => {
      effects.impact(top, nowMs, 46);
      effects.say(at(top.x, top.y + 30), nowMs, "DING!", HELP, 44);
    };
    carnie.play(
      CARNIE_CLIPS.strike(STRIKE_REACH, [
        { at: 1390, run: land },
        { at: 1790, run: ringBell },
      ]),
      clockMs,
    );
  }

  function stitch() {
    const needle = surgeon.pointAt(140, -150);
    const wound = troll.pointAt(0, -110);
    const squirt = (nowMs) => {
      for (let cross = 0; cross < 5; cross++) {
        effects.send("cross", needle, wound, nowMs + cross * 80, { arc: 90 });
      }
    };
    const heal = (nowMs) => {
      effects.say(troll.pointAt(0, -210), nowMs, "+15", HEALING, 38);
      for (const [index, x] of [-60, 0, 60].entries()) {
        effects.send("cross", troll.pointAt(x, -60), troll.pointAt(x, -200), nowMs + index * 90, {
          arc: 0,
        });
      }
      troll.play(PERSON_CLIPS.cheer(), nowMs);
    };
    surgeon.play(
      SURGEON_CLIPS.stitch([
        { at: 880, run: squirt },
        { at: 1500, run: heal },
      ]),
      clockMs,
    );
  }

  function playAnthem() {
    const strings = bard.pointAt(10, -110);
    const strums = Array.from({ length: BARD_CLIPS.strumBeats - 1 }, (_, beat) => ({
      at: (beat + 1) * BARD_CLIPS.strumBeatMs,
      run: (nowMs) => {
        const listeners = standing().filter((fighter) => fighter !== bard);
        const listener = listeners[beat % listeners.length];
        effects.send("note", strings, listener.pointAt(10, -190), nowMs, { ms: 800, arc: 50 });
      },
    }));
    const inspire = {
      at: 1950,
      run: (nowMs) => {
        for (const fighter of standing().filter((listener) => listener !== bard)) {
          fighter.play(PERSON_CLIPS.cheer(), nowMs);
        }
        effects.say(at(200, 225), nowMs, "Inspired!", HELP, 40);
      },
    };
    bard.play(BARD_CLIPS.anthem([...strums, inspire]), clockMs);
  }

  function bite() {
    const chomp = () => {
      hit(troll.pointAt(44, -156), "28", 74);
      hurt(troll);
    };
    dragon.play(DRAGON_CLIPS.bite(BITE_REACH, [{ at: 945, run: chomp }]), clockMs);
  }

  function breatheFire() {
    const mouth = dragon.pointAt(-221, -224);
    const puffs = Array.from({ length: 34 }, (_, index) => ({
      at: 800 + index * 27,
      run: (nowMs) =>
        effects.fireBreath(at(mouth.x, mouth.y + index * 0.4), bard.pointAt(0, -60), nowMs),
    }));
    const burn = () => {
      for (const fighter of standing()) {
        hit(fighter.pointAt(0, -130), "15", 40);
        hurt(fighter);
      }
    };
    const cues = [...puffs, { at: 1240, run: burn }].sort((one, other) => one.at - other.at);
    dragon.play(DRAGON_CLIPS.fire(cues), clockMs);
  }

  function sendImps() {
    dragon.play(DRAGON_CLIPS.roar([]), clockMs);
    for (const [index, { prey, actor }] of imps.entries()) {
      const scratch = () => {
        hit(prey.pointAt(16, -120), "5", 44);
        hurt(prey);
      };
      actor.play(IMP_CLIPS.raid([{ at: 1400, run: scratch }]), clockMs + index * 260);
    }
  }

  function toggleRage() {
    const turn = (nowMs) => {
      isEnraged = !isEnraged;
      dragonArt.setEnraged(isEnraged);
      effects.say(at(400, 110), nowMs, isEnraged ? "RAAAWR!" : "rawr?", HELP, 46);
      effects.shake(nowMs, 12, 900);
    };
    dragon.play(DRAGON_CLIPS.roar([{ at: 620, run: turn }]), clockMs);
  }

  function toggleKnockout() {
    isGunslingerDown = !isGunslingerDown;
    gunslinger.play(isGunslingerDown ? PERSON_CLIPS.fall() : PERSON_CLIPS.rise(), clockMs);
    if (isGunslingerDown) {
      effects.say(gunslinger.pointAt(0, -200), clockMs, "Knocked out!", DAMAGE, 26);
    }
  }

  const acts = {
    shoot: { run: shoot, ms: 1950, needsGunslinger: true },
    smash: { run: smash, ms: 2750 },
    strike: { run: strike, ms: 2950 },
    stitch: { run: stitch, ms: 2300 },
    anthem: { run: playAnthem, ms: 2750 },
    bite: { run: bite, ms: 2150 },
    fire: { run: breatheFire, ms: 2400 },
    imps: { run: sendImps, ms: 3300 },
    rage: { run: toggleRage, ms: 2050 },
    knockout: { run: toggleKnockout, ms: 900 },
  };

  function startNextAct() {
    if (queue.length === 0 || clockMs < freeAtMs) {
      return;
    }
    if (acts[queue[0]].needsGunslinger && isGunslingerDown) {
      queue.unshift("knockout");
    }
    const act = acts[queue.shift()];
    act.run();
    freeAtMs = clockMs + act.ms;
  }

  return {
    perform(names) {
      queue = [...queue, ...names].slice(-LONGEST_QUEUE);
    },
    advance(passedMs) {
      if (frozenMs > 0) {
        frozenMs -= passedMs;
        return;
      }
      clockMs += passedMs;
      startNextAct();
      for (const actor of [...party, dragon, ...imps.map((imp) => imp.actor)]) {
        actor.advance(clockMs);
      }
    },
    draw(ctx) {
      const offset = effects.shakeOffset(clockMs);
      const flyingImps = imps.map((imp) => imp.actor).filter((imp) => imp.isBusy());
      ctx.save();
      ctx.translate(offset.x, offset.y);
      cave.drawBehind(ctx, clockMs);
      for (const actor of [...backRow, dragon, ...frontRow, ...flyingImps]) {
        actor.draw(ctx, clockMs);
      }
      effects.draw(ctx, clockMs);
      ctx.restore();
      cave.drawInFront(ctx);
    },
  };
}
