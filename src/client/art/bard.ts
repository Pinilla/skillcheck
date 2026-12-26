import type { Point } from "../../game/geometry.ts";
import type { Clip, Cue, Frame, Pose } from "./actor.ts";
import { INK, at, blob, oval, svg, tube, type Brush } from "./brush.ts";
import { GOLD } from "./colors.ts";
import { PERSON_CLIPS, createPerson, drawEyes, drawSmile } from "./person.ts";

const TUNIC = "#8e5cc7";
const TIGHTS = "#3d7f78";
const SHOES = "#5a3560";
const HAT = "#6f42a8";
const SKIN = "#f6bf9c";
const HAIR = "#4a2b3f";
const SCARF = "#3fb39b";
const LUTE = "#eba53d";
const NECK_WOOD = "#7d4526";
const STRUM_BEAT_MS = 300;
const CHORD_STRUMS = 3;
const LUTE_ANGLE = -0.42;

export const BARD = createPerson({
  colors: { sleeves: TUNIC, hands: SKIN, trousers: TIGHTS, shoes: SHOES },
  rest: { handLx: 2, handLy: -76, handRx: 52, handRy: -98 },
  idle: { handRx: 0 },
  drawTorso,
  drawHead,
  drawHeld: drawLute,
  holdsWithBothHands: true,
});

function drawTorso(brush: Brush, pose: Pose) {
  const swing = pose.tails;
  brush.solid(
    blob([
      [-22, -124],
      [24, -124],
      [27, -92],
      [32, -62],
      [40 + swing * 0.6, -36],
      [2, -34],
      [-38 + swing, -36],
      [-28, -62],
      [-26, -92],
    ]),
    TUNIC,
  );
}

function drawHead(brush: Brush, pose: Pose) {
  const sway = pose.tails * 0.7;
  brush.solid(
    svg(
      `M-6 -58 Q-40 -56 -38 -22 Q-36 0 ${-46 + sway} 12 Q${-26 + sway} 18 ${-12 + sway} 8 L10 -10 z`,
    ),
    HAIR,
  );
  drawScarf(brush, sway);
  brush.solid(
    blob([
      [-24, -54],
      [4, -60],
      [32, -52],
      [34, -26],
      [22, -4],
      [0, -3],
      [-22, -14],
    ]),
    SKIN,
  );
  brush.flat(oval(-6, -20, 7, 4.5), "#ee8d86");
  drawEyes(brush, pose, HAIR);
  drawSmile(brush, pose.mouth);
  brush.outline(svg("M15 -30 q9 5 1 9"), brush.line * 0.8);
  brush.solid(
    svg("M-26 -54 Q2 -62 12 -54 Q0 -46 -12 -34 Q-14 -20 -24 -12 Q-32 -30 -26 -54 z"),
    HAIR,
  );
  brush.turned(at(3, -58 - pose.hatLift), pose.hatTurn - 0.12, () => drawHat(brush, sway));
}

function drawScarf(brush: Brush, sway: number) {
  brush.solid(svg(`M-14 2 L${-30 + sway} 36 L${-14 + sway} 40 L4 6 z`), SCARF);
  brush.solid(svg("M-24 -8 Q4 6 28 -8 L28 6 Q4 20 -24 6 z"), SCARF);
}

function drawHat(brush: Brush, sway: number) {
  brush.solid(
    svg(`M-22 -26 Q${-52 + sway} -50 ${-46 + sway} -78 Q${-26 + sway} -66 -12 -20 z`),
    GOLD,
  );
  brush.solid(svg("M-25 2 L-28 -44 Q0 -62 36 -48 L30 2 z"), HAT);
  brush.solid(svg("M-26 -14 Q3 -6 31 -14 L30 3 Q3 9 -25 3 z"), GOLD);
  brush.solid(svg("M-46 -2 Q3 12 52 -4 Q54 10 3 15 Q-48 12 -46 -2 z"), HAT);
}

function drawLute(brush: Brush, neckHand: Point) {
  brush.turned(at(neckHand.x - 50, neckHand.y + 23), LUTE_ANGLE, () => {
    brush.solid(tube(at(20, 0), at(50, 0), at(84, 0), 12, 10), NECK_WOOD);
    brush.solid(svg("M80 -7 L104 -14 L108 6 L82 7 z"), NECK_WOOD);
    for (const [x, y] of [
      [90, -14],
      [101, -17],
      [92, 11],
      [103, 11],
    ] as const) {
      brush.solid(oval(x, y, 3.5), GOLD);
    }
    brush.solid(
      blob([
        [-32, -18],
        [0, -25],
        [32, -10],
        [32, 10],
        [0, 25],
        [-32, 18],
      ]),
      LUTE,
    );
    brush.flat(oval(6, 0, 8), INK);
    brush.solid(svg("M-20 -9 h5 v18 h-5 z"), NECK_WOOD);
    brush.outline(svg("M-17 -3 H84 M-17 3 H84"), brush.line * 0.35);
  });
}

function strumFrame(beat: number): Frame {
  const down = beat % 2 === 0;
  return {
    at: (beat + 1) * STRUM_BEAT_MS,
    pose: {
      tense: 0.8,
      hipY: down ? 7 : -3,
      lean: down ? 0.08 : -0.1,
      headTurn: down ? 0.12 : -0.14,
      handLy: down ? 14 : -10,
      footRy: down ? 0 : -10,
      tails: down ? 14 : -14,
      squint: 0.75,
      mouth: down ? 1 : 0.5,
    },
  };
}

export const BARD_CLIPS = {
  ...PERSON_CLIPS,
  chordStrumsMs: Array.from({ length: CHORD_STRUMS }, (_, strum) => (strum + 1) * STRUM_BEAT_MS),
  chord: (cues: readonly Cue[]): Clip => ({
    frames: [
      strumFrame(0),
      ...Array.from({ length: CHORD_STRUMS - 1 }, (_, beat) => strumFrame(beat + 1)),
      { at: (CHORD_STRUMS + 1) * STRUM_BEAT_MS, pose: {} },
    ],
    cues,
  }),
};
