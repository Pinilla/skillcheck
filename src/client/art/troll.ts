import type { Point } from "../../game/geometry.ts";
import {
  footShadow,
  stridingFeet,
  wave,
  type Character,
  type Clip,
  type Cue,
  type Pose,
} from "./actor.ts";
import { INK, at, bendOf, blob, oval, polygon, rotated, svg, tube, type Brush } from "./brush.ts";

const SKIN = "#7fb04a";
const BELLY = "#b5d47c";
const HAIR = "#3b2a4d";
const CLOTH = "#8a5a35";
const WOOD = "#a87445";
const TUSK = "#fbf0d2";
const NAIL = "#c3cad8";
const TONGUE = "#e0647c";

const HIP = at(0, -48);
const HEAD = at(18, -154);
const STRIDE = { length: 26, lift: 20 };

export const TROLL: Character = {
  reach: { left: 115, right: 190, up: 265, down: 30 },
  rest: {
    lean: 0,
    headTurn: 0,
    footLx: -34,
    footLy: 0,
    footRx: 34,
    footRy: 0,
    handLx: -72,
    handLy: -46,
    handRx: 88,
    handRy: -46,
    clubTurn: 0.42,
    jaw: 0.12,
    belly: 0,
    hair: 0,
    glare: 0,
  },
  idle(clockMs) {
    const breath = wave(clockMs, 2900);
    return {
      hipY: breath * 2,
      lean: wave(clockMs, 5200) * 0.02,
      headTurn: wave(clockMs, 5200, 0.12) * 0.05,
      handLy: breath * 4,
      handLx: wave(clockMs, 3100) * 2,
      handRy: breath * 4,
      clubTurn: wave(clockMs, 2900, 0.1) * 0.05,
      belly: breath * 3,
      hair: wave(clockMs, 1900) * 3,
      jaw: Math.max(0, breath) * 0.08,
    };
  },
  shadow(ctx, pose) {
    const height = -pose.rootY;
    const share = Math.max(0.45, 1 - height / 320);
    footShadow(ctx, 0, 82 * share, 15 * share, 0.42 * share);
  },
  draw(brush, pose, clockMs) {
    const hip = at(HIP.x + pose.hipX, HIP.y + pose.hipY);
    const onBody = (x: number, y: number) =>
      rotated(at(x + hip.x, y + hip.y - HIP.y), hip, pose.lean);
    const feet = stridingFeet(pose, clockMs, STRIDE);
    drawArm(brush, onBody(-48, -102), at(pose.handLx, pose.handLy), -1);
    drawLeg(brush, at(hip.x - 26, hip.y), feet.left);
    drawLeg(brush, at(hip.x + 26, hip.y), feet.right);
    brush.turned(hip, pose.lean, () => {
      brush.ctx.translate(-HIP.x, -HIP.y);
      drawBody(brush, pose);
      brush.turned(HEAD, pose.headTurn, () => drawHead(brush, pose));
    });
    const hand = at(pose.handRx, pose.handRy);
    if (!pose.emptyHanded) {
      drawClub(brush, hand, pose.clubTurn);
    }
    drawArm(brush, onBody(44, -94), hand, 1);
  },
};

function drawLeg(brush: Brush, from: Point, foot: Point) {
  const ankle = at(foot.x, foot.y - 12);
  const leg = tube(from, bendOf(from, ankle, 20, -1), ankle, 38, 28);
  const sole = svg(
    `M${foot.x - 20} ${foot.y - 14} q0 -10 16 -10 q28 0 30 18 q0 6 -5 6 h-38 q-7 0 -3 -14 z`,
  );
  brush.fused([leg, sole], SKIN);
  for (const toe of [10, 18]) {
    brush.outline(svg(`M${foot.x + toe} ${foot.y - 1} q-2 -6 0 -9`), brush.line * 0.7);
  }
}

function drawArm(brush: Brush, shoulder: Point, hand: Point, side: number) {
  const arm = tube(shoulder, bendOf(shoulder, hand, 46, side), hand, 34, 26);
  brush.fused([arm, oval(hand.x, hand.y, 19, 18)], SKIN);
  for (const knuckle of [-6, 2, 10]) {
    brush.outline(svg(`M${hand.x + knuckle} ${hand.y + 15} q-3 -5 -1 -10`), brush.line * 0.7);
  }
}

function drawClub(brush: Brush, hand: Point, turn: number) {
  brush.turned(hand, turn, () => {
    brush.solid(
      svg("M-6 24 L-7 -20 Q-24 -60 -20 -92 Q-14 -112 4 -110 Q24 -108 24 -86 Q24 -56 8 -20 L7 24 z"),
      WOOD,
    );
    brush.outline(svg("M-6 -44 q6 -14 2 -28 M10 -58 q4 -12 1 -24"), brush.line * 0.7);
    for (const [x, y, angle] of [
      [-20, -86, Math.PI],
      [-17, -62, Math.PI + 0.1],
      [24, -90, 0],
      [18, -64, 0.1],
      [3, -110, -Math.PI / 2],
    ] as const) {
      brush.turned(at(x, y), angle, () => {
        brush.solid(
          polygon([
            [-3, -6],
            [14, 0],
            [-3, 6],
          ]),
          NAIL,
        );
      });
    }
  });
}

function drawBody(brush: Brush, pose: Pose) {
  const body = blob([
    [-40, -150],
    [30, -156],
    [66, -120],
    [78 + pose.belly, -62],
    [56, -20],
    [-50, -20],
    [-74 - pose.belly * 0.5, -66],
    [-66, -118],
  ]);
  brush.solid(body, SKIN);
  brush.inside(body, () => {
    brush.flat(oval(26 + pose.belly * 0.4, -68, 44, 46), BELLY);
  });
  brush.outline(svg("M24 -52 q4 5 8 0"), brush.line * 0.8);
  brush.outline(body);
  brush.solid(
    svg("M-66 -46 Q4 -24 72 -44 L68 -26 L54 -6 L40 -22 L22 0 L4 -20 L-16 0 L-32 -20 L-50 -6 z"),
    CLOTH,
  );
}

function drawHead(brush: Brush, pose: Pose) {
  brush.solid(
    svg(
      `M-22 -30 q-16 -16 ${-20 - pose.hair} -34 q14 4 20 12 q-4 -18 ${2 - pose.hair} -32 q12 10 16 24 q4 -16 ${16 - pose.hair} -22 q4 14 0 30 z`,
    ),
    HAIR,
  );
  brush.solid(
    polygon([
      [-26, -4],
      [-62, -26],
      [-34, 16],
    ]),
    SKIN,
  );
  drawJaw(brush, pose);
  brush.solid(
    blob([
      [-34, -34],
      [8, -46],
      [46, -36],
      [54, -8],
      [46, 14],
      [4, 18],
      [-34, 14],
      [-40, -10],
    ]),
    SKIN,
  );
  drawEyes(brush, pose);
  brush.solid(
    blob([
      [28, -16],
      [46, -20],
      [66, -2],
      [58, 14],
      [38, 12],
    ]),
    SKIN,
  );
}

function drawJaw(brush: Brush, pose: Pose) {
  brush.turned(at(-14, 8), pose.jaw, () => {
    const jaw = blob([
      [-22, -6],
      [20, 0],
      [66, -8],
      [72, 14],
      [50, 32],
      [6, 32],
      [-22, 18],
    ]);
    brush.solid(jaw, SKIN);
    const mouth = svg("M-8 -2 Q28 8 62 -4 Q58 16 26 18 Q0 16 -8 -2 z");
    brush.flat(mouth, INK);
    brush.inside(mouth, () => brush.flat(oval(26, 18, 22, 9), TONGUE));
    brush.solid(svg("M4 4 q0 -20 9 -24 q8 8 6 25 z"), TUSK);
    brush.solid(svg("M46 3 q2 -18 11 -22 q6 9 2 21 z"), TUSK);
  });
}

function drawEyes(brush: Brush, pose: Pose) {
  const open = Math.max(0.08, 1 - pose.blink);
  for (const [x, radius] of [
    [4, 9],
    [28, 8],
  ] as const) {
    const eye = oval(x, -18, radius, 9 * open);
    brush.flat(eye, "#ffe9a3");
    brush.inside(eye, () => brush.flat(oval(x + 3, -17, 3.5), INK));
    brush.outline(eye, brush.line * 0.7);
  }
  const drop = pose.glare * 6;
  brush.solid(
    svg(
      `M-10 ${-32 + drop * 0.2} Q16 ${-22 + drop} 42 ${-32 + drop * 0.2} L42 -40 Q14 -38 -10 -42 z`,
    ),
    SKIN,
  );
}

export const TROLL_CLIPS = {
  swat: (): Clip => ({
    frames: [
      {
        at: 60,
        ease: "snap",
        pose: { tense: 1, lean: -0.1, handRy: -90, clubTurn: -0.7, glare: 1 },
      },
      {
        at: 150,
        ease: "windup",
        pose: { tense: 1, lean: 0.16, handRx: 26, clubTurn: 0.9, jaw: 0.4 },
      },
      { at: 420, pose: {} },
    ],
  }),
  pound: (cues: readonly Cue[]): Clip => ({
    frames: [
      {
        at: 70,
        ease: "snap",
        pose: {
          tense: 1,
          lean: -0.2,
          rootY: -26,
          handRx: -50,
          handRy: -150,
          handLx: 70,
          handLy: -146,
          clubTurn: -1.2,
          glare: 1,
          jaw: 0.6,
        },
      },
      {
        at: 155,
        ease: "windup",
        pose: {
          tense: 1,
          lean: 0.3,
          rootX: 34,
          hipY: 12,
          handRx: 26,
          handRy: -20,
          handLx: 150,
          handLy: -14,
          clubTurn: 0.95,
          glare: 1,
          jaw: 0.5,
        },
      },
      { at: 300, pose: { tense: 1, lean: 0.24, rootX: 30, handRx: 20, clubTurn: 0.8, glare: 1 } },
      { at: 520, pose: {} },
    ],
    cues,
  }),
  smash: (reach: number, cues: readonly Cue[]): Clip => ({
    frames: [
      { at: 220, pose: { tense: 0.6, lean: -0.12, hipY: 10, glare: 1, handRx: -10, jaw: 0.1 } },
      { at: 380, pose: { tense: 1, lean: 0.18, run: 1, rootX: reach * 0.15, glare: 1, jaw: 0.4 } },
      { at: 860, pose: { tense: 1, lean: 0.2, run: 1, rootX: reach * 0.72, glare: 1, jaw: 0.5 } },
      {
        at: 1120,
        ease: "snap",
        pose: {
          tense: 1,
          lean: -0.3,
          rootX: reach * 0.9,
          rootY: -96,
          footLy: -22,
          footLx: 12,
          footRy: -30,
          handRx: -58,
          handRy: -166,
          handLx: 76,
          handLy: -160,
          clubTurn: -1.3,
          glare: 1,
          jaw: 0.7,
          hair: 8,
        },
      },
      {
        at: 1290,
        ease: "windup",
        pose: {
          tense: 1,
          lean: 0.42,
          rootX: reach,
          hipY: 16,
          handRx: 26,
          handRy: -16,
          handLx: 156,
          handLy: -8,
          clubTurn: 1.05,
          glare: 1,
          jaw: 0.6,
          hair: -12,
        },
      },
      {
        at: 1560,
        pose: {
          tense: 1,
          lean: 0.36,
          rootX: reach,
          hipY: 13,
          handRx: 22,
          handRy: -14,
          handLx: 152,
          handLy: -6,
          clubTurn: 0.95,
          glare: 1,
          jaw: 0.3,
        },
      },
      { at: 1800, pose: { tense: 1, rootX: reach * 0.92, lean: -0.05, run: 0.6 } },
      { at: 2450, pose: { tense: 0.8, rootX: reach * 0.06, lean: -0.05, run: 0.8 } },
      { at: 2650, ease: "bounce", pose: {} },
    ],
    cues,
  }),
  hurt: (): Clip => ({
    frames: [
      {
        at: 90,
        ease: "snap",
        pose: {
          tense: 1,
          rootX: -20,
          lean: -0.3,
          headTurn: -0.25,
          jaw: 0.5,
          handLx: -26,
          handLy: -50,
          handRx: 16,
          handRy: -30,
          belly: 10,
          hair: 12,
        },
      },
      { at: 340, pose: { tense: 1, rootX: -30, lean: -0.12, belly: -8, jaw: 0.3, glare: 1 } },
      { at: 640, ease: "bounce", pose: { tense: 0.5, rootX: -24, glare: 1 } },
      { at: 980, pose: {} },
    ],
  }),
};
