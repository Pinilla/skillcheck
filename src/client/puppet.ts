import { Container, Graphics, type Sprite } from "pixi.js";
import { clampToUnit, type Point } from "../game/geometry.ts";
import type { Motion } from "../game/fight/state.ts";
import { PALETTE } from "./palette.ts";
import { spriteOf, textureOf, type SpriteName } from "./sprites.ts";

export type PuppetMove = Motion["how"];

export type Puppet = {
  view: Container;
  standAt(point: Point): void;
  floatAbove(height: number): void;
  faceLeft(): void;
  dressAs(sprite: SpriteName): void;
  play(move: PuppetMove, nowMs: number): void;
  setFallen(fallen: boolean): void;
  setRestless(restless: boolean): void;
  animate(nowMs: number): void;
};

type Pose = { x: number; y: number; turn: number; wide: number; tall: number; tint: number };

type PlayedMove = { move: PuppetMove; startMs: number };

const MOVE_MS: Record<PuppetMove, number> = { hop: 520, lunge: 520, flinch: 480, rear: 900 };
const WHITE = 0xffffff;
const HURT_TINT = 0xff8a80;
const FALL_MS = 450;
const STOMP_MS = 850;
const BREATH_MS = 2600;
const SWAY_MS = 3900;
const SHADOW_ALPHA = 0.35;

let puppetsMade = 0;

export function createPuppet(sprite: SpriteName, size: number): Puppet {
  const view = new Container();
  const shadow = drawShadow(size);
  const body = new Container();
  const figure = spriteOf(sprite, size, size);
  const phase = puppetsMade++ * 1.7;
  let moves: PlayedMove[] = [];
  let dressed = sprite;
  let facing = 1;
  let height = 0;
  let restless = false;
  let fallen = false;
  let fallShare = 0;
  let animatedAtMs: number | undefined;

  figure.anchor.set(0.5, 1);
  body.addChild(figure);
  view.addChild(shadow, body);

  function advanceFall(nowMs: number) {
    const step = animatedAtMs === undefined ? 1 : (nowMs - animatedAtMs) / FALL_MS;
    fallShare = clampToUnit(fallShare + (fallen ? step : -step));
    animatedAtMs = nowMs;
  }

  return {
    view,
    standAt: ({ x, y }) => view.position.set(x, y),
    floatAbove(raised) {
      height = raised;
    },
    faceLeft() {
      facing = -1;
    },
    dressAs(next) {
      if (next !== dressed) {
        dressed = next;
        figure.texture = textureOf(next);
        figure.setSize(size, size);
      }
    },
    play(move, nowMs) {
      moves.push({ move, startMs: nowMs });
    },
    setFallen(next) {
      fallen = next;
    },
    setRestless(next) {
      restless = next;
    },
    animate(nowMs) {
      advanceFall(nowMs);
      moves = moves.filter(({ move, startMs }) => nowMs - startMs < MOVE_MS[move]);
      const pose = idlePose(nowMs + phase * 1000, 1 - fallShare);
      if (restless && !fallen) {
        addStomp(pose, nowMs, size);
      }
      for (const { move, startMs } of moves) {
        addMove(pose, move, (nowMs - startMs) / MOVE_MS[move], size);
      }
      addFall(pose, fallShare, size);
      applyPose(body, figure, pose, facing);
      body.y -= height;
      shadow.scale.set(Math.max(0.4, 1 - (height + Math.max(0, -pose.y)) / (size * 1.6)));
    },
  };
}

function drawShadow(size: number): Graphics {
  return new Graphics()
    .ellipse(0, -2, size * 0.34, size * 0.075)
    .fill({ color: PALETTE.darkness, alpha: SHADOW_ALPHA });
}

function idlePose(clockMs: number, liveliness: number): Pose {
  const breath = Math.sin((clockMs / BREATH_MS) * Math.PI * 2) * liveliness;
  const sway = Math.sin((clockMs / SWAY_MS) * Math.PI * 2) * liveliness;
  return {
    x: 0,
    y: 0,
    turn: sway * 0.035,
    wide: 1 - breath * 0.018,
    tall: 1 + breath * 0.03,
    tint: WHITE,
  };
}

function addStomp(pose: Pose, nowMs: number, size: number) {
  const step = Math.sin((nowMs / STOMP_MS) * Math.PI);
  pose.y -= Math.abs(step) * size * 0.035;
  pose.turn += Math.sign(Math.sin((nowMs / STOMP_MS) * Math.PI)) * Math.abs(step) * 0.05;
}

function addMove(pose: Pose, move: PuppetMove, share: number, size: number) {
  const arc = Math.sin(clampToUnit(share) * Math.PI);
  switch (move) {
    case "hop":
      pose.y -= arc * size * 0.28;
      pose.tall += (arc - 0.5) * 0.12;
      pose.wide -= (arc - 0.5) * 0.1;
      return;
    case "lunge":
      pose.x += arc * size * 0.75;
      pose.y -= arc * size * 0.12;
      pose.turn += arc * 0.28;
      return;
    case "flinch":
      pose.x += Math.sin(share * Math.PI * 7) * (1 - share) * size * 0.09 - arc * size * 0.08;
      pose.turn -= arc * 0.16;
      pose.tint = share < 0.6 ? HURT_TINT : pose.tint;
      return;
    case "rear":
      pose.turn -= arc * 0.2;
      pose.tall += arc * 0.12;
      pose.x -= arc * size * 0.05;
      return;
  }
}

function addFall(pose: Pose, share: number, size: number) {
  pose.turn -= share * (Math.PI / 2);
  pose.x += share * size * 0.45;
  pose.y -= share * size * 0.28;
  if (share === 1) {
    pose.tint = PALETTE.downed;
  }
}

function applyPose(body: Container, figure: Sprite, pose: Pose, facing: number) {
  body.position.set(pose.x * facing, pose.y);
  body.rotation = pose.turn * facing;
  body.scale.set(pose.wide * facing, pose.tall);
  figure.tint = pose.tint;
}
