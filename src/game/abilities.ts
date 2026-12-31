import type { CalledShotSettings } from "./minigames/called-shot.ts";
import type { FanTheHammerSettings } from "./minigames/fan-the-hammer.ts";
import type { HeartbeatSettings } from "./minigames/heartbeat.ts";
import type { OperationSettings } from "./minigames/operation.ts";
import type { QuickDrawSettings } from "./minigames/quick-draw.ts";
import type { RhythmSettings } from "./minigames/rhythm.ts";
import type { StitchingSettings } from "./minigames/stitching-layout.ts";
import type { TypingBurstSettings } from "./minigames/typing-burst.ts";
import type { TypingDefenseSettings } from "./minigames/typing-defense.ts";
import type { TypingLineSettings } from "./minigames/typing-line.ts";
import type { WhackSettings } from "./minigames/whack.ts";

export type ClassId = "troll" | "carnie" | "surgeon" | "gunslinger" | "bard";

export type AbilityMinigame =
  | { kind: "operation"; settings: OperationSettings }
  | { kind: "stitching"; settings: StitchingSettings }
  | { kind: "quick-draw"; settings: QuickDrawSettings }
  | { kind: "fan-the-hammer"; settings: FanTheHammerSettings }
  | { kind: "called-shot"; settings: CalledShotSettings }
  | { kind: "typing-line"; settings: TypingLineSettings }
  | { kind: "typing-defense"; settings: TypingDefenseSettings }
  | { kind: "typing-burst"; settings: TypingBurstSettings }
  | { kind: "whack"; settings: WhackSettings }
  | { kind: "rhythm"; settings: RhythmSettings }
  | { kind: "heartbeat"; settings: HeartbeatSettings };

export type Action = {
  id: string;
  name: string;
  description: string;
  instructions: string;
  critThreshold: number;
  describeOutcome(percent: number): string;
  minigame: AbilityMinigame;
};

export type Ability = Action & { classId: ClassId };

export const CLASS_NAMES: Record<ClassId, string> = {
  troll: "Troll",
  carnie: "Carnie",
  surgeon: "Surgeon",
  gunslinger: "Gunslinger",
  bard: "Bard",
};

export const CLASS_IDS = Object.keys(CLASS_NAMES) as ClassId[];

const SURGEON_PATH = { parSpeed: 350, timeLimitFactor: 2 };

const BARD_SONG = { leadInMs: 1600 };

export const ABILITIES: readonly Ability[] = [
  {
    id: "trash-talk",
    name: "Trash talk",
    classId: "troll",
    description:
      "Insult the dragon to put it off its aim. Everyone else takes less damage on its next turn.",
    instructions: "Type the insult. Speed counts, and every typo costs.",
    critThreshold: 0.9,
    describeOutcome: (percent) => `Trash talk protects the others at ${percent}% of its base.`,
    minigame: {
      kind: "typing-line",
      settings: {
        parCharactersPerSecond: 9,
        timeLimitFactor: 1.5,
        typoPenalty: 0.05,
        readingMs: 2500,
      },
    },
  },
  {
    id: "guard",
    name: "Guard",
    classId: "troll",
    description:
      "Strong protection for one ally. Words fly at them, and each one you type is blocked.",
    instructions: "Type each word before it reaches your ally on the left.",
    critThreshold: 0.9,
    describeOutcome: (percent) => `Guard blocks ${percent}% of its base damage for your ally.`,
    minigame: {
      kind: "typing-defense",
      settings: {
        words: 17,
        leadInMs: 800,
        spawnIntervalMs: 500,
        travelMs: 2200,
        typoPenalty: 0.05,
      },
    },
  },
  {
    id: "smash",
    name: "Smash",
    classId: "troll",
    description: "A big hit. Eight seconds to type as many battle words as you can.",
    instructions: "When SMASH appears, type the white word, then the next. No spaces needed.",
    critThreshold: 0.85,
    describeOutcome: (percent) => `Smash hits for ${percent}% of its base damage.`,
    minigame: {
      kind: "typing-burst",
      settings: {
        readyMs: 1200,
        durationMs: 8000,
        targetCharactersPerSecond: 9,
        typoPenalty: 0.05,
      },
    },
  },
  {
    id: "step-right-up",
    name: "Step right up",
    classId: "carnie",
    description: "Hand out prizes. Everyone else gets a small shield until the dragon's turn ends.",
    instructions:
      "Whack the moles with the numpad or QWE, ASD, ZXC. Helmets take two hits. Leave the bombs and bunnies alone.",
    critThreshold: 0.9,
    describeOutcome: (percent) => `Step right up shields the others for ${percent}% of its base.`,
    minigame: {
      kind: "whack",
      settings: {
        moles: 17,
        helmets: 3,
        bombs: 3,
        bunnies: 1,
        leadInMs: 1200,
        popEveryMs: 370,
        upMs: 1300,
        quickMs: 750,
      },
    },
  },
  {
    id: "bumper-car",
    name: "Bumper car",
    classId: "carnie",
    description:
      "A big shield until the dragon's turn ends. Every attack you defend against hits the dragon back.",
    instructions:
      "Nearly half the moles wear helmets, and a helmet takes two hits. Skip the decoys.",
    critThreshold: 0.9,
    describeOutcome: (percent) => `Bumper car shields and hits back at ${percent}% of its base.`,
    minigame: {
      kind: "whack",
      settings: {
        moles: 12,
        helmets: 9,
        bombs: 3,
        bunnies: 1,
        leadInMs: 1200,
        popEveryMs: 420,
        upMs: 1450,
        quickMs: 800,
      },
    },
  },
  {
    id: "high-striker",
    name: "High striker",
    classId: "carnie",
    description: "Swing the mallet at the dragon. A fast rush of moles sets the damage.",
    instructions: "No helmets, just speed. Watch for the bombs.",
    critThreshold: 0.85,
    describeOutcome: (percent) => `High striker hits for ${percent}% of its base damage.`,
    minigame: {
      kind: "whack",
      settings: {
        moles: 25,
        helmets: 0,
        bombs: 4,
        bunnies: 0,
        leadInMs: 1200,
        popEveryMs: 295,
        upMs: 1150,
        quickMs: 670,
      },
    },
  },
  {
    id: "stitch",
    name: "Stitch",
    classId: "surgeon",
    description:
      "Heals a little at the start of each of the target's next 3 turns. Thread the needle and sew the wound shut. Three slips are forgiven.",
    instructions:
      "Click the green pad and pull the thread through the needle's eye. Then sew through each glowing hole without touching the red.",
    critThreshold: 0.9,
    describeOutcome: (percent) => `Stitch heals for ${percent}% of its base amount.`,
    minigame: {
      kind: "stitching",
      settings: {
        stitches: 7,
        holeRadius: 18,
        eyeRadius: 15,
        allowedSlips: 3,
        slipPenalty: 0.15,
        ...SURGEON_PATH,
      },
    },
  },
  {
    id: "transplant",
    name: "Transplant",
    classId: "surgeon",
    description:
      "A big heal. Any healing past full health becomes a shield for the dragon's next turn. The first wall touch fails it.",
    instructions:
      "Click the green pad, then follow the spiral in to the gold pad. One touch and it's over.",
    critThreshold: 0.9,
    describeOutcome: (percent) => `Transplant heals for ${percent}% of its base amount.`,
    minigame: {
      kind: "operation",
      settings: {
        shape: "spiral",
        corridorWidth: 32,
        route: "one-way",
        carryRadius: 0,
        allowedTouches: 0,
        touchPenalty: 0,
        parSpeed: 300,
        timeLimitFactor: 2.1,
      },
    },
  },
  {
    id: "extract",
    name: "Extract",
    classId: "surgeon",
    description:
      "Cures a debuff. Go in, grab it and carry it back out. It is bulky, so the walls feel closer on the way back.",
    instructions:
      "Find the way through the maze first. Then click the green pad, grab the germ and bring it back. Two touches allowed.",
    critThreshold: 0.9,
    describeOutcome: (percent) => `Extract cures with ${percent}% of its base strength.`,
    minigame: {
      kind: "operation",
      settings: {
        shape: "maze",
        corridorWidth: 52,
        route: "there-and-back",
        carryRadius: 12,
        allowedTouches: 2,
        touchPenalty: 0.2,
        parSpeed: 320,
        timeLimitFactor: 2.4,
      },
    },
  },
  {
    id: "malpractice",
    name: "Malpractice",
    classId: "surgeon",
    description:
      "Operate on the dragon without asking. The cleaner and faster the cut, the more it hurts.",
    instructions:
      "Click the green pad, then cut around every sharp corner to the gold pad. One wall touch allowed.",
    critThreshold: 0.85,
    describeOutcome: (percent) => `Malpractice hits for ${percent}% of its base damage.`,
    minigame: {
      kind: "operation",
      settings: {
        shape: "jagged",
        corridorWidth: 40,
        route: "one-way",
        carryRadius: 0,
        allowedTouches: 1,
        touchPenalty: 0.2,
        ...SURGEON_PATH,
      },
    },
  },
  {
    id: "quick-draw",
    name: "Quick draw",
    classId: "gunslinger",
    description:
      "One shot. Speed after the signal sets the damage, and the ring you hit multiplies it.",
    instructions: "Wait for DRAW, then click the target. Shooting early is a misfire.",
    critThreshold: 0.85,
    describeOutcome: (percent) => `Quick draw hits for ${percent}% of its base damage.`,
    minigame: {
      kind: "quick-draw",
      settings: {
        targetRadius: 44,
        minDelayMs: 1500,
        maxDelayMs: 5000,
        bestReactionMs: 450,
        worstReactionMs: 1500,
      },
    },
  },
  {
    id: "fan-the-hammer",
    name: "Fan the hammer",
    classId: "gunslinger",
    description: "Ten targets, ten bullets. Each hit counts by the ring it lands in.",
    instructions:
      "Targets rush up, then shrink away. Click each one before it's gone. A miss wastes a bullet.",
    critThreshold: 0.85,
    describeOutcome: (percent) => `Fan the hammer hits for ${percent}% of its base damage.`,
    minigame: {
      kind: "fan-the-hammer",
      settings: {
        targets: 10,
        leadInMs: 900,
        spawnIntervalMs: 600,
        targetLifetimeMs: 1500,
        targetRadius: 48,
      },
    },
  },
  {
    id: "called-shot",
    name: "Called shot",
    classId: "gunslinger",
    description:
      "One bullet at a moving weak spot. A hit staggers the dragon, so it skips its second attack.",
    instructions:
      "Track the weak spot and click it. It grows and shrinks. Faster and closer to center scores more.",
    critThreshold: 0.85,
    describeOutcome: (percent) => `Called shot staggers with ${percent}% of its base force.`,
    minigame: {
      kind: "called-shot",
      settings: {
        weakSpotRadius: 22,
        fastHitMs: 1200,
        windowMs: 6000,
        swingX: 220,
        swingY: 120,
        cyclesPerSecond: 0.35,
      },
    },
  },
  {
    id: "anthem",
    name: "Anthem",
    classId: "bard",
    description:
      "An upbeat song that makes every ally's next minigame easier, on their turn or the dragon's.",
    instructions: "Press each arrow key as its arrow rises into the outline.",
    critThreshold: 0.9,
    describeOutcome: (percent) => `Anthem helps the party with ${percent}% of its base boost.`,
    minigame: {
      kind: "rhythm",
      settings: {
        beatsPerMinute: 128,
        beats: 20,
        notesPerBeat: 2,
        noteChance: 0.7,
        chordChance: 0.1,
        ...BARD_SONG,
      },
    },
  },
  {
    id: "dirge",
    name: "Dirge",
    classId: "bard",
    description: "A slow, off-beat lament that weakens the dragon's next two attacks.",
    instructions: "Press each arrow key as its arrow rises into the outline. Watch the off-beats.",
    critThreshold: 0.9,
    describeOutcome: (percent) => `Dirge weakens the dragon with ${percent}% of its base effect.`,
    minigame: {
      kind: "rhythm",
      settings: {
        beatsPerMinute: 80,
        beats: 12,
        notesPerBeat: 2,
        noteChance: 0.5,
        chordChance: 0.3,
        ...BARD_SONG,
      },
    },
  },
  {
    id: "cleansing-chord",
    name: "Cleansing chord",
    classId: "bard",
    description:
      "Nearly every note is a chord. Removes a debuff from the whole party. A crit removes them all.",
    instructions: "Press both arrow keys of each chord together as it rises into the outlines.",
    critThreshold: 0.9,
    describeOutcome: (percent) => `Cleansing chord cleanses with ${percent}% of its base force.`,
    minigame: {
      kind: "rhythm",
      settings: {
        beatsPerMinute: 96,
        beats: 16,
        notesPerBeat: 1,
        noteChance: 1,
        chordChance: 0.9,
        ...BARD_SONG,
      },
    },
  },
];

export const REVIVE: Action = {
  id: "revive",
  name: "Revive",
  description:
    "Bring a downed teammate back. They tap their heartbeat, then you tap along to their taps.",
  instructions:
    "Press Space or click on every beat. The reviver is scored against the real heartbeat.",
  critThreshold: 0.85,
  describeOutcome: (percent) => `Revive brings them back with ${percent}% of the base health.`,
  minigame: {
    kind: "heartbeat",
    settings: {
      minBeatsPerMinute: 84,
      maxBeatsPerMinute: 120,
      leadInMs: 1500,
      countInBeats: 4,
      tapBeats: 12,
      listenBeats: 4,
    },
  },
};

export function abilitiesOf(classId: ClassId): Ability[] {
  return ABILITIES.filter((ability) => ability.classId === classId);
}

export function abilityById(id: string): Ability | undefined {
  return ABILITIES.find((ability) => ability.id === id);
}

export function actionById(id: string): Action | undefined {
  return id === REVIVE.id ? REVIVE : abilityById(id);
}
