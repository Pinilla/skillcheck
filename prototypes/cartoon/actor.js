import { at, createBrush } from "./brush.js";

const EASINGS = {
  smooth: (share) => share * share * (3 - 2 * share),
  snap: (share) => 1 - (1 - share) ** 4,
  windup: (share) => share * share,
  bounce: (share) => 1 - Math.cos(share * Math.PI * 2.5) * (1 - share) ** 2,
};
const BLINK_EVERY_MS = 3400;
const BLINK_MS = 130;
const STRIDE_MS = 300;

export function createActor({
  character,
  place,
  scale,
  facing = 1,
  phase = 0,
  footwork = () => ({}),
}) {
  let clip;
  let clipStartMs = 0;
  let firedCues = 0;

  function clipOffsets(nowMs) {
    if (clip === undefined) {
      return {};
    }
    return offsetsAt(clip.frames, nowMs - clipStartMs);
  }

  function poseAt(nowMs) {
    const offsets = clipOffsets(nowMs);
    const calm = 1 - (offsets.tense ?? 0);
    const idle = character.idle(nowMs + phase);
    const pose = { ...character.rest };
    for (const [joint, amount] of Object.entries(idle)) {
      pose[joint] = (pose[joint] ?? 0) + amount * calm;
    }
    for (const [joint, amount] of [...Object.entries(offsets), ...Object.entries(footwork())]) {
      pose[joint] = (pose[joint] ?? 0) + amount;
    }
    pose.blink = Math.max(pose.blink ?? 0, isBlinking(nowMs + phase * 3) ? 1 : 0);
    return pose;
  }

  return {
    place,
    play(next, nowMs) {
      clip = next;
      clipStartMs = nowMs;
      firedCues = 0;
    },
    pointAt: (x, y) => at(place.x + x * scale * facing, place.y + y * scale),
    isBusy: () => clip !== undefined,
    advance(nowMs) {
      if (clip === undefined) {
        return;
      }
      const cues = clip.cues ?? [];
      const passedMs = nowMs - clipStartMs;
      while (clip !== undefined && firedCues < cues.length && passedMs >= cues[firedCues].at) {
        const cue = cues[firedCues];
        firedCues += 1;
        cue.run(nowMs);
      }
      const lastFrame = clip.frames[clip.frames.length - 1];
      if (!clip.holds && passedMs >= lastFrame.at) {
        clip = undefined;
      }
    },
    draw(ctx, nowMs) {
      const pose = poseAt(nowMs);
      ctx.save();
      ctx.translate(place.x + (pose.rootX ?? 0) * facing, place.y);
      ctx.scale(scale * facing, scale);
      character.shadow(ctx, pose);
      ctx.translate(0, pose.rootY ?? 0);
      character.draw(createBrush(ctx, scale), pose, nowMs + phase);
      ctx.restore();
    },
  };
}

function isBlinking(clockMs) {
  return clockMs % BLINK_EVERY_MS < BLINK_MS;
}

function offsetsAt(frames, passedMs) {
  const nextIndex = frames.findIndex((frame) => frame.at > passedMs);
  if (nextIndex < 0) {
    return frames[frames.length - 1].pose;
  }
  const next = frames[nextIndex];
  const previous = frames[nextIndex - 1] ?? { at: 0, pose: {} };
  const share = (passedMs - previous.at) / (next.at - previous.at);
  return blended(previous.pose, next.pose, EASINGS[next.ease ?? "smooth"](share));
}

function blended(from, to, share) {
  const joints = new Set([...Object.keys(from), ...Object.keys(to)]);
  return Object.fromEntries(
    [...joints].map((joint) => {
      const start = from[joint] ?? 0;
      return [joint, start + ((to[joint] ?? 0) - start) * share];
    }),
  );
}

export function footShadow(ctx, x, radiusX, radiusY, strength) {
  ctx.fillStyle = `rgba(12, 4, 20, ${strength})`;
  ctx.beginPath();
  ctx.ellipse(x, 0, Math.max(0, radiusX), Math.max(0, radiusY), 0, 0, Math.PI * 2);
  ctx.fill();
}

export function stridingFeet(pose, clockMs, stride) {
  const run = pose.run ?? 0;
  const phase = (clockMs / STRIDE_MS) * Math.PI * 2;
  const step = (x, y, shift) =>
    at(
      x + Math.cos(phase + shift) * stride.length * run,
      y - Math.max(0, Math.sin(phase + shift)) * stride.lift * run,
    );
  return {
    left: step(pose.footLx, pose.footLy, 0),
    right: step(pose.footRx, pose.footRy, Math.PI),
  };
}

export function wave(clockMs, periodMs, shift = 0) {
  return Math.sin((clockMs / periodMs + shift) * Math.PI * 2);
}
