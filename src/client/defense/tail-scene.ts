import { DEFENSE_FLOOR, movesOf, type DefenseSetup } from "../../game/defenses/defense.ts";
import { jumpHeight, tailLayout, tailPosition } from "../../game/defenses/tail.ts";
import {
  at,
  createBrush,
  curvePoint,
  oval,
  polygon,
  svg,
  tube,
  type Canvas,
} from "../art/brush.ts";
import { RED } from "../art/colors.ts";
import { sharedCave } from "../art/cave.ts";
import { dragonColors, type DragonColors } from "../art/dragon.ts";
import { WIDTH } from "../art/still.ts";
import { drawWords } from "../art/words.ts";
import {
  DRAGON_PLACE,
  createDefenders,
  createWatchingDragon,
  type Cast,
  type DefenseScene,
} from "./scene-parts.ts";

const HERO_SCALE = 0.72;

export function createTailScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = tailLayout(setup);
  const heights = new Map<string, number>();
  const dragon = createWatchingDragon(setup, () => ({ tailElsewhere: 1 }));
  const holdingHands = layout.jumpers.length > 1;
  const rightmost = layout.jumpers.at(-1)?.id;
  const defenders = createDefenders(setup, cast, {
    scale: HERO_SCALE,
    postureOf: (id) => {
      const height = heights.get(id) ?? 0;
      const tuck = Math.min(1, height / 60) * -16;
      const jump = { rootY: -height, footLy: tuck, footRy: tuck, handLy: tuck * 2 };
      return holdingHands
        ? { ...jump, emptyHanded: 1, handRx: 18, handRy: -4 }
        : { ...jump, handRy: tuck * 1.4 };
    },
    facingOf: (id) => (holdingHands && id === rightmost ? -1 : 1),
  });
  return {
    placeOf: ({ defenderId }) => defenders.headOf(defenderId),
    hop: defenders.hop,
    react: defenders.react,
    draw(ctx, { nowMs, clockMs, moves }) {
      for (const { id, x } of layout.jumpers) {
        heights.set(id, jumpHeight(movesOf(moves, id), nowMs) / HERO_SCALE);
        defenders.stand(id, x, DEFENSE_FLOOR + 6);
      }
      const tail = tailPosition(layout, nowMs);
      sharedCave().drawBehind(ctx, clockMs);
      dragon.draw(ctx, clockMs);
      defenders.draw(ctx, clockMs);
      if (tail?.waiting) {
        drawTailWarning(ctx, tail.fromLeft, clockMs);
      } else if (tail !== undefined) {
        drawSweepingTail(ctx, tail.x, dragonColors(setup.fierce));
      }
      sharedCave().drawInFront(ctx);
    },
  };
}

function drawTailWarning(ctx: Canvas, fromLeft: boolean, clockMs: number) {
  const side = fromLeft ? 1 : -1;
  const x = (fromLeft ? 60 : WIDTH - 60) + side * Math.abs(Math.sin(clockMs / 90)) * 16;
  const brush = createBrush(ctx);
  brush.solid(
    polygon([
      [x - side * 34, 396],
      [x + side * 6, 396],
      [x + side * 6, 374],
      [x + side * 48, 414],
      [x + side * 6, 454],
      [x + side * 6, 432],
      [x - side * 34, 432],
    ]),
    RED,
  );
  drawWords(ctx, "!", at(x - side * 8, 415), { size: 30 });
}

function drawSweepingTail(ctx: Canvas, x: number, colors: DragonColors) {
  const brush = createBrush(ctx);
  const base = at(DRAGON_PLACE.x + 52, DRAGON_PLACE.y - 34);
  const tip = at(x, DEFENSE_FLOOR - 14);
  const bend = at((base.x + x) / 2 + (x > base.x ? 70 : -40), DEFENSE_FLOOR + 34);
  const heading = Math.atan2(tip.y - bend.y, tip.x - bend.x);
  brush.turned(tip, heading, () => {
    brush.solid(svg("M-14 -10 Q10 -42 56 0 Q10 42 -14 10 Q0 0 -14 -10 z"), colors.wing);
  });
  for (const share of [0.3, 0.5, 0.68, 0.84]) {
    const spot = curvePoint(base, bend, tip, share);
    const lift = 30 - share * 14;
    brush.solid(
      polygon([
        [spot.x - 14, spot.y - lift + 8],
        [spot.x, spot.y - lift - 16],
        [spot.x + 14, spot.y - lift + 8],
      ]),
      colors.wing,
    );
  }
  brush.fused([tube(base, bend, tip, 66, 24), oval(tip.x, tip.y, 13)], colors.hide);
}
