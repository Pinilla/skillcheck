import { createActor } from "./actor.js";
import { BARD } from "./bard.js";
import { CARNIE } from "./carnie.js";
import { GUNSLINGER } from "./gunslinger.js";
import { PERSON_CLIPS } from "./person.js";
import { SURGEON } from "./surgeon.js";
import { TROLL, TROLL_CLIPS } from "./troll.js";

const HEROES = {
  troll: { character: TROLL, size: 0.91, hurt: TROLL_CLIPS.hurt },
  carnie: { character: CARNIE, size: 0.95, hurt: PERSON_CLIPS.hurt },
  surgeon: { character: SURGEON, size: 1, hurt: PERSON_CLIPS.hurt },
  gunslinger: { character: GUNSLINGER, size: 1, hurt: PERSON_CLIPS.hurt },
  bard: { character: BARD, size: 1, hurt: PERSON_CLIPS.hurt },
};

let heroesMade = 0;

export function createHero(classId, { place, scale = 1, facing = 1, posture }) {
  const { character, size, hurt } = HEROES[classId];
  const actor = createActor({
    character,
    place,
    scale: scale * size,
    facing,
    phase: heroesMade++ * 730,
    footwork: posture,
  });
  return {
    ...actor,
    hurt: (nowMs) => actor.play(hurt(), nowMs),
    cheer: (nowMs) => actor.play(PERSON_CLIPS.cheer(), nowMs),
  };
}
