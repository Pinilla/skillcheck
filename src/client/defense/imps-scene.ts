import {
  DEFENSE_FLOOR,
  type DefenseSetup,
  type MovesByDefender,
} from "../../game/defenses/defense.ts";
import {
  impFate,
  impPosition,
  impsLayout,
  lightAt,
  rolesAt,
  type FlyingImp,
  type ImpFate,
  type ImpsLayout,
} from "../../game/defenses/imps.ts";
import { interpolate, type Point } from "../../game/geometry.ts";
import { poseWith, type PoseChange } from "../art/actor.ts";
import { at, createBrush, oval, svg, type Canvas } from "../art/brush.ts";
import { sharedCave } from "../art/cave.ts";
import { GOLD } from "../art/colors.ts";
import { IMP } from "../art/imp.ts";
import { HEIGHT, WIDTH, dim } from "../art/still.ts";
import {
  createDefenders,
  createWatchingDragon,
  type Cast,
  type DefenseFrame,
  type DefenseScene,
  type Status,
} from "./scene-parts.ts";

type Light = { spot: Point; radius: number };

const IMP_SCALE = 0.74;
const SPLAT_MS = 420;
const SWAT_MS = 240;
const DARKNESS = 0.8;
const LIGHT_FOLLOWS = 0.4;
const SWAP_NOTICE_MS = { before: 1000, after: 1300 };
const RAISED: PoseChange = { emptyHanded: 1, handRx: 8, handRy: -48 };
const RAISED_HAND = { person: at(46, -112), troll: at(96, -94) };
const EYES_FADE_NEAR = 0.55;

export function createImpsScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = impsLayout(setup);
  let bearerId = rolesAt(layout, 0)?.bearer.id;
  let spot = lightAt(layout, {}, 0);
  const dragon = createWatchingDragon(setup, () => ({ jaw: 0.2 }));
  const defenders = createDefenders(setup, cast, {
    scale: 0.76,
    postureOf: (id) => (id === bearerId ? RAISED : {}),
  });
  for (const { id, x } of layout.hunters) {
    defenders.stand(id, x, DEFENSE_FLOOR + 40);
  }

  function lanternOf(id: string): Point {
    const hand = cast.classOf(id) === "troll" ? RAISED_HAND.troll : RAISED_HAND.person;
    return defenders.pointOn(id, hand.x, hand.y);
  }

  function drawImps(ctx: Canvas, light: Light, frame: DefenseFrame) {
    const { nowMs, clockMs, verdicts } = frame;
    const seesEyes = cast.myId === undefined || cast.myId === bearerId;
    layout.imps.forEach((imp, beat) => {
      const fate = impFate(verdicts, beat);
      if (nowMs < imp.atMs) {
        return;
      }
      if (seesEyes && fate === undefined) {
        drawEyes(ctx, impPosition(layout, imp, nowMs), clockMs + beat * 400);
      }
      ctx.save();
      if (fate === undefined) {
        ctx.clip(oval(light.spot.x, light.spot.y, light.radius));
      }
      drawFlyingImp(ctx, layout, imp, fate, nowMs, clockMs + beat * 90);
      ctx.restore();
    });
  }

  return {
    placeOf({ defenderId, tone, beat, atMs }) {
      const imp = layout.imps[beat];
      return tone === "good" && imp !== undefined
        ? impPosition(layout, imp, atMs)
        : defenders.headOf(defenderId);
    },
    hop: defenders.hop,
    react: defenders.react,
    status: ({ nowMs }) => statusFor(layout, cast, nowMs),
    draw(ctx, frame) {
      const { nowMs, clockMs, moves } = frame;
      const bearer = rolesAt(layout, nowMs)?.bearer;
      bearerId = bearer?.id;
      const aimedAt = lightAt(layout, moves, nowMs);
      spot = interpolate(spot, aimedAt, bearerId === cast.myId ? 1 : LIGHT_FOLLOWS);
      const light = { spot, radius: bearer?.light ?? 0 };
      const lantern = lanternOf(bearerId ?? "");
      sharedCave().drawBehind(ctx, clockMs);
      dragon.draw(ctx, clockMs);
      drawShade(ctx, light);
      defenders.draw(ctx, clockMs);
      drawBeam(ctx, lantern, light);
      drawImps(ctx, light, frame);
      drawLantern(ctx, lantern, clockMs);
      drawSwats(ctx, moves, nowMs);
    },
  };
}

function statusFor(layout: ImpsLayout, { myId }: Cast, nowMs: number): Status {
  const roles = rolesAt(layout, nowMs);
  const alone = layout.hunters.length === 1;
  if (roles === undefined || alone || !layout.hunters.some(({ id }) => id === myId)) {
    return {};
  }
  const swatting = roles.swatter.id === myId;
  const hint = swatting ? "Swat what the light shows" : "Shine it on their eyes";
  const role = swatting ? "You swat!" : "You have the lantern!";
  const sinceSwapMs = nowMs - layout.swapAtMs;
  if (sinceSwapMs >= -SWAP_NOTICE_MS.before && sinceSwapMs < 0) {
    return { hint, signal: "Get ready to swap!" };
  }
  const fresh = nowMs < SWAP_NOTICE_MS.after;
  const swapped = sinceSwapMs >= 0 && sinceSwapMs < SWAP_NOTICE_MS.after;
  return { hint, signal: fresh || swapped ? role : "" };
}

function drawShade(ctx: Canvas, { spot, radius }: Light) {
  const shade = new Path2D();
  shade.rect(0, 0, WIDTH, HEIGHT);
  shade.addPath(oval(spot.x, spot.y, radius));
  ctx.fillStyle = `rgba(8, 3, 16, ${DARKNESS})`;
  ctx.fill(shade, "evenodd");
  dim(ctx, 0.12);
}

function drawBeam(ctx: Canvas, from: Point, { spot, radius }: Light) {
  const heading = Math.atan2(spot.y - from.y, spot.x - from.x) + Math.PI / 2;
  const side = at(Math.cos(heading) * radius, Math.sin(heading) * radius);
  ctx.fillStyle = "rgba(255, 226, 140, 0.13)";
  ctx.fill(
    svg(
      `M${from.x} ${from.y} L${spot.x + side.x} ${spot.y + side.y} L${spot.x - side.x} ${spot.y - side.y} z`,
    ),
  );
  ctx.fill(oval(spot.x, spot.y, radius));
  ctx.strokeStyle = "rgba(255, 236, 170, 0.75)";
  ctx.lineWidth = 4;
  ctx.stroke(oval(spot.x, spot.y, radius));
}

function drawLantern(ctx: Canvas, { x, y }: Point, clockMs: number) {
  const brush = createBrush(ctx);
  const glow = 26 + Math.sin(clockMs / 130) * 3;
  ctx.fillStyle = "rgba(255, 214, 110, 0.35)";
  ctx.fill(oval(x, y + 4, glow));
  brush.outline(svg(`M${x - 8} ${y - 12} Q${x} ${y - 30} ${x + 8} ${y - 12}`), 4);
  brush.solid(oval(x, y + 4, 13, 15), GOLD);
  brush.solid(svg(`M${x - 14} ${y - 8} H${x + 14} L${x + 9} ${y - 16} H${x - 9} z`), "#8a5a34");
  brush.solid(svg(`M${x - 14} ${y + 16} H${x + 14} V${y + 23} H${x - 14} z`), "#8a5a34");
}

function drawEyes(ctx: Canvas, { x, y }: Point, clockMs: number) {
  const open = clockMs % 1300 < 90 ? 0.15 : 1;
  ctx.globalAlpha = EYES_FADE_NEAR + 0.35 * Math.sin(clockMs / 180) ** 2;
  ctx.fillStyle = "#ffd84a";
  for (const side of [-1, 1]) {
    ctx.fill(oval(x + side * 9, y - 12, 6.5, 8 * open, side * 0.35));
  }
  ctx.globalAlpha = 1;
}

function drawFlyingImp(
  ctx: Canvas,
  layout: ImpsLayout,
  imp: FlyingImp,
  fate: ImpFate,
  nowMs: number,
  clockMs: number,
) {
  if (fate !== undefined && !("swattedAtMs" in fate)) {
    return;
  }
  const splat = fate === undefined ? 0 : (nowMs - fate.swattedAtMs) / SPLAT_MS;
  if (splat >= 1) {
    return;
  }
  const flownMs = fate === undefined ? Math.min(nowMs, imp.atMs + imp.flightMs) : fate.swattedAtMs;
  const spot = impPosition(layout, imp, flownMs);
  const facing = imp.from.x < (layout.hunters[imp.target]?.x ?? 0) ? -1 : 1;
  const near = (nowMs - imp.atMs) / imp.flightMs;
  ctx.save();
  ctx.translate(spot.x, spot.y + splat * splat * 190 - Math.sin(splat * Math.PI) * 50);
  ctx.rotate(splat * 9);
  ctx.scale(IMP_SCALE * facing, IMP_SCALE * (1 - splat * 0.4));
  ctx.globalAlpha = 1 - splat ** 3;
  const pose = poseWith({
    lean: -0.15,
    claw: near * 1.2,
    jaw: 0.4 + near * 0.6,
    blink: splat > 0 ? 1 : 0,
  });
  ctx.translate(0, 16);
  IMP.draw(createBrush(ctx, IMP_SCALE), pose, clockMs);
  ctx.restore();
}

function drawSwats(ctx: Canvas, moves: MovesByDefender, nowMs: number) {
  for (const move of Object.values(moves).flat()) {
    const share = (nowMs - move.atMs) / SWAT_MS;
    if (move.kind === "press" && share >= 0 && share < 1) {
      drawSwatter(ctx, move.at, share);
    }
  }
}

function drawSwatter(ctx: Canvas, spot: Point, share: number) {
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
