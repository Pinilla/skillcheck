import { DEFENSE_FLOOR, type DefenseSetup, type Verdict } from "../../game/defenses/defense.ts";
import {
  blanketAt,
  rocksLayout,
  type Blanket,
  type FallingRock,
  type RocksLayout,
} from "../../game/defenses/rocks.ts";
import { at, createBrush, curvePoint, oval, svg, tube, type Canvas } from "../art/brush.ts";
import { CREAM } from "../art/colors.ts";
import { sharedCave } from "../art/cave.ts";
import { drawBoulder } from "../art/critters.ts";
import { DRAGON_CLIPS } from "../art/dragon.ts";
import { createEffects } from "../art/effects.ts";
import {
  createDefenders,
  createWatchingDragon,
  type Cast,
  type DefenseScene,
} from "./scene-parts.ts";

const BLANKET_Y = DEFENSE_FLOOR - 26;
const ROCK_TOP = -60;
const AFTER_LANDING_MS = 520;

export function createRocksScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = rocksLayout(setup);
  const [leftId, rightId] = layout.holderIds;
  const dragon = createWatchingDragon(setup, () => ({ handLy: -30, handRy: -34, wing: 0.4 }));
  const effects = createEffects();
  const bonked = new Set<number>();
  const last = new Map<string, number>();
  const strides = new Map<string, number>();
  const defenders = createDefenders(setup, cast, {
    scale: 0.72,
    postureOf: (id) => ({
      emptyHanded: 1,
      handLy: -14,
      handRy: 6,
      handLx: 34,
      run: strides.get(id) ?? 0,
    }),
    facingOf: (id) => (id === rightId ? -1 : 1),
  });

  function walkHolders({ left, right }: Blanket) {
    if (leftId !== undefined && rightId !== undefined) {
      walkTo(leftId, left - 20);
      walkTo(rightId, right + 20);
    } else if (leftId !== undefined) {
      walkTo(leftId, (left + right) / 2);
    }
  }

  function walkTo(id: string, x: number) {
    const moved = Math.abs(x - (last.get(id) ?? x));
    strides.set(id, (strides.get(id) ?? 0) * 0.7 + Math.min(1, moved / 4) * 0.3);
    last.set(id, x);
    defenders.stand(id, x, DEFENSE_FLOOR + 40);
  }

  function bonkDragon(beat: number, clockMs: number) {
    if (!bonked.has(beat)) {
      bonked.add(beat);
      effects.impact(at(600, 200), clockMs, 48);
      dragon.play(DRAGON_CLIPS.hurt(0.5), clockMs);
    }
  }

  return {
    placeOf: ({ defenderId }) => defenders.headOf(defenderId),
    hop: defenders.hop,
    react: defenders.react,
    draw(ctx, { nowMs, clockMs, moves, verdicts }) {
      const held = blanketAt(layout, moves, nowMs);
      walkHolders(held);
      sharedCave().drawBehind(ctx, clockMs);
      dragon.draw(ctx, clockMs);
      let dent = 0;
      layout.rocks.forEach((rock, beat) => {
        const verdict = verdicts.find((candidate) => candidate.beat === beat);
        const after = drawRock(ctx, layout, rock, verdict, nowMs);
        if (verdict?.tone === "good" && after > 0) {
          dent = Math.max(dent, 1 - after * 3);
          if (after > 0.85 && after < 1) {
            bonkDragon(beat, clockMs);
          }
        }
      });
      sharedCave().drawInFront(ctx);
      defenders.draw(ctx, clockMs);
      drawBlanket(ctx, held, dent);
      effects.draw(ctx, clockMs);
    },
  };
}

function drawRock(
  ctx: Canvas,
  layout: RocksLayout,
  rock: FallingRock,
  verdict: Verdict | undefined,
  nowMs: number,
): number {
  const fallen = (nowMs - rock.atMs) / layout.fallMs;
  const after = (nowMs - rock.atMs - layout.fallMs) / AFTER_LANDING_MS;
  if (fallen < 0 || after >= 1) {
    return after;
  }
  const brush = createBrush(ctx);
  ctx.save();
  if (after < 0 || verdict === undefined) {
    const share = Math.min(1, fallen);
    ctx.fillStyle = `rgba(12, 4, 20, ${0.25 + 0.4 * share})`;
    ctx.fill(oval(rock.x, DEFENSE_FLOOR + 40, 20 + 28 * share, 6 + 8 * share));
    ctx.translate(rock.x, ROCK_TOP + (BLANKET_Y - 30 - ROCK_TOP) * share ** 1.4);
    ctx.rotate(share * 2.5);
  } else if (verdict.tone === "good") {
    ctx.translate(
      rock.x + (600 - rock.x) * after,
      BLANKET_Y - 30 - 185 * after - Math.sin(after * Math.PI) * 110,
    );
    ctx.rotate(2.5 + after * 7);
  } else {
    ctx.globalAlpha = 1 - after;
    ctx.translate(rock.x, DEFENSE_FLOOR + 10);
  }
  drawBoulder(brush, 34);
  ctx.restore();
  return after;
}

function drawBlanket(ctx: Canvas, { left, right }: Blanket, dent: number) {
  const sag = (right - left < 200 ? 46 : 22) + dent * 44;
  const brush = createBrush(ctx);
  const from = at(left, BLANKET_Y);
  const bend = at((left + right) / 2, BLANKET_Y + sag);
  const to = at(right, BLANKET_Y);
  const sheet = tube(from, bend, to, 24, 24);
  brush.solid(sheet, CREAM);
  brush.inside(sheet, () => {
    for (let share = 0.06; share < 1; share += 0.2) {
      const one = curvePoint(from, bend, to, share);
      const other = curvePoint(from, bend, to, share + 0.09);
      ctx.strokeStyle = "#d93a3f";
      ctx.lineWidth = 34;
      ctx.lineCap = "butt";
      ctx.stroke(svg(`M${one.x} ${one.y} L${other.x} ${other.y}`));
    }
  });
  brush.outline(sheet);
}
