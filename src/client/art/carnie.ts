import type { Point } from "../../game/geometry.ts";
import type { Clip, Cue, Pose } from "./actor.ts";
import { INK, at, blob, oval, polygon, svg, type Brush } from "./brush.ts";
import { GOLD } from "./colors.ts";
import { PERSON_CLIPS, createPerson, drawEyes, drawMouth } from "./person.ts";

const WAISTCOAT = "#e2588f";
const SHIRT = "#fff1d8";
const TROUSERS = "#5b5470";
const SHOES = "#3a2c46";
const SKIN = "#f4a98a";
const HAIR = "#33213a";
const RED = "#d93a3f";
const BAND = "#3f7fc4";
const HANDLE = "#a87445";

export const CARNIE = createPerson({
  build: { shoulder: at(32, -106), legGap: 16, legWidth: 26, armLength: 34, armWidth: 24 },
  colors: { sleeves: SHIRT, hands: SKIN, trousers: TROUSERS, shoes: SHOES },
  rest: {
    footLx: -26,
    footRx: 24,
    handLx: -54,
    handLy: -62,
    handRx: 58,
    handRy: -66,
    malletTurn: 0.95,
  },
  drawTorso,
  drawHead,
  drawHeld: drawMallet,
});

function drawTorso(brush: Brush, pose: Pose) {
  const sway = pose.tails * 0.3;
  const body = blob([
    [-34, -128],
    [36, -128],
    [52, -94],
    [58 + sway, -62],
    [36, -40],
    [-34, -40],
    [-52 + sway, -62],
    [-46, -98],
  ]);
  brush.solid(body, WAISTCOAT);
  brush.inside(body, () => {
    brush.solid(svg("M-16 -130 L44 -130 L22 -88 z"), SHIRT);
    brush.outline(svg("M22 -88 Q28 -62 22 -36"), brush.line * 0.8);
  });
  brush.outline(body);
  for (const y of [-78, -62, -47]) {
    brush.flat(oval(14, y, 6), INK);
    brush.flat(oval(14, y, 4), GOLD);
  }
}

function drawHead(brush: Brush, pose: Pose) {
  brush.solid(oval(-23, -30, 8, 10), SKIN);
  brush.solid(
    blob([
      [-28, -54],
      [4, -60],
      [36, -52],
      [38, -24],
      [28, 2],
      [0, 6],
      [-26, -6],
    ]),
    SKIN,
  );
  brush.solid(svg("M-25 -50 h12 l-3 18 l-8 4 q-5 -10 -1 -22 z"), HAIR);
  drawEyes(brush, pose, HAIR);
  drawMouth(brush, pose.mouth);
  drawMoustache(brush);
  brush.solid(oval(29, -26, 9, 8), SKIN);
  drawBowTie(brush);
  brush.turned(at(4, -59 - pose.hatLift), pose.hatTurn, () => drawHat(brush));
}

function drawMoustache(brush: Brush) {
  brush.solid(
    svg(
      "M18 -20 Q6 -24 -4 -14 Q-16 -4 -22 -14 Q-24 -22 -17 -23 Q-30 -28 -32 -14 Q-28 4 -6 0 Q10 -2 20 -11 Q30 -2 42 -5 Q56 -10 50 -24 Q42 -30 38 -21 Q46 -20 41 -14 Q32 -12 18 -20 z",
    ),
    HAIR,
  );
}

function drawBowTie(brush: Brush) {
  brush.solid(
    polygon([
      [-8, -2],
      [12, 5],
      [32, -3],
      [32, 17],
      [12, 11],
      [-8, 18],
    ]),
    RED,
  );
  brush.solid(oval(12, 8, 5, 6), RED);
}

function drawHat(brush: Brush) {
  const crown = svg("M-25 4 L-31 -62 Q3 -74 37 -62 L31 4 z");
  brush.solid(crown, SHIRT);
  brush.inside(crown, () => {
    for (const x of [-24, 2, 28]) {
      brush.flat(svg(`M${x - 6} 6 L${x - 8} -74 H${x + 8} L${x + 6} 6 z`), RED);
    }
    brush.solid(svg("M-40 -14 Q3 -4 46 -14 V6 Q3 14 -40 6 z"), BAND);
  });
  brush.outline(crown);
  brush.solid(svg("M-50 -4 Q3 12 56 -4 Q56 10 3 16 Q-50 10 -50 -4 z"), SHIRT);
}

function drawMallet(brush: Brush, hand: Point, pose: Pose) {
  drawTurnedMallet(brush, hand, pose.malletTurn);
}

export function drawTurnedMallet(brush: Brush, hand: Point, turn: number) {
  brush.turned(hand, turn, () => {
    brush.solid(svg("M-6 34 V-76 H6 V34 z"), HANDLE);
    brush.solid(svg("M-40 -118 H40 V-68 H-40 z"), RED);
    brush.solid(svg("M-12 -118 H12 V-68 H-12 z"), SHIRT);
    for (const x of [-48, 34]) {
      brush.solid(svg(`M${x} -120 q0 -4 4 -4 h6 q4 0 4 4 v54 q0 4 -4 4 h-6 q-4 0 -4 -4 z`), GOLD);
    }
  });
}

export const CARNIE_CLIPS = {
  ...PERSON_CLIPS,
  strike: (reach: number, cues: readonly Cue[]): Clip => ({
    frames: [
      { at: 200, pose: { tense: 0.6, lean: -0.12, hipY: 6 } },
      { at: 420, pose: { tense: 1, lean: 0.14, run: 1, rootX: reach * 0.2, malletTurn: -1.1 } },
      { at: 950, pose: { tense: 1, lean: 0.14, run: 1, rootX: reach * 0.96, malletTurn: -1.1 } },
      {
        at: 1240,
        ease: "snap",
        pose: {
          tense: 1,
          rootX: reach,
          rootY: -12,
          lean: -0.26,
          hipY: -4,
          handRx: -58,
          handRy: -106,
          handLx: 34,
          handLy: -106,
          malletTurn: -1.6,
          squint: 0.4,
          mouth: 0.8,
        },
      },
      {
        at: 1400,
        ease: "windup",
        pose: {
          tense: 1,
          rootX: reach,
          lean: 0.42,
          hipY: 14,
          handRx: 22,
          handRy: 14,
          handLx: 108,
          handLy: 14,
          malletTurn: 0.7,
          squint: 0.5,
          mouth: 1,
          hatLift: 16,
        },
      },
      {
        at: 1750,
        pose: {
          tense: 1,
          rootX: reach,
          lean: 0.36,
          hipY: 11,
          handRx: 20,
          handRy: 12,
          handLx: 106,
          handLy: 12,
          malletTurn: 0.65,
          mouth: 0.7,
        },
      },
      { at: 2000, pose: { tense: 1, rootX: reach * 0.94, lean: -0.08, run: 0.6 } },
      { at: 2650, pose: { tense: 0.8, rootX: reach * 0.05, lean: -0.05, run: 0.9 } },
      { at: 2850, ease: "bounce", pose: {} },
    ],
    cues,
  }),
};
