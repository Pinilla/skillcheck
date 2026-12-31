import type { ClassId } from "../../game/abilities.ts";
import {
  DEFENSE_FLOOR,
  type DefenseSetup,
  type MovesByDefender,
  type Verdict,
} from "../../game/defenses/defense.ts";
import type { Point } from "../../game/geometry.ts";
import { createActor, type Actor, type PoseChange } from "../art/actor.ts";
import { at, type Canvas } from "../art/brush.ts";
import { CREAM, GOLD } from "../art/colors.ts";
import { createDragon } from "../art/dragon.ts";
import { createHero, type Hero } from "../art/heroes.ts";
import { drawWords } from "../art/words.ts";

export type Cast = {
  myId: string | undefined;
  classOf(defenderId: string): ClassId;
  nameOf(defenderId: string): string;
};

export type DefenseFrame = {
  nowMs: number;
  clockMs: number;
  moves: MovesByDefender;
  verdicts: readonly Verdict[];
};

export type Status = { hint?: string; signal?: string };

export type DefenseScene = {
  draw(ctx: Canvas, frame: DefenseFrame): void;
  status?(frame: DefenseFrame): Status;
  placeOf(verdict: Verdict): Point;
  hop(clockMs: number): void;
  react(verdict: Verdict, clockMs: number): void;
};

export type Defenders = {
  stand(defenderId: string, x: number, y: number): void;
  headOf(defenderId: string): Point;
  pointOn(defenderId: string, x: number, y: number): Point;
  hop(clockMs: number): void;
  react(verdict: Verdict, clockMs: number): void;
  draw(ctx: Canvas, clockMs: number): void;
};

export type DefendersOptions = {
  scale: number;
  postureOf?: (defenderId: string) => PoseChange;
  facingOf?: (defenderId: string) => number;
};

export const DRAGON_PLACE: Point = at(616, 352);
export const DRAGON_MOUTH: Point = at(462, 152);

const DRAGON_SCALE = 0.76;
const MIDDLE = 480;
const HEAD_HEIGHT = 210;
const NAME_DROP = 22;

export function createDefenders(
  setup: DefenseSetup,
  cast: Cast,
  { scale, postureOf = () => ({}), facingOf = () => 1 }: DefendersOptions,
): Defenders {
  const heroes = new Map<string, Hero>(
    setup.defenderIds.map((id) => [
      id,
      createHero(cast.classOf(id), {
        place: at(MIDDLE, DEFENSE_FLOOR),
        scale,
        facing: facingOf(id),
        posture: () => postureOf(id),
      }),
    ]),
  );

  function pointOn(id: string, x: number, y: number): Point {
    return heroes.get(id)?.pointAt(x, y) ?? at(MIDDLE, DEFENSE_FLOOR);
  }

  return {
    pointOn,
    stand(id, x, y) {
      const hero = heroes.get(id);
      if (hero !== undefined) {
        hero.place.x = x;
        hero.place.y = y;
      }
    },
    headOf: (id) => pointOn(id, 0, -HEAD_HEIGHT),
    hop: (clockMs) => heroes.forEach((hero) => hero.cheer(clockMs)),
    react({ defenderId, tone }, clockMs) {
      if (tone === "hit") {
        heroes.get(defenderId)?.hurt(clockMs);
      }
    },
    draw(ctx, clockMs) {
      for (const [id, hero] of heroes) {
        hero.draw(ctx, clockMs);
        drawName(ctx, hero.place, id, cast);
      }
    },
  };
}

export function createWatchingDragon(
  setup: DefenseSetup,
  postureOf: () => PoseChange = () => ({}),
): Actor {
  return createActor({
    character: createDragon(setup.fierce),
    place: DRAGON_PLACE,
    scale: DRAGON_SCALE,
    posture: () => ({ brow: 0.6, ...postureOf() }),
  });
}

function drawName(ctx: Canvas, { x, y }: Point, id: string, cast: Cast) {
  const mine = id === cast.myId;
  const name = mine ? "You" : cast.nameOf(id);
  drawWords(ctx, name, at(x, y + NAME_DROP), { size: 18, color: mine ? GOLD : CREAM });
}
