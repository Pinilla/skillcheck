import {
  DRAGON_ID,
  type Fighter,
  type FightEvent,
  type FightState,
  type Motion,
} from "../../game/fight/state.ts";
import type { Point } from "../../game/geometry.ts";
import { createActor } from "../art/actor.ts";
import { INK, at, createBrush, oval, polygon, type Canvas } from "../art/brush.ts";
import { sharedCave } from "../art/cave.ts";
import { DRAGON_CLIPS, createDragon } from "../art/dragon.ts";
import { createEffects } from "../art/effects.ts";
import { createHero, type Hero } from "../art/heroes.ts";
import { drawPill } from "../art/hud.ts";
import { TONE_COLORS } from "../art/popups.ts";
import { CREAM, GOLD, GREEN, RED, drawWords } from "../art/words.ts";
import { createHeroMoves } from "./hero-moves.ts";

export type Staging = { landsAfterMs: number; lastsMs: number };

export type FightStage = {
  react(event: FightEvent): Staging;
  show(fight: FightState): void;
  draw(ctx: Canvas, nowMs: number): void;
};

type Figure = { hero: Hero; fighter: Fighter };

const DRAGON_PLACE = at(724, 514);
const DRAGON_SCALE = 1.22;
const FIGHTER_SCALE = 0.68;
const FIGHTER_PLACES: readonly Point[] = [at(354, 498), at(258, 362), at(162, 498), at(66, 362)];
const FRONT_ROW_FROM_Y = 450;
const CHEST_HEIGHT = 110;
const HEAD_HEIGHT = 236;
const SHORTEST_EVENT_MS = 850;
const AFTER_LANDING_MS = 800;
const ROAR_PEAK_MS = 620;
const ROAR_MS = 1700;
const HIT_STOP_MS = 85;
const LONGEST_STEP_MS = 100;
const LONG_AGO_MS = 3000;
const MARKER_BOB_MS = 700;
const LOW_HEALTH = 0.3;
const BAR = { width: 86, height: 15, drop: 8 };

export function createFightStage(): FightStage {
  const dragonArt = createDragon();
  const dragon = createActor({
    character: dragonArt,
    place: DRAGON_PLACE,
    scale: DRAGON_SCALE,
    phase: 400,
  });
  const effects = createEffects();
  const moves = createHeroMoves(dragon, effects, () => {
    frozenMs = HIT_STOP_MS;
  });
  const figures = new Map<string, Figure>();
  let shown: FightState | undefined;
  let clockMs = LONG_AGO_MS;
  let drawnAtMs: number | undefined;
  let frozenMs = 0;
  let settledAtMs = 0;

  function passTime(nowMs: number) {
    const passedMs = Math.min(LONGEST_STEP_MS, nowMs - (drawnAtMs ?? nowMs));
    drawnAtMs = nowMs;
    if (frozenMs > 0) {
      frozenMs -= passedMs;
    } else {
      clockMs += passedMs;
    }
  }

  function figureOf(fighter: Fighter): Figure {
    const existing = figures.get(fighter.id);
    if (existing !== undefined) {
      return existing;
    }
    const place = FIGHTER_PLACES[figures.size % FIGHTER_PLACES.length] ?? at(0, 0);
    const hero = createHero(fighter.classId, { place: { ...place }, scale: FIGHTER_SCALE });
    const figure = { hero, fighter };
    figures.set(fighter.id, figure);
    if (fighter.downed) {
      hero.fall(clockMs - LONG_AGO_MS);
    }
    return figure;
  }

  function showFighter(fighter: Fighter) {
    const figure = figureOf(fighter);
    if (fighter.downed && !figure.fighter.downed) {
      figure.hero.fall(clockMs);
    }
    if (!fighter.downed && figure.fighter.downed) {
      figure.hero.rise(clockMs);
    }
    figure.fighter = fighter;
  }

  function showDragon(fight: FightState) {
    const before = shown;
    dragonArt.setEnraged(fight.dragon.enraged);
    if (fight.outcome === "won" && before?.outcome !== "won") {
      dragon.play(DRAGON_CLIPS.fall(), before === undefined ? clockMs - LONG_AGO_MS : clockMs);
    }
    if (fight.outcome === "lost" && before?.outcome === undefined) {
      dragon.play(DRAGON_CLIPS.roar(), clockMs);
    }
  }

  function standingHeroes(motions: readonly Motion[], how: Motion["how"]): Hero[] {
    return motions
      .filter((motion) => motion.how === how)
      .map(({ who }) => figures.get(who))
      .filter((figure) => figure !== undefined)
      .filter(({ fighter }) => !fighter.downed)
      .map(({ hero }) => hero);
  }

  function chestOf(id: string): Point {
    return id === DRAGON_ID
      ? dragon.pointAt(-71, -176)
      : (figures.get(id)?.hero.pointAt(0, -CHEST_HEIGHT) ?? dragon.place);
  }

  function popupPlace(id: string): Point {
    return id === DRAGON_ID
      ? dragon.pointAt(-232, -330)
      : (figures.get(id)?.hero.pointAt(0, -HEAD_HEIGHT) ?? dragon.place);
  }

  function startHeroes(event: FightEvent): number {
    const cheering = event.motions.filter(({ how }) => how === "hop").map(({ who }) => who);
    const targets = [...cheering, ...(event.at === DRAGON_ID ? [DRAGON_ID] : [])].map(chestOf);
    const landings = [
      ...standingHeroes(event.motions, "lunge").map((hero, crowding) =>
        moves.attack(hero, crowding, clockMs),
      ),
      ...standingHeroes(event.motions, "help").map((hero) => moves.help(hero, targets, clockMs)),
    ];
    return Math.max(0, ...landings);
  }

  function startOthers(event: FightEvent, startMs: number, isAttack: boolean) {
    standingHeroes(event.motions, "hop").forEach((hero) => hero.cheer(startMs));
    standingHeroes(event.motions, "flinch").forEach((hero) => {
      hero.hurt(startMs);
      if (event.sound !== "fail") {
        effects.impact(hero.pointAt(0, -CHEST_HEIGHT), startMs, 48);
        effects.shake(startMs, 6);
      }
    });
    const dragonMotion = event.motions.find(({ who }) => who === DRAGON_ID)?.how;
    if (dragonMotion === "rear") {
      dragon.play(DRAGON_CLIPS.roar(), startMs);
    } else if (dragonMotion === "flinch" && !isAttack) {
      dragon.play(DRAGON_CLIPS.hurt(0.8), startMs);
    }
  }

  function showPopup({ at: where, popup, tone }: FightEvent, startMs: number) {
    if (where !== undefined && popup !== undefined) {
      const size = where === DRAGON_ID ? 46 : 32;
      effects.say(popupPlace(where), startMs, popup, TONE_COLORS[tone], size);
    }
  }

  function drawFigure(ctx: Canvas, { hero, fighter }: Figure) {
    hero.draw(ctx, clockMs);
    if (fighter.shield > 0 || fighter.block > 0) {
      drawShield(ctx, hero.pointAt(0, -94));
    }
  }

  return {
    react(event) {
      const isAttack = event.motions.some(({ how }) => how === "lunge");
      const rears = event.motions.some(({ how }) => how === "rear");
      const heroesLandMs = startHeroes(event);
      const landsAfterMs = heroesLandMs + (rears ? ROAR_PEAK_MS : 0);
      startOthers(event, clockMs + heroesLandMs, isAttack);
      showPopup(event, clockMs + landsAfterMs);
      const settlesMs = landsAfterMs > 0 ? landsAfterMs + AFTER_LANDING_MS : SHORTEST_EVENT_MS;
      const lastsMs = rears ? Math.max(ROAR_MS, settlesMs) : settlesMs;
      settledAtMs = clockMs + lastsMs;
      return { landsAfterMs, lastsMs };
    },
    show(fight) {
      fight.fighters.forEach(showFighter);
      showDragon(fight);
      shown = fight;
    },
    draw(ctx, nowMs) {
      passTime(nowMs);
      const offset = effects.shakeOffset(clockMs);
      const inFront = ({ hero }: Figure) => hero.place.y > FRONT_ROW_FROM_Y;
      const everyone = [...figures.values()];
      ctx.save();
      ctx.translate(offset.x, offset.y);
      sharedCave().drawBehind(ctx, clockMs);
      everyone.filter((figure) => !inFront(figure)).forEach((figure) => drawFigure(ctx, figure));
      dragon.draw(ctx, clockMs);
      everyone.filter(inFront).forEach((figure) => drawFigure(ctx, figure));
      sharedCave().drawInFront(ctx);
      for (const { hero, fighter } of everyone) {
        drawBadge(ctx, hero.place, fighter, fighter.id === shown?.activeId);
        if (fighter.id === shown?.activeId && clockMs >= settledAtMs) {
          drawTurnMarker(ctx, hero.pointAt(0, -HEAD_HEIGHT), clockMs);
        }
      }
      effects.draw(ctx, clockMs);
      ctx.restore();
    },
  };
}

function drawBadge(ctx: Canvas, { x, y }: Point, fighter: Fighter, active: boolean) {
  const share = fighter.health / fighter.maxHealth;
  const top = y + BAR.drop;
  drawPill(
    ctx,
    x - BAR.width / 2,
    top,
    BAR.width,
    BAR.height,
    share,
    share > LOW_HEALTH ? GREEN : RED,
  );
  const nameAt = at(x, top + BAR.height + 9);
  drawWords(ctx, fighter.name, nameAt, { size: 15, color: active ? GOLD : CREAM });
}

function drawShield(ctx: Canvas, center: Point) {
  const bubble = oval(center.x, center.y, 62, 76);
  ctx.fillStyle = "rgba(127, 200, 248, 0.2)";
  ctx.fill(bubble);
  for (const [color, width] of [
    [INK, 9],
    ["#7fc8f8", 5],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(bubble);
  }
}

function drawTurnMarker(ctx: Canvas, head: Point, clockMs: number) {
  const y = head.y - 14 + Math.sin((clockMs / MARKER_BOB_MS) * Math.PI * 2) * 5;
  createBrush(ctx).solid(
    polygon([
      [head.x - 15, y - 22],
      [head.x + 15, y - 22],
      [head.x, y],
    ]),
    GOLD,
  );
}
