import { footShadow, wave } from "./actor.js";
import { INK, at, bendOf, blob, curvePoint, oval, polygon, rotated, svg, tube } from "./brush.js";

const CALM = { hide: "#58a846", belly: "#f4dc8a", wing: "#e58f2e", eye: "#ffe067" };
const ENRAGED = { hide: "#d63a31", belly: "#f7bf6b", wing: "#7a2b52", eye: "#fff3a0" };
const HORN = "#f7ead0";
const TOOTH = "#fffaf0";
const MOUTH = "#4a1030";
const TONGUE = "#e86a86";

const HIP = at(20, -70);
const SHOULDER = at(-48, -178);
const NECK_ROOT = at(-14, -216);

export function dragonColors(enraged) {
  return enraged ? ENRAGED : CALM;
}

export function createDragon(enragedFromStart = false) {
  let colors = dragonColors(enragedFromStart);
  return {
    setEnraged(enraged) {
      colors = dragonColors(enraged);
    },
    rest: {
      lean: 0,
      headX: -84,
      headY: -306,
      headTurn: 0,
      jaw: 0.1,
      wing: 0,
      tail: 0,
      handLx: -112,
      handLy: -136,
      handRx: -88,
      handRy: -124,
      belly: 0,
      brow: 0,
      footLy: 0,
      footRy: 0,
    },
    idle(clockMs) {
      const breath = wave(clockMs, 3400);
      return {
        hipY: breath * 3,
        belly: breath * 4,
        headY: wave(clockMs, 3400, -0.12) * 7,
        headX: wave(clockMs, 6100) * 6,
        headTurn: wave(clockMs, 6100, 0.2) * 0.05,
        jaw: Math.max(0, wave(clockMs, 3400, 0.3)) * 0.1,
        wing: wave(clockMs, 3400, 0.05) * 0.1,
        tail: wave(clockMs, 4300),
        handLy: breath * 3,
        handRy: wave(clockMs, 3400, -0.1) * 3,
      };
    },
    shadow(ctx, pose) {
      footShadow(ctx, 70, 230, 19, 0.24);
      footShadow(ctx, 5 + pose.lean * 60, 120, 19, 0.36);
    },
    draw(brush, pose) {
      const hip = at(HIP.x, HIP.y + (pose.hipY ?? 0));
      const onBody = (point) => rotated(at(point.x, point.y + (pose.hipY ?? 0)), hip, pose.lean);
      const shoulder = onBody(SHOULDER);
      drawWing(brush, onBody(at(40, -212)), pose.wing + 0.3, 0.84, colors);
      if (!pose.tailElsewhere) {
        drawTail(brush, pose, colors);
      }
      drawLeg(brush, at(-22, -62), at(-50, pose.footLy), 0.86, colors);
      drawArm(brush, at(shoulder.x - 8, shoulder.y), at(pose.handLx, pose.handLy), colors);
      drawSpikes(brush, onBody, pose);
      drawBody(brush, hip, pose, onBody(NECK_ROOT), colors);
      drawLeg(brush, at(44, -66), at(30, pose.footRy), 1, colors);
      drawArm(brush, at(shoulder.x + 22, shoulder.y + 8), at(pose.handRx, pose.handRy), colors);
      drawWing(brush, onBody(at(56, -196)), pose.wing, 1, colors);
      brush.turned(at(pose.headX, pose.headY), pose.headTurn, () => drawHead(brush, pose, colors));
    },
  };
}

function neckCurve(root, pose) {
  const head = at(pose.headX + 12, pose.headY + 6);
  const bend = at(root.x + 6 + (head.x - root.x) * 0.1, head.y + 30);
  return { root, bend, head };
}

function drawBody(brush, hip, pose, neckRoot, colors) {
  const { root, bend, head } = neckCurve(neckRoot, pose);
  const neck = tube(root, bend, head, 92, 50);
  const body = blob(
    [
      [-52, -236],
      [30, -240],
      [84, -186],
      [112, -96],
      [76, -22],
      [-38, -18],
      [-86 - pose.belly, -84],
      [-82 - pose.belly * 0.5, -170],
    ].map(([x, y]) => onHip(x, y, hip, pose.lean)),
  );
  brush.fused([neck, body], colors.hide);
  brush.inside(body, () => {
    brush.turned(hip, pose.lean, () => {
      brush.ctx.translate(-HIP.x, -HIP.y);
      drawBelly(brush, pose, colors);
    });
  });
  const throat = tube(
    at(root.x - 40, root.y + 14),
    at(bend.x - 32, bend.y + 4),
    at(head.x - 24, head.y + 14),
    44,
    28,
  );
  brush.inside(neck, () => brush.flat(throat, colors.belly));
}

function onHip(x, y, hip, lean) {
  const point = rotated(at(x + hip.x - HIP.x, y + hip.y - HIP.y), hip, lean);
  return [point.x, point.y];
}

function drawBelly(brush, pose, colors) {
  const belly = blob([
    [-100, -270],
    [-26, -250],
    [2 - pose.belly, -130],
    [-12, -40],
    [-50, -10],
    [-110, -40],
    [-116, -150],
  ]);
  brush.shaded(belly, colors.belly);
  brush.inside(belly, () => {
    for (const y of [-190, -160, -130, -100, -70, -42]) {
      brush.outline(svg(`M-120 ${y} Q-50 ${y + 18} 10 ${y - 4}`), brush.line * 0.6);
    }
  });
  brush.outline(belly, brush.line * 0.8);
}

function drawLeg(brush, haunch, foot, size, colors) {
  const thigh = oval(haunch.x, haunch.y + 4, 50 * size, 54 * size);
  const sole = blob([
    [foot.x - 52 * size, foot.y - 26],
    [foot.x + 26 * size, foot.y - 34],
    [foot.x + 40 * size, foot.y - 2],
    [foot.x - 58 * size, foot.y],
  ]);
  brush.fused([thigh, sole], colors.hide);
  for (const claw of [-52, -34, -16]) {
    const x = foot.x + claw * size;
    brush.solid(svg(`M${x - 7} ${foot.y - 8} q-9 2 -11 11 q14 2 20 -2 z`), HORN);
  }
}

function drawArm(brush, shoulder, hand, colors) {
  for (const angle of [-0.55, 0, 0.55]) {
    const tip = rotated(at(hand.x - 27, hand.y + 5), hand, angle);
    const base = rotated(at(hand.x - 8, hand.y), hand, angle);
    const wide = rotated(at(hand.x - 10, hand.y - 8), hand, angle);
    const narrow = rotated(at(hand.x - 10, hand.y + 8), hand, angle);
    brush.solid(
      polygon([
        [base.x, base.y],
        [wide.x, wide.y],
        [tip.x, tip.y],
        [narrow.x, narrow.y],
      ]),
      HORN,
    );
  }
  const arm = tube(shoulder, bendOf(shoulder, hand, 48, -1), hand, 38, 24);
  brush.fused([arm, oval(hand.x, hand.y, 15)], colors.hide);
}

function drawTail(brush, pose, colors) {
  const swing = pose.tail * 16;
  const middle = at(176, -34 - swing * 0.4);
  const tip = at(276 + swing * 0.4, -112 - swing * 1.4);
  const angle = Math.atan2(tip.y - middle.y, tip.x - middle.x);
  brush.turned(tip, angle, () => {
    brush.solid(svg("M-12 -8 Q10 -34 44 0 Q10 34 -12 8 Q0 0 -12 -8 z"), colors.wing);
  });
  brush.fused(
    [
      tube(at(70, -76), at(120, -18), middle, 92, 44),
      tube(middle, at(232, -46 - swing * 0.5), tip, 44, 15),
    ],
    colors.hide,
  );
  for (const [share, size] of [
    [0.05, 16],
    [0.4, 13],
    [0.72, 10],
  ]) {
    const spot = curvePoint(middle, at(232, -46 - swing * 0.5), tip, share);
    const lift = 22 - share * 14;
    brush.solid(
      polygon([
        [spot.x - size, spot.y - lift],
        [spot.x + 4, spot.y - lift - size * 1.5],
        [spot.x + size, spot.y - lift - 3],
      ]),
      colors.wing,
    );
  }
}

function drawSpikes(brush, onBody, pose) {
  const { root, bend, head } = neckCurve(onBody(NECK_ROOT), pose);
  for (const share of [0.92, 0.72, 0.5, 0.28]) {
    const spot = curvePoint(root, bend, head, share);
    const half = 42 - share * 17;
    brush.solid(
      polygon([
        [spot.x + half - 12, spot.y - 16],
        [spot.x + half + 22, spot.y - 8],
        [spot.x + half - 8, spot.y + 14],
      ]),
      HORN,
    );
  }
}

function drawWing(brush, root, flap, size, colors) {
  brush.turned(root, flap * -0.9, () => {
    brush.ctx.scale(size, size * (1 + flap * 0.25));
    const membrane = svg(
      "M0 6 L58 -112 Q120 -128 196 -96 Q168 -76 170 -44 Q142 -52 128 -14 Q104 -30 84 8 Q56 -8 34 26 z",
    );
    brush.solid(membrane, colors.wing);
    brush.inside(membrane, () => {
      brush.outline(svg("M58 -112 Q120 -92 170 -44"), brush.line * 0.8);
      brush.outline(svg("M58 -112 Q104 -70 128 -14"), brush.line * 0.8);
      brush.outline(svg("M58 -112 Q80 -50 84 8"), brush.line * 0.8);
    });
    const arm = tube(at(0, 6), at(20, -60), at(58, -112), 26, 15);
    const finger = tube(at(58, -112), at(120, -128), at(192, -97), 13, 6);
    brush.fused([arm, finger], colors.hide);
    brush.solid(svg("M50 -114 q-8 -18 2 -30 q12 10 12 28 z"), HORN);
  });
}

function drawHead(brush, pose, colors) {
  brush.solid(svg("M22 -40 Q50 -58 60 -98 Q22 -92 2 -56 z"), HORN);
  drawLowerJaw(brush, pose, colors);
  const skull = blob([
    [34, -8],
    [32, -46],
    [2, -66],
    [-38, -56],
    [-62, -38],
    [-112, -40],
    [-136, -22],
    [-130, 4],
    [-70, 6],
    [-10, 16],
    [24, 18],
  ]);
  drawUpperTeeth(brush);
  brush.solid(skull, colors.hide);
  brush.solid(svg("M2 -48 Q34 -70 34 -112 Q-4 -98 -20 -60 z"), HORN);
  drawEye(brush, pose, colors);
  brush.flat(oval(-120, -23, 5, 3.6, -0.5), INK);
  brush.outline(svg("M-128 0 Q-70 4 -22 6 Q-6 4 0 -8"), brush.line * 0.8);
  brush.solid(
    polygon([
      [26, -22],
      [66, -30],
      [46, -8],
      [62, 10],
      [24, 8],
    ]),
    colors.wing,
  );
}

function drawLowerJaw(brush, pose, colors) {
  const hinge = at(4, 4);
  brush.flat(openMouth(hinge, pose.jaw), MOUTH);
  brush.turned(hinge, -pose.jaw, () => {
    brush.solid(
      blob([
        [16, -8],
        [-20, 0],
        [-80, 2],
        [-122, -4],
        [-120, 18],
        [-70, 30],
        [-10, 28],
        [22, 14],
      ]),
      colors.hide,
    );
    brush.solid(svg("M-26 2 Q-60 -14 -96 -2 Q-78 8 -26 8 z"), TONGUE);
    for (const x of [-112, -92, -72]) {
      brush.solid(
        polygon([
          [x - 7, 3],
          [x - 1, -13],
          [x + 7, 4],
        ]),
        TOOTH,
      );
    }
  });
}

function openMouth(hinge, jaw) {
  const lower = rotated(at(hinge.x - 92, hinge.y + 8), hinge, -jaw);
  return svg(
    `M${hinge.x + 6} ${hinge.y - 6} L-92 0 Q-34 ${hinge.y + jaw * 24} ${lower.x} ${lower.y} L${hinge.x + 6} ${hinge.y + 14} z`,
  );
}

function drawUpperTeeth(brush) {
  for (const [x, length] of [
    [-122, 18],
    [-102, 13],
    [-82, 15],
    [-60, 12],
    [-40, 10],
  ]) {
    brush.solid(
      polygon([
        [x - 7, -2],
        [x + 1, length],
        [x + 8, -1],
      ]),
      TOOTH,
    );
  }
}

function drawEye(brush, pose, colors) {
  const open = Math.max(0.06, 1 - (pose.blink ?? 0));
  const eye = oval(-34, -36, 16, 15 * open, -0.1);
  brush.flat(eye, colors.eye);
  brush.inside(eye, () => brush.flat(oval(-39, -35, 3.6, 11), INK));
  brush.outline(eye, brush.line * 0.8);
  const drop = pose.brow * 9;
  brush.solid(
    svg(`M-60 ${-46 + drop} Q-36 ${-56 + drop * 0.6} -8 -58 L-12 -68 Q-42 -70 -62 ${-56 + drop} z`),
    colors.hide,
  );
}

export const DRAGON_CLIPS = {
  bite: (reach, cues) => ({
    frames: [
      {
        at: 520,
        pose: {
          tense: 1,
          lean: 0.12,
          headX: 66,
          headY: 4,
          headTurn: 0.22,
          jaw: 0.3,
          brow: 1,
          wing: 0.6,
          handLx: 20,
          handRx: 24,
        },
      },
      {
        at: 760,
        pose: {
          tense: 1,
          lean: 0.14,
          headX: 74,
          headY: 2,
          headTurn: 0.26,
          jaw: 0.62,
          brow: 1,
          wing: 0.7,
          handLx: 20,
          handRx: 24,
        },
      },
      {
        at: 920,
        ease: "windup",
        pose: {
          tense: 1,
          rootX: reach,
          lean: -0.2,
          headX: -120,
          headY: 190,
          headTurn: -0.1,
          jaw: 0.75,
          brow: 1,
          wing: -0.3,
          handLx: -10,
          handLy: 30,
          handRx: -8,
          handRy: 34,
          tail: 1.6,
        },
      },
      {
        at: 970,
        ease: "snap",
        pose: {
          tense: 1,
          rootX: reach,
          lean: -0.22,
          headX: -126,
          headY: 194,
          headTurn: -0.12,
          jaw: -0.08,
          brow: 1,
          wing: -0.35,
          handLy: 30,
          handRy: 34,
          tail: 1.8,
        },
      },
      {
        at: 1230,
        pose: {
          tense: 1,
          rootX: reach * 0.95,
          lean: -0.16,
          headX: -100,
          headY: 160,
          headTurn: 0.1,
          jaw: -0.04,
          brow: 1,
          handLy: 20,
          handRy: 24,
        },
      },
      { at: 1750, ease: "smooth", pose: { tense: 0.4, wing: 0.15 } },
      { at: 2000, pose: {} },
    ],
    cues,
  }),
  fire: (cues) => ({
    frames: [
      {
        at: 620,
        pose: {
          tense: 1,
          lean: 0.12,
          headX: 58,
          headY: 2,
          headTurn: 0.4,
          belly: 16,
          brow: 1,
          wing: 0.5,
        },
      },
      {
        at: 820,
        ease: "snap",
        pose: {
          tense: 1,
          lean: -0.1,
          headX: -44,
          headY: 58,
          headTurn: -0.12,
          jaw: 0.62,
          brow: 1,
          wing: -0.1,
        },
      },
      {
        at: 1750,
        pose: {
          tense: 1,
          lean: -0.1,
          headX: -48,
          headY: 74,
          headTurn: -0.02,
          jaw: 0.66,
          brow: 1,
          belly: -8,
        },
      },
      { at: 2150, pose: {} },
    ],
    cues,
  }),
  hurt: (strength = 1) => ({
    frames: [
      {
        at: 80,
        ease: "snap",
        pose: {
          tense: 1,
          rootX: 16 * strength,
          lean: 0.12 * strength,
          headX: 46 * strength,
          headY: -10,
          headTurn: 0.4 * strength,
          jaw: 0.55,
          blink: 1,
          wing: 0.5 * strength,
          handLx: -16,
          handLy: -40,
          handRx: -12,
          handRy: -36,
          tail: -1.6,
          belly: -8,
        },
      },
      {
        at: 330,
        pose: {
          tense: 1,
          rootX: 20 * strength,
          lean: 0.06,
          headX: 20,
          headTurn: 0.12,
          jaw: 0.3,
          blink: 1,
        },
      },
      { at: 720, ease: "bounce", pose: { tense: 0.4, rootX: 8 * strength, brow: 1 } },
      { at: 1150, pose: {} },
    ],
  }),
  roar: (cues) => ({
    frames: [
      {
        at: 380,
        pose: {
          tense: 1,
          lean: -0.06,
          headX: -10,
          headY: 60,
          headTurn: -0.35,
          brow: 1,
          wing: -0.3,
          hipY: 14,
        },
      },
      {
        at: 640,
        ease: "snap",
        pose: {
          tense: 1,
          lean: 0.12,
          headX: 22,
          headY: 14,
          headTurn: 0.34,
          jaw: 0.7,
          brow: 1,
          wing: 0.9,
          handLx: -26,
          handLy: -46,
          handRx: -20,
          handRy: -44,
          tail: 1.5,
        },
      },
      {
        at: 1500,
        pose: {
          tense: 1,
          lean: 0.14,
          headX: 26,
          headY: 10,
          headTurn: 0.4,
          jaw: 0.66,
          brow: 1,
          wing: 0.75,
          handLx: -26,
          handLy: -46,
          handRx: -20,
          handRy: -44,
          tail: 1.2,
        },
      },
      { at: 1950, pose: {} },
    ],
    cues,
  }),
};
