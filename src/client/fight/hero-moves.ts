import type { ClassId } from "../../game/abilities.ts";
import type { Point } from "../../game/geometry.ts";
import type { Actor } from "../art/actor.ts";
import { BARD_CLIPS } from "../art/bard.ts";
import { at } from "../art/brush.ts";
import { GOLD } from "../art/colors.ts";
import { CARNIE_CLIPS } from "../art/carnie.ts";
import { DRAGON_CHEST, DRAGON_CLIPS } from "../art/dragon.ts";
import type { CharmKind, VisualEffects } from "../art/effects.ts";
import { GUNSLINGER_CLIPS } from "../art/gunslinger.ts";
import type { Hero } from "../art/heroes.ts";
import { SURGEON_CLIPS } from "../art/surgeon.ts";
import { TROLL_CLIPS } from "../art/troll.ts";

export type HeroMoves = {
  attack(hero: Hero, crowding: number, nowMs: number): number;
  help(hero: Hero, targets: readonly Point[], nowMs: number): number;
};

type Attack = (hero: Hero, crowding: number, nowMs: number) => number;
type Help = (hero: Hero, targets: readonly Point[], nowMs: number) => number;

const CROWDING_GAP = 34;
const TROLL_STANDS_AT = 530;
const CARNIE_STANDS_AT = 484;
const LANDS_MS = { shot: 775, smash: 1285, strike: 1390, poison: 1290, chord: 1200 };
const STITCHED_MS = 1400;
const SERENADED_MS = 1250;
const CHEERED_MS = 300;
const BELL_MS = 400;

export function createHeroMoves(
  dragon: Actor,
  effects: VisualEffects,
  onImpact: () => void,
): HeroMoves {
  const chest = () => dragon.pointAt(DRAGON_CHEST.x, DRAGON_CHEST.y);

  function hitDragon(place: Point, size: number, strength: number, nowMs: number) {
    effects.impact(place, nowMs, size);
    effects.shake(nowMs, size * 0.12);
    dragon.play(DRAGON_CLIPS.hurt(strength), nowMs);
    onImpact();
  }

  const shoot: Attack = (hero, _, startMs) => {
    const muzzle = hero.pointAt(110, -112);
    const fire = (nowMs: number) => {
      effects.muzzle(muzzle, nowMs);
      effects.tracer(muzzle, chest(), nowMs);
    };
    const land = (nowMs: number) => hitDragon(chest(), 62, 0.8, nowMs);
    const cues = [
      { at: LANDS_MS.shot - 40, run: fire },
      { at: LANDS_MS.shot, run: land },
    ];
    hero.play(GUNSLINGER_CLIPS.shoot(cues), startMs);
    return LANDS_MS.shot;
  };

  const smash: Attack = (hero, crowding, startMs) => {
    const reach = TROLL_STANDS_AT - crowding * CROWDING_GAP - hero.place.x;
    const clubEnd = hero.pointAt(160, -95);
    const leap = (nowMs: number) =>
      effects.dust(at(hero.place.x + reach * 0.75, hero.place.y), nowMs);
    const land = (nowMs: number) => {
      hitDragon(at(clubEnd.x + reach, clubEnd.y), 100, 1.3, nowMs);
      effects.dust(at(clubEnd.x + reach - 10, hero.place.y), nowMs);
    };
    const cues = [
      { at: 900, run: leap },
      { at: LANDS_MS.smash, run: land },
    ];
    hero.play(TROLL_CLIPS.smash(reach, cues), startMs);
    return LANDS_MS.smash;
  };

  const strike: Attack = (hero, crowding, startMs) => {
    const reach = CARNIE_STANDS_AT - crowding * CROWDING_GAP - hero.place.x;
    const malletEnd = hero.pointAt(150, -30);
    const hitPlace = at(malletEnd.x + reach, malletEnd.y);
    const top = at(hitPlace.x + 40, 170);
    const land = (nowMs: number) => {
      hitDragon(hitPlace, 90, 1.1, nowMs);
      effects.dust(at(hitPlace.x, hero.place.y), nowMs);
      effects.send("puck", hitPlace, top, nowMs, { ms: BELL_MS, arc: 0 });
      effects.say(at(top.x, top.y + 30), nowMs + BELL_MS, "DING!", GOLD, 44);
    };
    hero.play(CARNIE_CLIPS.strike(reach, [{ at: LANDS_MS.strike, run: land }]), startMs);
    return LANDS_MS.strike;
  };

  const inject: Attack = (hero, _, startMs) => {
    const needle = hero.pointAt(140, -150);
    const squirt = (nowMs: number) => stream("poison", needle, chest(), nowMs, 400);
    const land = (nowMs: number) => hitDragon(chest(), 62, 0.9, nowMs);
    const cues = [
      { at: 880, run: squirt },
      { at: LANDS_MS.poison, run: land },
    ];
    hero.play(SURGEON_CLIPS.stitch(cues), startMs);
    return LANDS_MS.poison;
  };

  const blast: Attack = (hero, _, startMs) => {
    const strum = (nowMs: number) => effects.send("note", stringsOf(hero), chest(), nowMs);
    const land = (nowMs: number) => hitDragon(chest(), 62, 0.9, nowMs);
    const strums = BARD_CLIPS.chordStrumsMs.map((atMs) => ({ at: atMs, run: strum }));
    hero.play(BARD_CLIPS.chord([...strums, { at: LANDS_MS.chord, run: land }]), startMs);
    return LANDS_MS.chord;
  };

  const stitch: Help = (hero, targets, startMs) => {
    const needle = hero.pointAt(140, -150);
    const squirt = (nowMs: number) => {
      targets.forEach((target) => stream("cross", needle, target, nowMs, 520));
    };
    hero.play(SURGEON_CLIPS.stitch([{ at: 880, run: squirt }]), startMs);
    return STITCHED_MS;
  };

  const serenade: Help = (hero, targets, startMs) => {
    const strum = (nowMs: number) => {
      targets.forEach((target) => effects.send("note", stringsOf(hero), target, nowMs));
    };
    const strums = BARD_CLIPS.chordStrumsMs.map((atMs) => ({ at: atMs, run: strum }));
    hero.play(BARD_CLIPS.chord(strums), startMs);
    return SERENADED_MS;
  };

  const rally: Help = (hero, _, startMs) => {
    hero.cheer(startMs);
    return CHEERED_MS;
  };

  function stream(kind: CharmKind, from: Point, to: Point, nowMs: number, ms: number) {
    for (let drop = 0; drop < 5; drop++) {
      effects.send(kind, from, to, nowMs + drop * 80, { ms, arc: 90 });
    }
  }

  const attacks: Record<ClassId, Attack> = {
    troll: smash,
    carnie: strike,
    surgeon: inject,
    gunslinger: shoot,
    bard: blast,
  };
  const helps: Record<ClassId, Help> = {
    troll: rally,
    carnie: rally,
    surgeon: stitch,
    gunslinger: rally,
    bard: serenade,
  };
  return {
    attack: (hero, crowding, nowMs) => attacks[hero.classId](hero, crowding, nowMs),
    help: (hero, targets, nowMs) => helps[hero.classId](hero, targets, nowMs),
  };
}

function stringsOf(hero: Hero): Point {
  return hero.pointAt(10, -110);
}
