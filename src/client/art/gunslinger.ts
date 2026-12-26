import type { Point } from "../../game/geometry.ts";
import type { Clip, Cue, Pose } from "./actor.ts";
import { at, blob, oval, svg, type Brush } from "./brush.ts";
import { PERSON_CLIPS, createPerson, drawEyes, drawMouth } from "./person.ts";

const COAT = "#e07a2c";
const SHIRT = "#f3e2bd";
const TROUSERS = "#5a4a6b";
const BOOTS = "#7d4526";
const HAT = "#a94f26";
const BAND = "#f2c14e";
const SKIN = "#f2b88c";
const SCARF = "#cf3a42";
const STEEL = "#aab4c8";
const HAIR = "#4a2a1c";

export const GUNSLINGER = createPerson({
  colors: { sleeves: COAT, hands: SKIN, trousers: TROUSERS, shoes: BOOTS },
  rest: { gunTurn: 1.35, spin: 0, squint: 0.12 },
  drawTorso,
  drawHead,
  drawHeld: drawGun,
});

function drawGun(brush: Brush, hand: Point, pose: Pose) {
  brush.turned(hand, pose.gunTurn + pose.spin, () => {
    brush.solid(svg("M-4 -4 l-9 17 h11 l8 -14 z"), HAIR);
    brush.solid(svg("M-6 -13 h38 v9 h-24 l-4 5 h-10 z"), STEEL);
    brush.solid(oval(8, -7, 7, 6), STEEL);
  });
}

function drawTorso(brush: Brush, pose: Pose) {
  const swing = pose.tails;
  brush.solid(
    blob([
      [-24, -122],
      [24, -122],
      [27, -90],
      [26, -62],
      [34 + swing * 0.5, -40],
      [8, -48],
      [-42 + swing, -36],
      [-27, -62],
      [-28, -92],
    ]),
    COAT,
  );
  brush.solid(svg("M0 -121 Q22 -118 23 -96 L19 -66 L7 -66 Q8 -96 0 -121 z"), SHIRT);
  brush.solid(svg("M-23 -72 Q2 -62 25 -70 L25 -60 Q2 -52 -23 -62 z"), HAIR);
  brush.solid(svg("M10 -69 h11 v10 h-11 z"), BAND);
}

function drawHead(brush: Brush, pose: Pose) {
  brush.solid(
    svg("M-23 -5 Q2 8 28 -6 L24 -20 L-20 -20 z M-22 -4 l-17 2 l9 10 l-13 8 q20 2 24 -14 z"),
    SCARF,
  );
  brush.solid(
    blob([
      [-24, -52],
      [4, -58],
      [32, -50],
      [32, -26],
      [22, -6],
      [0, -5],
      [-22, -14],
    ]),
    SKIN,
  );
  brush.solid(svg("M-23 -48 h10 l-2 22 l-7 5 q-6 -12 -1 -27 z"), HAIR);
  drawEyes(brush, pose, HAIR);
  brush.solid(svg("M24 -34 q18 8 9 14 q-7 4 -13 -1 z"), SKIN);
  drawMouth(brush, pose.mouth);
  brush.solid(
    svg(
      "M20 -21 q-14 -5 -22 7 q-5 6 -11 3 q5 11 16 7 q9 -1 17 -8 q8 6 15 3 q7 -4 5 -9 q-9 3 -20 -3 z",
    ),
    HAIR,
  );
  brush.turned(at(3, -58 - pose.hatLift), pose.hatTurn, () => drawHat(brush));
}

function drawHat(brush: Brush) {
  brush.solid(svg("M-25 2 Q-27 -32 -19 -40 Q-8 -46 3 -36 Q15 -47 25 -39 Q32 -30 30 2 z"), HAT);
  brush.solid(svg("M-26 3 L-26 -9 Q3 0 31 -9 L31 3 z"), BAND);
  brush.solid(svg("M-66 -12 Q-42 2 3 -2 Q46 2 72 -14 Q60 14 3 13 Q-54 14 -66 -12 z"), HAT);
}

export const GUNSLINGER_CLIPS = {
  ...PERSON_CLIPS,
  shoot: (cues: readonly Cue[]): Clip => ({
    frames: [
      { at: 260, pose: { tense: 1, lean: -0.1, handRx: -2, handRy: 4, squint: 0.2, hipY: 6 } },
      { at: 620, pose: { tense: 1, lean: -0.12, handRx: -2, handRy: 6, squint: 0.35, hipY: 7 } },
      {
        at: 740,
        ease: "snap",
        pose: {
          tense: 1,
          lean: 0.06,
          handRx: 32,
          handRy: -42,
          gunTurn: -1.35,
          squint: 0.3,
          hipY: 5,
          footRx: 8,
          tails: 14,
        },
      },
      {
        at: 800,
        ease: "snap",
        pose: {
          tense: 1,
          lean: -0.2,
          handRx: 14,
          handRy: -62,
          gunTurn: -2.1,
          squint: 0.4,
          hipY: 4,
          footRx: 8,
          tails: -18,
          hatLift: 7,
          hatTurn: -0.12,
        },
      },
      {
        at: 1050,
        pose: { tense: 1, lean: -0.02, handRx: 26, handRy: -40, gunTurn: -1.35, footRx: 8 },
      },
      {
        at: 1550,
        pose: { tense: 1, handRx: 12, handRy: -28, gunTurn: -1.35, spin: -12.57, mouth: 0.5 },
      },
      { at: 1900, pose: { tense: 0.4, spin: -12.57 } },
      { at: 1901, pose: {} },
    ],
    cues,
  }),
};
