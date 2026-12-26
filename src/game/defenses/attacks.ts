import { BITE } from "./bite.ts";
import type { AttackKind, DefenseGame, DefenseSetup, MovesByDefender, Verdict } from "./defense.ts";
import { FLAME } from "./flame.ts";
import { IMPS_DIVE } from "./imps.ts";
import { ROCKS_FALL } from "./rocks.ts";
import { TAIL } from "./tail.ts";

export type Guide = {
  title: string;
  instructions: string;
  controls: string;
};

export type Attack = Guide & {
  name: string;
  people: number;
  leastDamage: number;
  alone?: Partial<Guide>;
};

export type RunningDefense = {
  durationMs: number;
  judge(moves: MovesByDefender, untilMs: number): Verdict[];
};

const BUTTON = "Space, W, the up arrow or the mouse button";

export const ATTACKS: Record<AttackKind, Attack> = {
  bite: {
    name: "Bite",
    people: 1,
    leastDamage: 8,
    title: "Fend off the jaws!",
    instructions: "Block when the ring closes on you. If the ring breaks, it's a fake.",
    controls: BUTTON,
  },
  tail: {
    name: "Tail sweep",
    people: 2,
    leastDamage: 5,
    title: "Jump together!",
    instructions:
      "You're holding hands, so jump at the same moment. If one of you is early or late, you both trip.",
    controls: BUTTON,
    alone: { title: "Jump the tail!", instructions: "Jump as the tail reaches you." },
  },
  rocks: {
    name: "Falling rocks",
    people: 2,
    leastDamage: 5,
    title: "Catch the rocks!",
    instructions: "You each hold one end of the blanket. Move left and right together.",
    controls: "A and D, the left and right arrows, or hold the mouse",
    alone: { instructions: "Move left and right to catch every rock in the blanket." },
  },
  imps: {
    name: "Imps",
    people: 2,
    leastDamage: 5,
    title: "Imps in the dark!",
    instructions:
      "One of you aims the lantern and can see their eyes. The other swats what the light shows. You swap halfway.",
    controls: "the mouse to aim the lantern, and click to swat",
    alone: {
      instructions: "Your lantern follows the mouse. Look for their eyes and click each imp.",
    },
  },
  flame: {
    name: "Fire breath",
    people: 3,
    leastDamage: 5,
    title: "Pass the shield!",
    instructions:
      "You share one shield. Hold to block with it, then throw it to whoever the fire turns to next.",
    controls: "Space or the mouse button to block. A and D throw, or click a teammate",
    alone: {
      title: "Hold the line!",
      instructions: "Hold to block when the fire comes. Rest when it doesn't.",
      controls: BUTTON,
    },
  },
};

export function guideFor(attack: AttackKind, people: number): Guide {
  const { title, instructions, controls, alone } = ATTACKS[attack];
  return { title, instructions, controls, ...(people === 1 ? alone : {}) };
}

export function startDefense(setup: DefenseSetup): RunningDefense {
  switch (setup.attack) {
    case "bite":
      return running(BITE, setup);
    case "tail":
      return running(TAIL, setup);
    case "rocks":
      return running(ROCKS_FALL, setup);
    case "imps":
      return running(IMPS_DIVE, setup);
    case "flame":
      return running(FLAME, setup);
  }
}

export function isPerfect(verdicts: readonly Verdict[]): boolean {
  return mistakeDamage(verdicts) === 0;
}

export function damageFrom(attack: AttackKind, verdicts: readonly Verdict[]): number {
  return ATTACKS[attack].leastDamage + mistakeDamage(verdicts);
}

function mistakeDamage(verdicts: readonly Verdict[]): number {
  return verdicts.reduce((sum, { damage }) => sum + damage, 0);
}

function running<Layout>(game: DefenseGame<Layout>, setup: DefenseSetup): RunningDefense {
  const layout = game.layout(setup);
  return {
    durationMs: game.durationMs(layout),
    judge: (moves, untilMs) => game.judge(layout, moves, untilMs),
  };
}
