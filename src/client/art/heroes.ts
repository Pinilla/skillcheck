import type { ClassId } from "../../game/abilities.ts";
import { createActor, type Actor, type ActorOptions, type Character, type Clip } from "./actor.ts";
import { BARD } from "./bard.ts";
import { CARNIE } from "./carnie.ts";
import { GUNSLINGER } from "./gunslinger.ts";
import { PERSON_CLIPS } from "./person.ts";
import { SURGEON } from "./surgeon.ts";
import { TROLL, TROLL_CLIPS } from "./troll.ts";

export type Hero = Actor & {
  classId: ClassId;
  cheer(nowMs: number): void;
  hurt(nowMs: number): void;
  fall(nowMs: number): void;
  rise(nowMs: number): void;
};

export type HeroOptions = Omit<ActorOptions, "character" | "phase">;

type Figure = { character: Character; size: number; hurt(): Clip };

const FIGURES: Record<ClassId, Figure> = {
  troll: { character: TROLL, size: 0.91, hurt: TROLL_CLIPS.hurt },
  carnie: { character: CARNIE, size: 0.95, hurt: PERSON_CLIPS.hurt },
  surgeon: { character: SURGEON, size: 1, hurt: PERSON_CLIPS.hurt },
  gunslinger: { character: GUNSLINGER, size: 1, hurt: PERSON_CLIPS.hurt },
  bard: { character: BARD, size: 1, hurt: PERSON_CLIPS.hurt },
};
const PHASE_STEP_MS = 730;

let heroesMade = 0;

export function createHero(classId: ClassId, options: HeroOptions): Hero {
  const { character, size, hurt } = FIGURES[classId];
  const actor = createActor({
    ...options,
    character,
    scale: options.scale * size,
    phase: heroesMade++ * PHASE_STEP_MS,
  });
  return {
    ...actor,
    classId,
    cheer: (nowMs) => actor.play(PERSON_CLIPS.cheer(), nowMs),
    hurt: (nowMs) => actor.play(hurt(), nowMs),
    fall: (nowMs) => actor.play(PERSON_CLIPS.fall(), nowMs),
    rise: (nowMs) => actor.play(PERSON_CLIPS.rise(), nowMs),
  };
}
