import { DEFENSE_FLOOR, type DefenseSetup } from "../../game/defenses/defense.ts";
import {
  catchersFor,
  currentBurst,
  flameAt,
  flameLayout,
  holderAt,
  nextBurst,
  type FlameLayout,
  type FlameState,
  type Shield,
} from "../../game/defenses/flame.ts";
import { clampToUnit, interpolate, type Point } from "../../game/geometry.ts";
import { INK, at, createBrush, oval, svg, type Canvas } from "../art/brush.ts";
import { BLUE, CREAM, GOLD, RED, STEEL } from "../art/colors.ts";
import { sharedCave } from "../art/cave.ts";
import { drawPill } from "../art/hud.ts";
import { drawPlainWords, drawWords } from "../art/words.ts";
import {
  DRAGON_MOUTH,
  createDefenders,
  createWatchingDragon,
  type Cast,
  type DefenseScene,
  type Status,
} from "./scene-parts.ts";

const BLOCKER_FEET = DEFENSE_FLOOR + 34;
const NOTICE_MS = 450;
const PUFFS = 22;
const SPLASH_FROM = 0.75;
const SHIELD_Y = BLOCKER_FEET - 162;
const CARRIED = at(44, BLOCKER_FEET - 62);
const THROW_HEIGHT = 90;
const LOW_BREATH = 0.3;

export function createFlameScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = flameLayout(setup);
  const braced = new Set<string>();
  let state = flameAt(layout, {}, 0);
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

  function drawLane(ctx: Canvas, lane: number, nowMs: number, clockMs: number) {
    const x = layout.blockers[lane]?.x ?? 0;
    const { breath, blocking } = state.bracings[lane] ?? { breath: 1, blocking: false };
    if (currentBurst(layout, nowMs)?.lane === lane) {
      drawFire(ctx, x, blocking, clockMs);
    }
    drawPill(ctx, x - 52, BLOCKER_FEET + 38, 104, 17, breath, breath < LOW_BREATH ? RED : BLUE);
  }

  return {
    placeOf: ({ defenderId }) => defenders.headOf(defenderId),
    hop: defenders.hop,
    react: defenders.react,
    status: ({ nowMs }) => statusFor(layout, state, cast, nowMs),
    draw(ctx, { nowMs, clockMs, moves }) {
      clock = clockMs;
      state = flameAt(layout, moves, nowMs);
      const next = nextBurst(layout, nowMs);
      const target = layout.blockers[next?.lane ?? -1];
      wanted = currentBurst(layout, nowMs) === undefined ? 0 : 1;
      braced.clear();
      layout.blockers
        .filter((_, lane) => state.bracings[lane]?.blocking)
        .forEach(({ id }) => braced.add(id));
      sharedCave().drawBehind(ctx, clockMs);
      if (target !== undefined && next !== undefined && next.atMs - nowMs < NOTICE_MS) {
        drawAimedCone(ctx, target.x, clockMs);
      }
      dragon.draw(ctx, clockMs);
      defenders.draw(ctx, clockMs);
      drawShieldInPlay(ctx, layout, state, nowMs);
      layout.blockers.forEach((_, lane) => drawLane(ctx, lane, nowMs, clockMs));
      if (target !== undefined) {
        drawNextMark(ctx, target.x, clockMs);
      }
      drawThrowKeys(ctx, layout, state.shield, cast, nowMs);
    },
  };
}

function statusFor(
  layout: FlameLayout,
  { shield }: FlameState,
  { myId }: Cast,
  nowMs: number,
): Status {
  const mine = layout.blockers.findIndex(({ id }) => id === myId);
  if (mine < 0 || layout.blockers.length === 1) {
    return {};
  }
  const burning = currentBurst(layout, nowMs)?.lane;
  const next = nextBurst(layout, nowMs)?.lane;
  if (holderAt(shield, nowMs) !== mine) {
    return { signal: next === mine || burning === mine ? "You're next!" : "" };
  }
  if (burning === mine) {
    return { signal: "Block!" };
  }
  return { signal: next === undefined || next === mine ? "You have the shield!" : "Throw it!" };
}

function drawShieldInPlay(
  ctx: Canvas,
  layout: FlameLayout,
  { shield, bracings }: FlameState,
  nowMs: number,
) {
  const holder = holderAt(shield, nowMs);
  const { from, to, thrownAtMs, landsAtMs } = shield;
  if (holder === undefined) {
    const share = clampToUnit((nowMs - thrownAtMs) / (landsAtMs - thrownAtMs));
    const place = interpolate(carriedAt(layout, from), carriedAt(layout, to), share);
    drawRoundShield(ctx, at(place.x, place.y - Math.sin(share * Math.PI) * THROW_HEIGHT), share);
    return;
  }
  if (bracings[holder]?.blocking) {
    drawRaisedShield(ctx, layout.blockers[holder]?.x ?? 0);
    return;
  }
  drawRoundShield(ctx, carriedAt(layout, holder), 0);
}

function carriedAt({ blockers }: FlameLayout, lane: number): Point {
  return at((blockers[lane]?.x ?? 0) + CARRIED.x, CARRIED.y);
}

function drawRoundShield(ctx: Canvas, { x, y }: Point, turn: number) {
  const brush = createBrush(ctx);
  brush.turned(at(x, y), turn * Math.PI * 4, () => {
    brush.solid(oval(0, 0, 36), "#b9763f");
    brush.outline(svg("M-13 -33 V33 M13 -33 V33"), 3);
    brush.solid(oval(0, 0, 12), STEEL);
  });
}

function drawRaisedShield(ctx: Canvas, x: number) {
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

function drawNextMark(ctx: Canvas, x: number, clockMs: number) {
  const y = SHIELD_Y - 66 - Math.abs(Math.sin(clockMs / 140)) * 9;
  const brush = createBrush(ctx);
  brush.solid(svg(`M${x - 17} ${y + 14} H${x + 17} L${x} ${y + 38} z`), RED);
  drawWords(ctx, "NEXT", at(x, y), { size: 24, color: RED });
}

function drawThrowKeys(
  ctx: Canvas,
  layout: FlameLayout,
  shield: Shield,
  { myId }: Cast,
  nowMs: number,
) {
  const holder = holderAt(shield, nowMs);
  if (holder === undefined || layout.blockers[holder]?.id !== myId) {
    return;
  }
  const catchers = catchersFor(layout, holder);
  if (catchers === undefined) {
    return;
  }
  if (catchers.left === catchers.right) {
    drawKey(ctx, layout, catchers.left, catchers.left < holder ? "A" : "D");
    return;
  }
  drawKey(ctx, layout, catchers.left, "A");
  drawKey(ctx, layout, catchers.right, "D");
}

function drawKey(ctx: Canvas, { blockers }: FlameLayout, lane: number, key: string) {
  const x = (blockers[lane]?.x ?? 0) - 62;
  const y = BLOCKER_FEET - 92;
  const cap = new Path2D();
  cap.roundRect(x - 18, y - 18, 36, 36, 8);
  createBrush(ctx).solid(cap, CREAM);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke(cap);
  drawPlainWords(ctx, key, at(x, y + 1), { size: 22, color: INK });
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
