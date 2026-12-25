import { footShadow, wave } from "./actor.js";
import { INK, at, bendOf, blob, oval, rotated, svg, tube } from "./brush.js";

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

const HIP = at(0, -64);
const NECK = at(2, -120);

export const GUNSLINGER = {
  rest: {
    lean: 0,
    headTurn: 0,
    footLx: -20,
    footLy: 0,
    footRx: 22,
    footRy: 0,
    handLx: -34,
    handLy: -66,
    handRx: 38,
    handRy: -64,
    gunTurn: 1.35,
    hatLift: 0,
    hatTurn: 0,
    tails: 0,
    squint: 0.12,
    mouth: 0,
    spin: 0,
  },
  idle(clockMs) {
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
  },
  shadow(ctx, pose) {
    const height = -(pose.rootY ?? 0);
    const strength = Math.max(0.12, 0.42 - height / 300);
    footShadow(ctx, 2 + (pose.fallen ?? 0) * -40, 48 + (pose.fallen ?? 0) * 45, 11, strength);
  },
  draw(brush, pose) {
    const { ctx } = brush;
    const fallen = pose.fallen ?? 0;
    ctx.save();
    ctx.translate(fallen * 60, -fallen * 24);
    ctx.rotate(-fallen * 1.45);
    drawGunslinger(brush, pose);
    ctx.restore();
  },
};

function drawGunslinger(brush, pose) {
  const hip = at(HIP.x + (pose.hipX ?? 0), HIP.y + (pose.hipY ?? 0));
  const onTorso = (x, y) => rotated(at(x + hip.x, y + hip.y - HIP.y), hip, pose.lean);
  drawArm(brush, onTorso(-18, -108), at(pose.handLx, pose.handLy), -1);
  drawLeg(brush, at(hip.x - 9, hip.y + 4), at(pose.footLx, pose.footLy));
  drawLeg(brush, at(hip.x + 9, hip.y + 4), at(pose.footRx, pose.footRy));
  brush.turned(hip, pose.lean, () => {
    brush.ctx.translate(-HIP.x, -HIP.y);
    drawTorso(brush, pose);
    brush.turned(NECK, pose.headTurn, () => drawHead(brush, pose));
  });
  const hand = at(pose.handRx, pose.handRy);
  drawGun(brush, hand, pose);
  drawArm(brush, onTorso(18, -108), hand, 1);
}

function drawLeg(brush, from, foot) {
  const ankle = at(foot.x - 3, foot.y - 16);
  brush.solid(tube(from, bendOf(from, ankle, 27, -1), ankle, 19, 15), TROUSERS);
  brush.solid(
    svg(`M${foot.x - 13} ${foot.y - 24} h19 q2 9 13 12 q9 3 7 12 h-38 q-4 -12 -1 -24 z`),
    BOOTS,
  );
}

function drawArm(brush, shoulder, hand, side) {
  brush.solid(tube(shoulder, bendOf(shoulder, hand, 27, side), hand, 20, 16), COAT);
  brush.solid(oval(hand.x, hand.y, 9.5), SKIN);
}

function drawGun(brush, hand, pose) {
  brush.turned(hand, pose.gunTurn + pose.spin, () => {
    brush.solid(svg("M-4 -4 l-9 17 h11 l8 -14 z"), HAIR);
    brush.solid(svg("M-6 -13 h38 v9 h-24 l-4 5 h-10 z"), STEEL);
    brush.solid(oval(8, -7, 7, 6), STEEL);
  });
}

function drawTorso(brush, pose) {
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

function drawHead(brush, pose) {
  const { ctx } = brush;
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
  drawEyes(brush, pose);
  brush.solid(svg("M24 -34 q18 8 9 14 q-7 4 -13 -1 z"), SKIN);
  drawMouth(ctx, pose.mouth);
  brush.solid(
    svg(
      "M20 -21 q-14 -5 -22 7 q-5 6 -11 3 q5 11 16 7 q9 -1 17 -8 q8 6 15 3 q7 -4 5 -9 q-9 3 -20 -3 z",
    ),
    HAIR,
  );
  brush.turned(at(3, -58 - pose.hatLift), pose.hatTurn, () => drawHat(brush));
}

function drawEyes(brush, pose) {
  const { ctx } = brush;
  const open = Math.max(0.08, 1 - pose.squint - (pose.blink ?? 0));
  for (const [x, radius] of [
    [5, 9],
    [23, 8],
  ]) {
    const eye = oval(x, -35, radius, 10 * open);
    brush.flat(eye, "#ffffff");
    brush.inside(eye, () => brush.flat(oval(x + 3, -35, 3.8, 5), INK));
    brush.outline(eye, brush.line * 0.7);
  }
  ctx.save();
  ctx.lineWidth = brush.line * 1.5;
  ctx.strokeStyle = HAIR;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, -47 + pose.squint * 5);
  ctx.lineTo(13, -44 + pose.squint * 8);
  ctx.moveTo(18, -44 + pose.squint * 8);
  ctx.lineTo(32, -48 + pose.squint * 5);
  ctx.stroke();
  ctx.restore();
}

function drawMouth(ctx, open) {
  if (open <= 0.05) {
    return;
  }
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(15, -8, 8, 7 * open, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawHat(brush) {
  brush.solid(svg("M-25 2 Q-27 -32 -19 -40 Q-8 -46 3 -36 Q15 -47 25 -39 Q32 -30 30 2 z"), HAT);
  brush.solid(svg("M-26 3 L-26 -9 Q3 0 31 -9 L31 3 z"), BAND);
  brush.solid(svg("M-66 -12 Q-42 2 3 -2 Q46 2 72 -14 Q60 14 3 13 Q-54 14 -66 -12 z"), HAT);
}

export const GUNSLINGER_CLIPS = {
  shoot: (cues) => ({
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
  hurt: () => ({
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
  fall: () => ({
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
        pose: {
          tense: 1,
          fallen: 1,
          mouth: 0.7,
          squint: 0.65,
          hatLift: 26,
          hatTurn: -0.5,
          handLx: 26,
          handRx: 10,
          handRy: -30,
          footRx: 16,
        },
      },
      {
        at: 640,
        pose: {
          tense: 1,
          fallen: 0.96,
          mouth: 0.6,
          squint: 0.65,
          hatLift: 34,
          hatTurn: -0.7,
          handLx: 26,
          handRx: 10,
          handRy: -30,
          footRx: 16,
        },
      },
      {
        at: 760,
        pose: {
          tense: 1,
          fallen: 1,
          mouth: 0.5,
          squint: 0.65,
          hatLift: 26,
          hatTurn: -0.6,
          handLx: 26,
          handRx: 10,
          handRy: -30,
          footRx: 16,
        },
      },
    ],
  }),
  rise: () => ({
    frames: [
      { at: 1, pose: { tense: 1, fallen: 1, squint: 0.65, hatLift: 26 } },
      { at: 450, pose: { tense: 1, fallen: 0.25, hipY: 18, squint: 0.2, lean: 0.3 } },
      { at: 800, ease: "bounce", pose: {} },
    ],
  }),
};
