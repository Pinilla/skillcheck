import { biteLayout, jawGap, snapCue } from "../../../src/game/defenses/bite.ts";
import { DEFENSE_FLOOR, movesOf } from "../../../src/game/defenses/defense.ts";
import {
  bracingAt,
  comingBurst,
  currentBurst,
  flameLayout,
} from "../../../src/game/defenses/flame.ts";
import { impFate, impPosition, impsLayout } from "../../../src/game/defenses/imps.ts";
import { blanketAt, rocksLayout } from "../../../src/game/defenses/rocks.ts";
import { jumpHeight, tailLayout, tailPosition } from "../../../src/game/defenses/tail.ts";
import { createActor } from "../actor.js";
import { INK, at, blob, createBrush, curvePoint, oval, polygon, svg, tube } from "../brush.js";
import { sharedCave } from "../cave.js";
import { drawBoulder } from "../critters.js";
import { DRAGON_CLIPS, createDragon, dragonColors } from "../dragon.js";
import { createEffects } from "../effects.js";
import { createHero } from "../heroes.js";
import { drawPill } from "../hud.js";
import { IMP } from "../imp.js";
import { WIDTH, HEIGHT } from "../still.js";
import { CREAM, GOLD, RED, drawWords } from "../words.js";

const DRAGON_PLACE = at(616, 352);
const DRAGON_SCALE = 0.76;
const DRAGON_MOUTH = at(462, 152);
const TOOTH = "#fffaf0";
const GUM = "#e86a86";

function createLine(setup, cast, { scale, postureOf = () => ({}), facingOf = () => 1 }) {
  const places = new Map(setup.defenderIds.map((id) => [id, at(480, DEFENSE_FLOOR)]));
  const heroes = new Map(
    setup.defenderIds.map((id) => [
      id,
      createHero(cast.classOf(id), {
        place: places.get(id),
        scale,
        facing: facingOf(id),
        posture: () => postureOf(id),
      }),
    ]),
  );
  return {
    stand: (id, x, y) => Object.assign(places.get(id), { x, y }),
    headOf: (id) => heroes.get(id).pointAt(0, -210),
    hop: (nowMs) => heroes.forEach((hero) => hero.cheer(nowMs)),
    react({ defenderId, tone }, nowMs) {
      if (tone === "hit") {
        heroes.get(defenderId).hurt(nowMs);
      }
    },
    draw(ctx, nowMs) {
      for (const [id, hero] of heroes) {
        hero.advance(nowMs);
        hero.draw(ctx, nowMs);
        const { x, y } = places.get(id);
        const mine = id === cast.myId;
        const name = mine ? "You" : cast.nameOf(id);
        drawWords(ctx, name, at(x, y + 22), { size: 18, color: mine ? GOLD : CREAM });
      }
    },
  };
}

function createWatcher(setup, postureOf = () => ({})) {
  return createActor({
    character: createDragon(setup.fierce),
    place: DRAGON_PLACE,
    scale: DRAGON_SCALE,
    footwork: () => ({ brow: 0.6, ...postureOf() }),
  });
}

const MOUTH_CENTER = at(480, 290);
const RING = { x: 92, y: 88 };
const TEETH = 8;
const TOOTH_GAP = 84;
const GUM_DEPTH = 64;
const REACH = { closed: 18, open: 158 };
const BLOCK_FLASH_MS = 250;
const PROPPED_GAP = 0.52;
const OPENING_EASE = 0.25;

export function createBiteScene(setup, cast) {
  const layout = biteLayout(setup);
  const colors = dragonColors(setup.fierce);
  let shownGap = 1;
  let propping = false;
  const line = createLine(setup, cast, {
    scale: 0.92,
    postureOf: () =>
      propping
        ? { handLy: -118, handLx: 14, handRy: -112, handRx: -22, clubTurn: 0.5, glare: 1 }
        : {},
  });
  line.stand(layout.defenderId, MOUTH_CENTER.x, MOUTH_CENTER.y + 82);

  function easeGap(cue) {
    const wanted = propping ? Math.max(PROPPED_GAP, jawGap(cue)) : jawGap(cue);
    shownGap = wanted < shownGap ? wanted : shownGap + (wanted - shownGap) * OPENING_EASE;
  }

  return {
    placeOf: () => at(MOUTH_CENTER.x, MOUTH_CENTER.y - 50),
    hop: line.hop,
    react: line.react,
    draw(ctx, { nowMs, clockMs, verdicts }) {
      const cue = snapCue(layout, nowMs);
      const settled = verdicts.some(({ beat, tone }) => beat === cue?.beat && tone !== "slip");
      propping = verdicts.some(
        ({ tone, atMs }) => tone === "good" && nowMs - atMs < BLOCK_FLASH_MS,
      );
      easeGap(cue);
      drawGullet(ctx, clockMs);
      line.draw(ctx, clockMs);
      const reach = REACH.closed + shownGap * REACH.open;
      drawJaw(ctx, MOUTH_CENTER.y - reach, -1, colors);
      drawJaw(ctx, MOUTH_CENTER.y + reach, 1, colors);
      drawCue(ctx, settled ? undefined : cue, propping);
    },
  };
}

function drawGullet(ctx, clockMs) {
  const brush = createBrush(ctx);
  ctx.fillStyle = "#4a1030";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#340a24";
  ctx.fill(oval(480, 250, 300, 170));
  ctx.fillStyle = "#23061a";
  ctx.fill(oval(480, 236, 190, 116));
  const swing = Math.sin(clockMs / 500) * 7;
  brush.solid(
    svg(
      `M456 96 H504 Q506 140 ${492 + swing} 152 Q${480 + swing} 176 ${468 + swing} 152 Q454 140 456 96 z`,
    ),
    GUM,
  );
  brush.solid(
    blob([
      [190, 420],
      [330, 356],
      [480, 380],
      [630, 356],
      [770, 420],
      [740, 540],
      [220, 540],
    ]),
    GUM,
  );
  brush.outline(svg("M480 392 Q474 440 482 500"), 5);
}

function drawJaw(ctx, tipsY, side, colors) {
  const brush = createBrush(ctx);
  const gum = tipsY + side * GUM_DEPTH;
  for (let tooth = 0; tooth < TEETH; tooth++) {
    const x = MOUTH_CENTER.x + (tooth - (TEETH - 1) / 2) * TOOTH_GAP;
    const long = tooth % 3 === 1 ? 0 : 12;
    brush.solid(
      svg(
        `M${x - 38} ${gum + side * 12} Q${x - 22} ${gum - side * 20} ${x + 2} ${tipsY + side * long} Q${x + 26} ${gum - side * 18} ${x + 38} ${gum + side * 12} z`,
      ),
      TOOTH,
    );
  }
  brush.solid(
    svg(
      `M-20 ${gum + side * 8} Q480 ${gum - side * 20} 980 ${gum + side * 8} V${gum + side * 130} H-20 z`,
    ),
    GUM,
  );
  const back = gum + side * 480;
  brush.solid(
    svg(
      `M-30 ${gum + side * 120} Q20 ${gum + side * 26} 130 ${gum + side * 22} Q480 ${gum + side * 2} 830 ${gum + side * 22} Q940 ${gum + side * 26} 990 ${gum + side * 120} V${back} H-30 z`,
    ),
    colors.hide,
  );
  if (side < 0) {
    drawSnout(brush, gum, colors);
  } else {
    brush.outline(svg(`M300 ${gum + 74} Q480 ${gum + 96} 660 ${gum + 74}`), 5);
  }
}

function drawSnout(brush, gum, colors) {
  for (const flip of [-1, 1]) {
    brush.flat(oval(480 + flip * 66, gum - 42, 19, 12, flip * 0.3), INK);
    const x = 480 + flip * 215;
    const y = gum - 104;
    brush.solid(oval(x, y, 54, 46), colors.eye);
    brush.flat(oval(x - flip * 10, y + 8, 11, 28), INK);
    brush.solid(
      svg(
        `M${x + flip * 72} ${y - 62} Q${x} ${y - 66} ${x - flip * 70} ${y + 4} L${x - flip * 62} ${y - 34} Q${x} ${y - 96} ${x + flip * 74} ${y - 84} z`,
      ),
      colors.hide,
    );
  }
}

function drawCue(ctx, cue, propping) {
  if (propping) {
    drawRing(ctx, 1, 14, "#7fc8f8");
    return;
  }
  if (cue === undefined) {
    return;
  }
  const above = at(MOUTH_CENTER.x, MOUTH_CENTER.y - 124);
  if (cue.broken) {
    ctx.setLineDash([26, 22]);
    drawRing(ctx, 1.7, 8, "#b8a8cc");
    ctx.setLineDash([]);
    drawWords(ctx, "FAKE!", above, { size: 46, color: "#cbb8dc" });
    return;
  }
  drawRing(ctx, 1, 5, CREAM);
  drawRing(ctx, 1 + cue.left * 1.6, 11, cue.ready ? "#6fe07a" : GOLD);
  if (cue.ready) {
    drawWords(ctx, "NOW!", above, { size: 54, color: "#6fe07a" });
  }
}

function drawRing(ctx, scale, width, color) {
  for (const [stroke, extra] of [
    [INK, 7],
    [color, 0],
  ]) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width + extra;
    ctx.stroke(oval(MOUTH_CENTER.x, MOUTH_CENTER.y, RING.x * scale, RING.y * scale));
  }
}

export function createTailScene(setup, cast) {
  const layout = tailLayout(setup);
  const heights = new Map();
  const dragon = createWatcher(setup, () => ({ tailElsewhere: 1 }));
  const line = createLine(setup, cast, {
    scale: 0.72,
    postureOf: (id) => {
      const height = heights.get(id) ?? 0;
      const tuck = Math.min(1, height / 60) * -16;
      return { rootY: -height, footLy: tuck, footRy: tuck, handLy: tuck * 2, handRy: tuck * 1.4 };
    },
  });
  return {
    placeOf: ({ defenderId }) => line.headOf(defenderId),
    hop: line.hop,
    react: line.react,
    draw(ctx, { nowMs, clockMs, moves }) {
      for (const { id, x } of layout.jumpers) {
        heights.set(id, jumpHeight(movesOf(moves, id), nowMs) / 0.72);
        line.stand(id, x, DEFENSE_FLOOR + 6);
      }
      const tail = tailPosition(layout, nowMs);
      sharedCave().drawBehind(ctx, clockMs);
      dragon.advance(clockMs);
      dragon.draw(ctx, clockMs);
      line.draw(ctx, clockMs);
      if (tail?.waiting) {
        drawTailWarning(ctx, tail.fromLeft, clockMs);
      } else if (tail !== undefined) {
        drawSweepingTail(ctx, tail.x, dragonColors(setup.fierce));
      }
      sharedCave().drawInFront(ctx);
    },
  };
}

function drawTailWarning(ctx, fromLeft, clockMs) {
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

function drawSweepingTail(ctx, x, colors) {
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

const BLANKET_Y = DEFENSE_FLOOR - 26;
const ROCK_TOP = -60;
const AFTER_LANDING_MS = 520;

export function createRocksScene(setup, cast) {
  const layout = rocksLayout(setup);
  const [leftId, rightId] = layout.holderIds;
  const dragon = createWatcher(setup, () => ({ handLy: -30, handRy: -34, wing: 0.4 }));
  const effects = createEffects();
  const bonked = new Set();
  const last = new Map();
  const strides = new Map();
  const line = createLine(setup, cast, {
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

  function walkTo(id, x) {
    const moved = Math.abs(x - (last.get(id) ?? x));
    strides.set(id, (strides.get(id) ?? 0) * 0.7 + Math.min(1, moved / 4) * 0.3);
    last.set(id, x);
    line.stand(id, x, DEFENSE_FLOOR + 40);
  }

  function bonkDragon(beat, clockMs) {
    if (!bonked.has(beat)) {
      bonked.add(beat);
      effects.impact(at(600, 200), clockMs, 48);
      dragon.play(DRAGON_CLIPS.hurt(0.5), clockMs);
    }
  }

  return {
    placeOf: ({ defenderId }) => line.headOf(defenderId),
    hop: line.hop,
    react: line.react,
    draw(ctx, { nowMs, clockMs, moves, verdicts }) {
      const held = blanketAt(layout, moves, nowMs);
      walkTo(leftId, rightId === undefined ? (held.left + held.right) / 2 : held.left - 20);
      if (rightId !== undefined) {
        walkTo(rightId, held.right + 20);
      }
      sharedCave().drawBehind(ctx, clockMs);
      dragon.advance(clockMs);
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
      line.draw(ctx, clockMs);
      drawBlanket(ctx, held, dent);
      effects.draw(ctx, clockMs);
    },
  };
}

function drawRock(ctx, layout, rock, verdict, nowMs) {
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

function drawBlanket(ctx, { left, right }, dent) {
  const sag = (right - left < 200 ? 46 : 22) + dent * 44;
  const brush = createBrush(ctx);
  const from = at(left, BLANKET_Y);
  const bend = at((left + right) / 2, BLANKET_Y + sag);
  const to = at(right, BLANKET_Y);
  const sheet = tube(from, bend, to, 24, 24);
  brush.solid(sheet, "#fff4dc");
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

const IMP_SCALE = 0.74;
const SPLAT_MS = 420;
const SWAT_MS = 240;

export function createImpsScene(setup, cast) {
  const layout = impsLayout(setup);
  const dragon = createWatcher(setup, () => ({ jaw: 0.2 }));
  const line = createLine(setup, cast, { scale: 0.76 });
  for (const { id, x } of layout.swatters) {
    line.stand(id, x, DEFENSE_FLOOR + 40);
  }
  return {
    placeOf({ defenderId, tone, beat, atMs }) {
      const imp = layout.imps[beat];
      return tone === "good" && imp !== undefined
        ? impPosition(layout, imp, atMs)
        : line.headOf(defenderId);
    },
    hop: line.hop,
    react: line.react,
    draw(ctx, { nowMs, clockMs, moves, verdicts }) {
      sharedCave().drawBehind(ctx, clockMs);
      dragon.advance(clockMs);
      dragon.draw(ctx, clockMs);
      line.draw(ctx, clockMs);
      layout.imps.forEach((imp, beat) => {
        if (nowMs >= imp.atMs) {
          drawFlyingImp(ctx, layout, imp, impFate(verdicts, beat), nowMs, clockMs + beat * 90);
        }
      });
      drawSwats(ctx, moves, nowMs);
      sharedCave().drawInFront(ctx);
    },
  };
}

function drawFlyingImp(ctx, layout, imp, fate, nowMs, clockMs) {
  if (fate !== undefined && !("swattedAtMs" in fate)) {
    return;
  }
  const splat = fate === undefined ? 0 : (nowMs - fate.swattedAtMs) / SPLAT_MS;
  if (splat >= 1) {
    return;
  }
  const flownMs = fate === undefined ? Math.min(nowMs, imp.atMs + imp.flightMs) : fate.swattedAtMs;
  const spot = impPosition(layout, imp, flownMs);
  const facing = imp.from.x < layout.swatters[imp.target].x ? -1 : 1;
  const near = (nowMs - imp.atMs) / imp.flightMs;
  ctx.save();
  ctx.translate(spot.x, spot.y + splat * splat * 190 - Math.sin(splat * Math.PI) * 50);
  ctx.rotate(splat * 9);
  ctx.scale(IMP_SCALE * facing, IMP_SCALE * (1 - splat * 0.4));
  ctx.globalAlpha = 1 - splat ** 3;
  const pose = {
    rootY: 0,
    lean: -0.15,
    claw: near * 1.2,
    jaw: 0.4 + near * 0.6,
    flap: 0,
    blink: splat > 0 ? 1 : 0,
  };
  ctx.translate(0, 16);
  IMP.draw(createBrush(ctx, IMP_SCALE), pose, clockMs);
  ctx.restore();
}

function drawSwats(ctx, moves, nowMs) {
  for (const move of Object.values(moves).flat()) {
    const share = (nowMs - move.atMs) / SWAT_MS;
    if (move.kind === "press" && share >= 0 && share < 1) {
      drawSwatter(ctx, move.at, share);
    }
  }
}

function drawSwatter(ctx, spot, share) {
  const brush = createBrush(ctx);
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - share) * 2.5);
  ctx.translate(spot.x, spot.y);
  ctx.rotate(-0.5 + Math.min(1, share * 4) * 0.5);
  brush.solid(svg("M-5 30 H5 L9 150 H-9 z"), "#a87445");
  const net = new Path2D();
  net.roundRect(-34, -38, 68, 72, 12);
  brush.solid(net, "#4fa8dc");
  brush.outline(svg("M-17 -34 V30 M0 -36 V32 M17 -34 V30 M-30 -18 H30 M-30 0 H30 M-30 16 H30"), 3);
  ctx.restore();
}

const BLOCKER_FEET = DEFENSE_FLOOR + 34;
const NOTICE_MS = 450;
const PUFFS = 22;
const SPLASH_FROM = 0.75;
const SHIELD_Y = BLOCKER_FEET - 162;
const LOW_BREATH = 0.3;

export function createFlameScene(setup, cast) {
  const layout = flameLayout(setup);
  const braced = new Set();
  let blowing = 0;
  let wanted = 0;
  let clock = 0;
  const dragon = createWatcher(setup, () => {
    blowing += (wanted - blowing) * 0.25;
    return {
      headY: -22 + blowing * 30,
      headX: 24 - blowing * 34 + Math.sin(clock / 22) * blowing * 3,
      headTurn: 0.25 - blowing * 0.45,
      jaw: blowing * 0.6,
      belly: (1 - blowing) * 10,
    };
  });
  const line = createLine(setup, cast, {
    scale: 0.76,
    postureOf: (id) =>
      braced.has(id)
        ? { emptyHanded: 1, hipY: 12, handRy: -104, handRx: -10, handLy: -108, handLx: 4, glare: 1 }
        : {},
  });
  for (const { id, x } of layout.blockers) {
    line.stand(id, x, BLOCKER_FEET);
  }
  return {
    placeOf: ({ defenderId }) => line.headOf(defenderId),
    hop: line.hop,
    react: line.react,
    draw(ctx, { nowMs, clockMs, moves }) {
      clock = clockMs;
      const burning = currentBurst(layout, nowMs);
      const coming = comingBurst(layout, nowMs, NOTICE_MS);
      const bracings = layout.blockers.map((_, lane) => bracingAt(layout, lane, moves, nowMs));
      wanted = burning === undefined ? 0 : 1;
      layout.blockers.forEach(({ id }, lane) =>
        bracings[lane].blocking ? braced.add(id) : braced.delete(id),
      );
      sharedCave().drawBehind(ctx, clockMs);
      layout.blockers.forEach(({ x }, lane) => {
        if (coming?.lanes.includes(lane)) {
          drawAimedCone(ctx, x, clockMs);
        }
      });
      dragon.advance(clockMs);
      dragon.draw(ctx, clockMs);
      line.draw(ctx, clockMs);
      layout.blockers.forEach(({ x }, lane) => {
        const { breath, blocking } = bracings[lane];
        if (blocking) {
          drawShield(ctx, x);
        }
        if (burning?.lanes.includes(lane)) {
          drawFire(ctx, x, blocking, clockMs);
        }
        if (coming?.lanes.includes(lane)) {
          const jolt = Math.abs(Math.sin(clockMs / 70)) * 10;
          drawWords(ctx, "!", at(x, SHIELD_Y - 66 - jolt), { size: 66, color: RED });
        }
        drawPill(
          ctx,
          x - 52,
          BLOCKER_FEET + 38,
          104,
          17,
          breath,
          breath < LOW_BREATH ? RED : "#7fc8f8",
        );
      });
    },
  };
}

function drawAimedCone(ctx, x, clockMs) {
  ctx.fillStyle = `rgba(255, 90, 60, ${0.24 + 0.14 * Math.sin(clockMs / 50)})`;
  ctx.fill(
    svg(
      `M${DRAGON_MOUTH.x - 8} ${DRAGON_MOUTH.y} L${DRAGON_MOUTH.x + 8} ${DRAGON_MOUTH.y} L${x + 62} ${BLOCKER_FEET} H${x - 62} z`,
    ),
  );
  ctx.fill(oval(x, BLOCKER_FEET, 66, 15));
}

function drawFire(ctx, x, blocked, clockMs) {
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
  ]) {
    ctx.fillStyle = color;
    for (const puff of puffs) {
      const radius = puff.radius + grow;
      if (radius > 1) {
        ctx.fill(oval(puff.x, puff.y, radius));
      }
    }
  }
}

function drawShield(ctx, x) {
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
  brush.solid(oval(x, SHIELD_Y - 3, 20, 11), "#aab4c8");
}
