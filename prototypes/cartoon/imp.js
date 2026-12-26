import { footShadow, wave } from "./actor.js";
import { INK, at, blob, oval, polygon, rotated, svg, tube } from "./brush.js";

const HIDE = "#e2413c";
const WING = "#2f6470";
const HORN = "#f7ead0";
const TOOTH = "#fffaf0";
const HOVER = -70;
const OFFSTAGE = { rootX: 760, rootY: -260 };

export const IMP = {
  rest: { rootY: HOVER, lean: 0, claw: 0, jaw: 0.5, flap: 0 },
  idle(clockMs) {
    return {
      rootY: wave(clockMs, 900) * 8,
      lean: wave(clockMs, 1700) * 0.08,
      claw: wave(clockMs, 700) * 0.15,
    };
  },
  shadow(ctx, pose) {
    footShadow(ctx, 0, 30, 7, Math.max(0.05, 0.36 + pose.rootY / 500));
  },
  draw(brush, pose, clockMs) {
    const beat = wave(clockMs, 260);
    brush.turned(at(0, -40), pose.lean, () => {
      drawTail(brush, wave(clockMs, 800) * 8);
      drawWing(brush, 1, beat);
      drawWing(brush, -1, beat);
      drawBody(brush, beat);
      drawArm(brush, 1, pose.claw);
      drawHead(brush, pose);
      drawArm(brush, -1, pose.claw);
    });
  },
};

function drawTail(brush, swing) {
  brush.solid(tube(at(8, 26), at(40, 44 + swing), at(52, 14 + swing), 9, 5), HIDE);
  brush.solid(svg(`M44 ${16 + swing} L56 ${-6 + swing} L62 ${18 + swing} z`), HIDE);
}

function drawWing(brush, side, beat) {
  brush.turned(at(side * 12, 6), side * beat * 0.45, () => {
    brush.ctx.scale(side, 1);
    brush.solid(svg("M0 0 Q20 -40 66 -42 Q58 -24 64 -6 Q48 -10 42 8 Q26 0 14 18 z"), WING);
    brush.outline(svg("M4 0 Q34 -26 64 -6 M4 2 Q26 -10 42 8"), brush.line * 0.6);
  });
}

function drawBody(brush, beat) {
  for (const x of [-10, 9]) {
    brush.solid(tube(at(x, 26), at(x - 2, 36), at(x + beat * 3, 46), 11, 9), HIDE);
  }
  brush.solid(oval(0, 16, 19, 21), HIDE);
}

function drawArm(brush, side, claw) {
  const shoulder = at(side * 14, 8);
  const hand = rotated(at(side * 14 - 26, 4), shoulder, claw * 1.6 + (side > 0 ? 2.6 : 0.2));
  brush.solid(tube(shoulder, at(shoulder.x + side * 8, shoulder.y + 10), hand, 10, 8), HIDE);
  for (const angle of [-0.6, 0, 0.6]) {
    const heading = Math.atan2(hand.y - shoulder.y, hand.x - shoulder.x) + angle;
    brush.turned(hand, heading, () => {
      brush.solid(
        polygon([
          [2, -4],
          [14, 0],
          [2, 4],
        ]),
        HORN,
      );
    });
  }
}

function drawHead(brush, pose) {
  for (const side of [-1, 1]) {
    brush.solid(
      svg(
        `M${side * 12} -54 Q${side * 36} -60 ${side * 32} -90 Q${side * 24} -74 ${side * 2} -64 z`,
      ),
      HORN,
    );
    brush.solid(svg(`M${side * 28} -36 L${side * 52} -48 L${side * 30} -20 z`), HIDE);
  }
  brush.solid(
    blob([
      [-32, -54],
      [0, -72],
      [32, -54],
      [36, -20],
      [0, 0],
      [-36, -20],
    ]),
    HIDE,
  );
  drawGrin(brush, pose.jaw);
  drawEyes(brush, pose);
}

function drawGrin(brush, jaw) {
  const bottom = -10 + jaw * 12;
  const mouth = svg(`M-28 -24 Q-6 -16 16 -24 Q12 ${bottom} -6 ${bottom} Q-24 ${bottom} -28 -24 z`);
  brush.solid(mouth, "#4a1030");
  for (const x of [-19, 5]) {
    brush.solid(svg(`M${x - 5} -22 L${x} -10 L${x + 5} -22 z`), TOOTH);
  }
}

function drawEyes(brush, pose) {
  const open = Math.max(0.1, 1 - (pose.blink ?? 0));
  for (const [x, radius] of [
    [-20, 9],
    [6, 10],
  ]) {
    const eye = oval(x, -38, radius, radius * open);
    brush.flat(eye, "#fff3a0");
    brush.inside(eye, () => brush.flat(oval(x - 3, -37, 3.6, 4.5), INK));
    brush.outline(eye, brush.line * 0.8);
  }
  brush.outline(svg("M-32 -52 L-12 -44 M20 -52 L-2 -44"), brush.line * 1.4);
}

export const IMP_CLIPS = {
  raid: (cues) => ({
    frames: [
      { at: 1, pose: OFFSTAGE },
      { at: 850, pose: { rootX: 90, rootY: -120, lean: -0.3 } },
      { at: 1150, pose: { rootX: 104, rootY: -140, lean: 0.3, claw: 1, jaw: 0.9 } },
      { at: 1330, ease: "windup", pose: { rootX: 26, rootY: 24, lean: -0.5, claw: -0.4, jaw: 1 } },
      { at: 1450, ease: "snap", pose: { rootX: 34, rootY: 10, lean: -0.3, claw: 1.1, jaw: 1 } },
      { at: 1900, pose: { rootX: 80, rootY: -90, lean: 0.2, jaw: 0.8 } },
      { at: 2200, pose: { rootX: 90, rootY: -110, jaw: 0.9 } },
      { at: 2900, ease: "windup", pose: { ...OFFSTAGE, lean: 0.4 } },
    ],
    cues,
  }),
};
