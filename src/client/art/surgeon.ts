import type { Point } from "../../game/geometry.ts";
import type { Clip, Cue, Pose } from "./actor.ts";
import { INK, at, blob, oval, svg, type Brush } from "./brush.ts";
import { STEEL } from "./colors.ts";
import { PERSON_CLIPS, createPerson, drawSmile } from "./person.ts";

const COAT = "#f3f6fb";
const SCRUBS = "#3f9fd6";
const TROUSERS = "#2f76b5";
const SHOES = "#e9e2ee";
const GLOVES = "#7fd3dc";
const SKIN = "#f9c79c";
const RIMS = "#2b5f94";
const CROSS = "#e0403f";
const GLASS = "#d9f1f7";
const MEDICINE = "#6fd36a";

export const SURGEON = createPerson({
  colors: { sleeves: COAT, hands: GLOVES, trousers: TROUSERS, shoes: SHOES },
  rest: { handRx: 42, handRy: -74, syringeTurn: 0.25, plunger: 0 },
  drawTorso,
  drawHead,
  drawHeld: drawSyringe,
});

function drawTorso(brush: Brush, pose: Pose) {
  const swing = pose.tails;
  const coat = blob([
    [-25, -124],
    [26, -124],
    [30, -92],
    [28, -62],
    [36 + swing * 0.4, -30],
    [4, -32],
    [-38 + swing * 0.8, -28],
    [-28, -62],
    [-30, -92],
  ]);
  brush.solid(coat, COAT);
  brush.inside(coat, () => {
    brush.solid(svg("M-4 -126 L30 -126 L17 -88 z"), SCRUBS);
    brush.outline(svg("M17 -88 L15 -24"), brush.line * 0.8);
  });
  brush.outline(coat);
  drawCross(brush, at(-8, -84), 6);
}

function drawCross(brush: Brush, { x, y }: Point, size: number) {
  const arm = size * 0.42;
  const reach = size - arm;
  brush.flat(
    svg(
      `M${x - arm} ${y - size} h${arm * 2} v${reach} h${reach} v${arm * 2} h${-reach} v${reach} h${-arm * 2} v${-reach} h${-reach} v${-arm * 2} h${reach} z`,
    ),
    CROSS,
  );
}

function drawHead(brush: Brush, pose: Pose) {
  brush.solid(oval(-23, -30, 8, 10), SKIN);
  brush.solid(
    blob([
      [-28, -62],
      [4, -72],
      [36, -60],
      [36, -26],
      [22, -2],
      [0, -1],
      [-24, -14],
    ]),
    SKIN,
  );
  brush.flat(oval(-7, -18, 7, 4.5), "#f0958a");
  drawSmile(brush, pose.mouth);
  drawGlasses(brush, pose);
  brush.outline(svg("M17 -27 q9 4 1 9"), brush.line * 0.8);
  brush.turned(at(3, -56 - pose.hatLift), pose.hatTurn, () => drawCap(brush));
}

function drawGlasses(brush: Brush, pose: Pose) {
  const open = Math.max(0.08, 1 - pose.squint - pose.blink);
  brush.outline(svg("M-22 -36 L-8 -38"), brush.line);
  for (const [x, radius] of [
    [5, 13],
    [29, 11],
  ] as const) {
    const lens = oval(x, -36, radius);
    brush.flat(lens, open < 0.3 ? SKIN : "#ffffff");
    brush.inside(lens, () => brush.flat(oval(x + 3, -36, 4.4, 6 * open), INK));
    brush.outline(oval(x, -36, radius), brush.line * 1.5);
    brush.ctx.strokeStyle = RIMS;
    brush.ctx.lineWidth = brush.line * 0.7;
    brush.ctx.stroke(lens);
  }
}

function drawCap(brush: Brush) {
  brush.solid(svg("M-28 4 Q-40 -24 -14 -30 Q4 -40 24 -30 Q46 -22 34 4 Q3 -8 -28 4 z"), COAT);
  drawCross(brush, at(5, -17), 9);
}

function drawSyringe(brush: Brush, hand: Point, pose: Pose) {
  const push = pose.plunger * 26;
  brush.turned(hand, pose.syringeTurn, () => {
    brush.solid(svg("M-2 -62 L0 -98 L2 -62 z"), STEEL);
    brush.solid(svg(`M-3 ${26 - push} V-10 H3 V${26 - push} z`), STEEL);
    brush.solid(svg(`M-12 ${24 - push} h24 v7 h-24 z`), STEEL);
    const barrel = svg("M-10 8 V-50 Q-10 -60 0 -62 Q10 -60 10 -50 V8 z");
    brush.solid(barrel, GLASS);
    brush.inside(barrel, () => {
      brush.flat(svg(`M-12 ${2 - push} H12 V-70 H-12 z`), MEDICINE);
      brush.outline(svg("M2 -14 h10 M2 -28 h10 M2 -42 h10"), brush.line * 0.6);
    });
    brush.outline(barrel);
    brush.solid(svg("M-16 4 h32 v7 h-32 z"), STEEL);
  });
}

export const SURGEON_CLIPS = {
  ...PERSON_CLIPS,
  stitch: (cues: readonly Cue[]): Clip => ({
    frames: [
      {
        at: 420,
        pose: { tense: 1, lean: -0.14, handRx: -4, handRy: -52, syringeTurn: -0.3, mouth: 0.5 },
      },
      {
        at: 720,
        pose: { tense: 1, lean: -0.18, handRx: -8, handRy: -54, syringeTurn: -0.4, mouth: 0.6 },
      },
      {
        at: 860,
        ease: "snap",
        pose: {
          tense: 1,
          lean: 0.12,
          handRx: 18,
          handRy: -22,
          syringeTurn: 0.95,
          mouth: 1,
          footRx: 8,
        },
      },
      {
        at: 1300,
        pose: {
          tense: 1,
          lean: 0.14,
          handRx: 20,
          handRy: -22,
          syringeTurn: 0.95,
          plunger: 1,
          mouth: 1,
          footRx: 8,
        },
      },
      { at: 1700, pose: { tense: 0.4, plunger: 1 } },
      { at: 1950, pose: {} },
    ],
    cues,
  }),
};
