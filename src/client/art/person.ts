import type { Point } from "../../game/geometry.ts";
import {
  footShadow,
  stridingFeet,
  wave,
  type Character,
  type Clip,
  type Pose,
  type PoseChange,
} from "./actor.ts";
import { INK, at, bendOf, oval, rotated, svg, tube, type Brush } from "./brush.ts";

type Build = {
  hip: Point;
  neck: Point;
  shoulder: Point;
  legGap: number;
  legWidth: number;
  armLength: number;
  armWidth: number;
};

type PersonColors = { sleeves: string; hands: string; trousers: string; shoes: string };

type PersonOptions = {
  build?: Partial<Build>;
  colors: PersonColors;
  rest?: PoseChange;
  idle?: PoseChange;
  drawTorso(brush: Brush, pose: Pose): void;
  drawHead(brush: Brush, pose: Pose): void;
  drawHeld(brush: Brush, hand: Point, pose: Pose): void;
  holdsWithBothHands?: boolean;
};

const REST: PoseChange = {
  footLx: -20,
  footRx: 22,
  handLx: -34,
  handLy: -66,
  handRx: 38,
  handRy: -64,
};
const BUILD: Build = {
  hip: at(0, -64),
  neck: at(2, -120),
  shoulder: at(18, -108),
  legGap: 9,
  legWidth: 19,
  armLength: 27,
  armWidth: 20,
};
const REACH = { left: 125, right: 210, up: 310, down: 20 };
const STRIDE = { length: 20, lift: 16 };

export function createPerson({
  build = {},
  colors,
  rest = {},
  idle = {},
  drawTorso,
  drawHead,
  drawHeld,
  holdsWithBothHands = false,
}: PersonOptions): Character {
  const body = { ...BUILD, ...build };

  function drawStanding(brush: Brush, pose: Pose, clockMs: number) {
    const hip = at(body.hip.x + pose.hipX, body.hip.y + pose.hipY);
    const shoulderAt = (side: number) =>
      rotated(
        at(body.shoulder.x * side + hip.x, body.shoulder.y + hip.y - body.hip.y),
        hip,
        pose.lean,
      );
    const leftHand = at(pose.handLx, pose.handLy);
    const rightHand = at(pose.handRx, pose.handRy);
    const drawLeftArm = () => drawArm(brush, shoulderAt(-1), leftHand, -1, body, colors);
    const feet = stridingFeet(pose, clockMs, STRIDE);
    if (!holdsWithBothHands) {
      drawLeftArm();
    }
    drawLeg(brush, at(hip.x - body.legGap, hip.y + 4), feet.left, body, colors);
    drawLeg(brush, at(hip.x + body.legGap, hip.y + 4), feet.right, body, colors);
    brush.turned(hip, pose.lean, () => {
      brush.ctx.translate(-body.hip.x, -body.hip.y);
      drawTorso(brush, pose);
      brush.turned(body.neck, pose.headTurn, () => drawHead(brush, pose));
    });
    if (!pose.emptyHanded) {
      drawHeld(brush, rightHand, pose);
    }
    drawArm(brush, shoulderAt(1), rightHand, 1, body, colors);
    if (holdsWithBothHands) {
      drawLeftArm();
    }
  }

  return {
    reach: REACH,
    rest: { ...REST, ...rest },
    idle: (clockMs) => ({ ...breathing(clockMs), ...idle }),
    shadow(ctx, { fallen, rootY }) {
      const strength = Math.max(0.12, 0.42 + rootY / 300);
      footShadow(ctx, 2 - fallen * 40, 30 + body.shoulder.x + fallen * 45, 11, strength);
    },
    draw(brush, pose, clockMs) {
      const { fallen } = pose;
      brush.turned(at(fallen * 60, -fallen * 24), -fallen * 1.45, () =>
        drawStanding(brush, pose, clockMs),
      );
    },
  };
}

function breathing(clockMs: number): PoseChange {
  const breath = wave(clockMs, 2400);
  return {
    hipY: breath * 1.6,
    lean: wave(clockMs, 4800) * 0.025,
    headTurn: wave(clockMs, 4800, 0.1) * 0.05,
    handLy: breath * 2.5,
    handRy: breath * 2.5,
    handRx: wave(clockMs, 1700) * 1.5,
    tails: wave(clockMs, 2900) * 5,
  };
}

function drawLeg(
  brush: Brush,
  from: Point,
  foot: Point,
  { legWidth }: Build,
  { trousers, shoes }: PersonColors,
) {
  const ankle = at(foot.x - 3, foot.y - 16);
  brush.solid(tube(from, bendOf(from, ankle, 27, -1), ankle, legWidth, legWidth - 4), trousers);
  brush.solid(
    svg(`M${foot.x - 13} ${foot.y - 24} h19 q2 9 13 12 q9 3 7 12 h-38 q-4 -12 -1 -24 z`),
    shoes,
  );
}

function drawArm(
  brush: Brush,
  shoulder: Point,
  hand: Point,
  side: number,
  { armLength, armWidth }: Build,
  { sleeves, hands }: PersonColors,
) {
  const elbow = bendOf(shoulder, hand, armLength, side);
  brush.solid(tube(shoulder, elbow, hand, armWidth, armWidth - 4), sleeves);
  brush.solid(oval(hand.x, hand.y, 9.5), hands);
}

export function drawEyes(brush: Brush, pose: Pose, browColor: string) {
  const open = Math.max(0.08, 1 - pose.squint - pose.blink);
  for (const [x, radius] of [
    [5, 9],
    [23, 8],
  ] as const) {
    const eye = oval(x, -35, radius, 10 * open);
    brush.flat(eye, "#ffffff");
    brush.inside(eye, () => brush.flat(oval(x + 3, -35, 3.8, 5), INK));
    brush.outline(eye, brush.line * 0.7);
  }
  drawBrows(brush, pose.squint, browColor);
}

function drawBrows({ ctx, line }: Brush, squint: number, color: string) {
  ctx.lineWidth = line * 1.5;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, -47 + squint * 5);
  ctx.lineTo(13, -44 + squint * 8);
  ctx.moveTo(18, -44 + squint * 8);
  ctx.lineTo(32, -48 + squint * 5);
  ctx.stroke();
}

export function drawMouth(brush: Brush, open: number) {
  if (open > 0.05) {
    brush.flat(oval(15, -8, 8, 7 * open), INK);
  }
}

export function drawSmile(brush: Brush, open: number) {
  if (open > 0.05) {
    const mouth = svg(
      `M3 -17 Q16 -13 29 -18 Q27 ${-12 + open * 12} 15 ${-11 + open * 12} Q5 -8 3 -17 z`,
    );
    brush.solid(mouth, "#7a2340");
    return;
  }
  brush.outline(svg("M4 -16 Q16 -6 28 -17"), brush.line * 0.8);
}

const FLAT_ON_BACK = {
  tense: 1,
  fallen: 1,
  squint: 0.65,
  handLx: 26,
  handRx: 10,
  handRy: -30,
  footRx: 16,
};

export const PERSON_CLIPS = {
  cheer: (): Clip => ({
    frames: [
      { at: 120, pose: { tense: 0.5, hipY: 8 } },
      { at: 300, ease: "snap", pose: { tense: 0.5, rootY: -26, handLy: -34, mouth: 0.8 } },
      { at: 480, ease: "windup", pose: { tense: 0.5, hipY: 6, mouth: 0.6 } },
      { at: 700, ease: "bounce", pose: {} },
    ],
  }),
  hurt: (): Clip => ({
    frames: [
      {
        at: 90,
        ease: "snap",
        pose: {
          tense: 1,
          rootX: -26,
          lean: -0.42,
          headTurn: 0.25,
          squint: -0.35,
          mouth: 1,
          hatLift: 26,
          hatTurn: -0.4,
          handLx: -26,
          handLy: -40,
          handRx: 14,
          handRy: -46,
          footRx: 14,
          footRy: -14,
          tails: -20,
        },
      },
      {
        at: 330,
        pose: { tense: 1, rootX: -40, lean: -0.2, squint: -0.2, mouth: 0.8, hatLift: 10 },
      },
      { at: 620, ease: "bounce", pose: { tense: 0.6, rootX: -34, lean: 0.12, squint: 0.4 } },
      { at: 1000, pose: {} },
    ],
  }),
  fall: (): Clip => ({
    holds: true,
    frames: [
      {
        at: 160,
        ease: "snap",
        pose: {
          tense: 1,
          rootY: -34,
          lean: -0.3,
          mouth: 1,
          squint: -0.35,
          hatLift: 40,
          fallen: 0.3,
        },
      },
      {
        at: 520,
        ease: "windup",
        pose: { ...FLAT_ON_BACK, mouth: 0.7, hatLift: 26, hatTurn: -0.5 },
      },
      {
        at: 640,
        pose: { ...FLAT_ON_BACK, fallen: 0.96, mouth: 0.6, hatLift: 34, hatTurn: -0.7 },
      },
      { at: 760, pose: { ...FLAT_ON_BACK, mouth: 0.5, hatLift: 26, hatTurn: -0.6 } },
    ],
  }),
  rise: (): Clip => ({
    frames: [
      { at: 1, pose: { tense: 1, fallen: 1, squint: 0.65, hatLift: 26 } },
      { at: 450, pose: { tense: 1, fallen: 0.25, hipY: 18, squint: 0.2, lean: 0.3 } },
      { at: 800, ease: "bounce", pose: {} },
    ],
  }),
};
