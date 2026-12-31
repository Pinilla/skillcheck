import type { Point } from "../../game/geometry.ts";
import { at, createBrush, type Brush, type Canvas } from "./brush.ts";
import { createSprite, type Reach } from "./sprite.ts";

const STILL = {
  rootX: 0,
  rootY: 0,
  hipX: 0,
  hipY: 0,
  lean: 0,
  headTurn: 0,
  headX: 0,
  headY: 0,
  footLx: 0,
  footLy: 0,
  footRx: 0,
  footRy: 0,
  handLx: 0,
  handLy: 0,
  handRx: 0,
  handRy: 0,
  hatLift: 0,
  hatTurn: 0,
  tails: 0,
  squint: 0,
  blink: 0,
  mouth: 0,
  jaw: 0,
  brow: 0,
  glare: 0,
  hair: 0,
  belly: 0,
  wing: 0,
  tail: 0,
  claw: 0,
  run: 0,
  fallen: 0,
  tense: 0,
  gunTurn: 0,
  spin: 0,
  malletTurn: 0,
  clubTurn: 0,
  syringeTurn: 0,
  plunger: 0,
  emptyHanded: 0,
  tailElsewhere: 0,
};

export type Pose = typeof STILL;
export type PoseChange = Partial<Pose>;

export type Character = {
  reach: Reach;
  rest: PoseChange;
  idle(clockMs: number): PoseChange;
  shadow(ctx: Canvas, pose: Pose): void;
  draw(brush: Brush, pose: Pose, clockMs: number): void;
};

export type Cue = { at: number; run(nowMs: number): void };

export type Frame = { at: number; ease?: keyof typeof EASINGS; pose: PoseChange };

export type Clip = {
  frames: readonly [Frame, ...Frame[]];
  cues?: readonly Cue[];
  holds?: boolean;
};

export type ActorOptions = {
  character: Character;
  place: Point;
  scale: number;
  facing?: number;
  phase?: number;
  posture?: () => PoseChange;
};

export type Actor = {
  place: Point;
  play(clip: Clip, nowMs: number): void;
  pointAt(x: number, y: number): Point;
  draw(ctx: Canvas, nowMs: number): void;
};

const EASINGS = {
  smooth: (share: number) => share * share * (3 - 2 * share),
  snap: (share: number) => 1 - (1 - share) ** 4,
  windup: (share: number) => share * share,
  bounce: (share: number) => 1 - Math.cos(share * Math.PI * 2.5) * (1 - share) ** 2,
};
const JOINTS = Object.keys(STILL) as (keyof Pose)[];
const BLINK_EVERY_MS = 3400;
const BLINK_MS = 130;
const UNSEEN_CHANGE = 0.005;
const STRIDE_MS = 300;

export function createActor({
  character,
  place,
  scale,
  facing = 1,
  phase = 0,
  posture = () => ({}),
}: ActorOptions): Actor {
  const sprite = createSprite(character.reach);
  let clip: Clip | undefined;
  let clipStartMs = 0;
  let firedCues = 0;
  let lastHeld: PoseChange = {};

  function poseAt(nowMs: number, held: PoseChange): Pose {
    const offsets = clip === undefined ? {} : offsetsAt(clip.frames, nowMs - clipStartMs);
    const calm = 1 - (offsets.tense ?? 0);
    const idle = character.idle(nowMs + phase);
    const pose = poseWith(character.rest);
    for (const joint of JOINTS) {
      pose[joint] += (idle[joint] ?? 0) * calm + (offsets[joint] ?? 0) + (held[joint] ?? 0);
    }
    pose.blink = Math.max(pose.blink, isBlinking(nowMs + phase * 3) ? 1 : 0);
    return pose;
  }

  function fireCues(nowMs: number) {
    const playing = clip;
    const passedMs = nowMs - clipStartMs;
    while (clip === playing) {
      const cue = playing?.cues?.[firedCues];
      if (cue === undefined || passedMs < cue.at) {
        return;
      }
      firedCues += 1;
      cue.run(nowMs);
    }
  }

  function endClip(nowMs: number) {
    if (clip !== undefined && !clip.holds && nowMs - clipStartMs >= lastFrame(clip.frames).at) {
      clip = undefined;
    }
  }

  function drawFigure(ctx: Canvas, pose: Pose, nowMs: number) {
    character.draw(createBrush(ctx, scale), pose, nowMs + phase);
  }

  return {
    place,
    play(next, nowMs) {
      clip = next;
      clipStartMs = nowMs;
      firedCues = 0;
    },
    pointAt: (x, y) => at(place.x + x * scale * facing, place.y + y * scale),
    draw(ctx, nowMs) {
      fireCues(nowMs);
      endClip(nowMs);
      const held = posture();
      const isResting = clip === undefined && isSamePosture(held, lastHeld);
      const pose = poseAt(nowMs, held);
      lastHeld = held;
      ctx.save();
      ctx.translate(place.x + pose.rootX * facing, place.y);
      ctx.scale(scale * facing, scale);
      character.shadow(ctx, pose);
      ctx.translate(0, pose.rootY);
      if (isResting) {
        sprite.show(ctx, nowMs, (canvas) => drawFigure(canvas, pose, nowMs));
      } else {
        sprite.expire();
        drawFigure(ctx, pose, nowMs);
      }
      ctx.restore();
    },
  };
}

export function poseWith(change: PoseChange): Pose {
  return { ...STILL, ...change };
}

function isSamePosture(one: PoseChange, other: PoseChange): boolean {
  return JOINTS.every((joint) => Math.abs((one[joint] ?? 0) - (other[joint] ?? 0)) < UNSEEN_CHANGE);
}

function isBlinking(clockMs: number): boolean {
  return clockMs % BLINK_EVERY_MS < BLINK_MS;
}

function offsetsAt(frames: Clip["frames"], passedMs: number): PoseChange {
  if (passedMs <= 0) {
    return {};
  }
  const nextIndex = frames.findIndex((frame) => frame.at > passedMs);
  const next = frames[nextIndex];
  if (next === undefined) {
    return lastFrame(frames).pose;
  }
  const previous = frames[nextIndex - 1] ?? { at: 0, pose: {} };
  const share = (passedMs - previous.at) / (next.at - previous.at);
  return blended(previous.pose, next.pose, EASINGS[next.ease ?? "smooth"](share));
}

function lastFrame(frames: Clip["frames"]): Frame {
  return frames.at(-1) ?? frames[0];
}

function blended(from: PoseChange, to: PoseChange, share: number): PoseChange {
  const pose: PoseChange = {};
  for (const joint of JOINTS) {
    const start = from[joint] ?? 0;
    pose[joint] = start + ((to[joint] ?? 0) - start) * share;
  }
  return pose;
}

export function footShadow(
  ctx: Canvas,
  x: number,
  radiusX: number,
  radiusY: number,
  strength: number,
) {
  ctx.fillStyle = `rgba(12, 4, 20, ${strength})`;
  ctx.beginPath();
  ctx.ellipse(x, 0, Math.max(0, radiusX), Math.max(0, radiusY), 0, 0, Math.PI * 2);
  ctx.fill();
}

export function stridingFeet(
  pose: Pose,
  clockMs: number,
  stride: { length: number; lift: number },
): { left: Point; right: Point } {
  const phase = (clockMs / STRIDE_MS) * Math.PI * 2;
  const step = (x: number, y: number, shift: number) =>
    at(
      x + Math.cos(phase + shift) * stride.length * pose.run,
      y - Math.max(0, Math.sin(phase + shift)) * stride.lift * pose.run,
    );
  return {
    left: step(pose.footLx, pose.footLy, 0),
    right: step(pose.footRx, pose.footRy, Math.PI),
  };
}

export function wave(clockMs: number, periodMs: number, shift = 0): number {
  return Math.sin((clockMs / periodMs + shift) * Math.PI * 2);
}
