import { DEFENSE_FLOOR, type DefenseSetup } from "../../game/defenses/defense.ts";
import {
  bracingAt,
  comingBurst,
  currentBurst,
  flameLayout,
  type Bracing,
} from "../../game/defenses/flame.ts";
import { INK, at, createBrush, oval, svg, type Canvas } from "../art/brush.ts";
import { BLUE, RED, STEEL } from "../art/colors.ts";
import { sharedCave } from "../art/cave.ts";
import { drawPill } from "../art/hud.ts";
import { drawWords } from "../art/words.ts";
import {
  DRAGON_MOUTH,
  createDefenders,
  createWatchingDragon,
  type Cast,
  type DefenseScene,
} from "./scene-parts.ts";

type Lane = Bracing & { x: number; burning: boolean; warned: boolean };

const BLOCKER_FEET = DEFENSE_FLOOR + 34;
const NOTICE_MS = 450;
const PUFFS = 22;
const SPLASH_FROM = 0.75;
const SHIELD_Y = BLOCKER_FEET - 162;
const LOW_BREATH = 0.3;

export function createFlameScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = flameLayout(setup);
  const braced = new Set<string>();
  let blowing = 0;
  let wanted = 0;
  let clock = 0;
  const dragon = createWatchingDragon(setup, () => {
    blowing += (wanted - blowing) * 0.25;
    return {
      headY: -22 + blowing * 30,
      headX: 24 - blowing * 34 + Math.sin(clock / 22) * blowing * 3,
      headTurn: 0.25 - blowing * 0.45,
      jaw: blowing * 0.6,
      belly: (1 - blowing) * 10,
    };
  });
  const defenders = createDefenders(setup, cast, {
    scale: 0.76,
    postureOf: (id) =>
      braced.has(id)
        ? { emptyHanded: 1, hipY: 12, handRy: -104, handRx: -10, handLy: -108, handLx: 4, glare: 1 }
        : {},
  });
  for (const { id, x } of layout.blockers) {
    defenders.stand(id, x, BLOCKER_FEET);
  }
  return {
    placeOf: ({ defenderId }) => defenders.headOf(defenderId),
    hop: defenders.hop,
    react: defenders.react,
    draw(ctx, { nowMs, clockMs, moves }) {
      clock = clockMs;
      const burning = currentBurst(layout, nowMs);
      const coming = comingBurst(layout, nowMs, NOTICE_MS);
      const lanes = layout.blockers.map(({ id, x }, lane) => ({
        ...bracingAt(layout, lane, moves, nowMs),
        id,
        x,
        burning: burning?.lanes.includes(lane) ?? false,
        warned: coming?.lanes.includes(lane) ?? false,
      }));
      wanted = burning === undefined ? 0 : 1;
      braced.clear();
      lanes.filter(({ blocking }) => blocking).forEach(({ id }) => braced.add(id));
      sharedCave().drawBehind(ctx, clockMs);
      lanes.filter(({ warned }) => warned).forEach(({ x }) => drawAimedCone(ctx, x, clockMs));
      dragon.draw(ctx, clockMs);
      defenders.draw(ctx, clockMs);
      lanes.forEach((lane) => drawLane(ctx, lane, clockMs));
    },
  };
}

function drawLane(ctx: Canvas, { x, breath, blocking, burning, warned }: Lane, clockMs: number) {
  if (blocking) {
    drawShield(ctx, x);
  }
  if (burning) {
    drawFire(ctx, x, blocking, clockMs);
  }
  if (warned) {
    const jolt = Math.abs(Math.sin(clockMs / 70)) * 10;
    drawWords(ctx, "!", at(x, SHIELD_Y - 66 - jolt), { size: 66, color: RED });
  }
  const breathColor = breath < LOW_BREATH ? RED : BLUE;
  drawPill(ctx, x - 52, BLOCKER_FEET + 38, 104, 17, breath, breathColor);
}

function drawAimedCone(ctx: Canvas, x: number, clockMs: number) {
  ctx.fillStyle = `rgba(255, 90, 60, ${0.24 + 0.14 * Math.sin(clockMs / 50)})`;
  ctx.fill(
    svg(
      `M${DRAGON_MOUTH.x - 8} ${DRAGON_MOUTH.y} L${DRAGON_MOUTH.x + 8} ${DRAGON_MOUTH.y} L${x + 62} ${BLOCKER_FEET} H${x - 62} z`,
    ),
  );
  ctx.fill(oval(x, BLOCKER_FEET, 66, 15));
}

function drawFire(ctx: Canvas, x: number, blocked: boolean, clockMs: number) {
  const end = at(x, blocked ? SHIELD_Y - 34 : BLOCKER_FEET - 44);
  const puffs = Array.from({ length: PUFFS }, (_, index) => {
    const along = (clockMs / 420 + index / PUFFS) % 1;
    const sway = Math.sin(index * 2.4) * 52 * along;
    const splash = blocked ? Math.max(0, (along - SPLASH_FROM) / (1 - SPLASH_FROM)) : 0;
    const side = Math.sign(Math.sin(index * 2.4));
    return {
      x: DRAGON_MOUTH.x + (end.x - DRAGON_MOUTH.x) * along + sway + side * splash * 46,
      y: DRAGON_MOUTH.y + (end.y - DRAGON_MOUTH.y) * along + splash * splash * 22,
      radius: (9 + along * 25) * (1 - splash * 0.8),
    };
  });
  for (const [grow, color] of [
    [4.5, INK],
    [0, "#ee4e2b"],
    [-6, "#ff952e"],
    [-14, "#ffe278"],
  ] as const) {
    ctx.fillStyle = color;
    for (const puff of puffs) {
      const radius = puff.radius + grow;
      if (radius > 1) {
        ctx.fill(oval(puff.x, puff.y, radius));
      }
    }
  }
}

function drawShield(ctx: Canvas, x: number) {
  const brush = createBrush(ctx);
  ctx.strokeStyle = "rgba(127, 200, 248, 0.55)";
  ctx.lineWidth = 12;
  ctx.stroke(oval(x, SHIELD_Y, 78, 38));
  brush.solid(oval(x, SHIELD_Y, 68, 28), "#b9763f");
  brush.outline(
    svg(
      `M${x - 26} ${SHIELD_Y - 25} V${SHIELD_Y + 25} M${x + 26} ${SHIELD_Y - 25} V${SHIELD_Y + 25}`,
    ),
    3,
  );
  brush.solid(oval(x, SHIELD_Y - 3, 20, 11), STEEL);
}
