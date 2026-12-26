import { ARENA } from "../../game/arena.ts";
import { clampToUnit, type Point } from "../../game/geometry.ts";
import { INK, createBrush, svg, type Canvas } from "./brush.ts";
import { drawWords, widthOf } from "./words.ts";

export type CharmKind = keyof typeof CHARMS;

export type VisualEffects = {
  impact(at: Point, nowMs: number, size: number): void;
  dust(at: Point, nowMs: number): void;
  muzzle(at: Point, nowMs: number): void;
  tracer(from: Point, to: Point, nowMs: number): void;
  send(
    kind: CharmKind,
    from: Point,
    to: Point,
    startMs: number,
    flight?: { ms?: number; arc?: number },
  ): void;
  say(at: Point, startMs: number, text: string, color: string, size: number): void;
  shake(nowMs: number, size: number, ms?: number): void;
  shakeOffset(nowMs: number): Point;
  draw(ctx: Canvas, nowMs: number): void;
};

type Timed = { startMs: number; ms: number };

type Particle = Timed & {
  from: Point;
  speed: Point;
  size: number;
  color: string;
  gravity: number;
};

type Spray = {
  count: number;
  colors: readonly string[];
  speed: number;
  angle: number;
  spread: number;
  size: number;
  ms: number;
  gravity: number;
};

type Flash = Timed & { at: Point; size: number };
type Tracer = Timed & { from: Point; to: Point };
type Charm = Timed & { kind: CharmKind; from: Point; to: Point; arc: number };
type Saying = Timed & { at: Point; text: string; color: string; size: number };

const CHARMS = {
  cross: {
    color: "#6fe07a",
    shape: "M-5 -15 h10 v10 h10 v10 h-10 v10 h-10 v-10 h-10 v-10 h10 z",
  },
  poison: {
    color: "#b6e04a",
    shape: "M0 -17 Q13 0 12 6 A12 12 0 0 1 -12 6 Q-13 0 0 -17 z",
  },
  note: {
    color: "#c79bff",
    shape: "M-2 8 V-18 L16 -23 V-13 L4 -10 V10 Q2 18 -7 17 Q-15 15 -12 8 Q-8 4 -2 8 z",
  },
  puck: {
    color: "#f2c14e",
    shape: "M0 -18 L5 -6 L18 -5 L8 3 L12 16 L0 9 L-12 16 L-8 3 L-18 -5 L-5 -6 z",
  },
};
const SPARKS: Spray = {
  count: 12,
  colors: ["#fff4c9", "#f2c14e", "#ff8a2b"],
  speed: 380,
  angle: 0,
  spread: Math.PI * 2,
  size: 6,
  ms: 420,
  gravity: 900,
};
const DUST: Omit<Spray, "angle"> = {
  count: 9,
  colors: ["#a07a94", "#c29bab", "#7d5a78"],
  speed: 260,
  spread: 0.7,
  size: 15,
  ms: 620,
  gravity: -60,
};
const SAYING_MS = 1200;
const SAYING_RISE = 52;
const EDGE_MARGIN = 14;
const TRACER_WIDTH = 7;
const STAR_POINTS = 16;

export function createEffects(): VisualEffects {
  let particles: Particle[] = [];
  let sayings: Saying[] = [];
  let flashes: Flash[] = [];
  let tracers: Tracer[] = [];
  let charms: Charm[] = [];
  let shake = { startMs: 0, ms: 1, size: 0 };

  function spray(from: Point, startMs: number, spec: Spray) {
    for (let index = 0; index < spec.count; index++) {
      particles.push(createParticle(from, startMs, spec, index));
    }
  }

  function forgetFinished(nowMs: number) {
    const isUnfinished = ({ startMs, ms }: Timed) => nowMs - startMs < ms;
    particles = particles.filter(isUnfinished);
    flashes = flashes.filter(isUnfinished);
    tracers = tracers.filter(isUnfinished);
    charms = charms.filter(isUnfinished);
    sayings = sayings.filter(isUnfinished);
  }

  return {
    impact(at, nowMs, size) {
      flashes.push({ at, startMs: nowMs, ms: 190, size });
      spray(at, nowMs, SPARKS);
    },
    dust(at, nowMs) {
      for (const angle of [Math.PI + 0.25, -0.25]) {
        spray(at, nowMs, { ...DUST, angle });
      }
    },
    muzzle(at, nowMs) {
      flashes.push({ at, startMs: nowMs, ms: 110, size: 46 });
    },
    tracer(from, to, nowMs) {
      tracers.push({ from, to, startMs: nowMs, ms: 120 });
    },
    send(kind, from, to, startMs, { ms = 620, arc = 60 } = {}) {
      charms.push({ kind, from, to, startMs, ms, arc });
    },
    say(at, startMs, text, color, size) {
      sayings.push({ at, startMs, ms: SAYING_MS, text, color, size });
    },
    shake(nowMs, size, ms = 320) {
      shake = { startMs: nowMs, ms, size };
    },
    shakeOffset(nowMs) {
      const left = clampToUnit(1 - (nowMs - shake.startMs) / shake.ms);
      const size = shake.size * left * left;
      return { x: Math.sin(nowMs / 13) * size, y: Math.cos(nowMs / 17) * size };
    },
    draw(ctx, nowMs) {
      forgetFinished(nowMs);
      const isStarted = ({ startMs }: Timed) => nowMs >= startMs;
      particles.forEach((particle) => drawParticle(ctx, particle, nowMs));
      charms.filter(isStarted).forEach((charm) => drawCharm(ctx, charm, nowMs));
      tracers.forEach((tracer) => drawTracer(ctx, tracer, nowMs));
      flashes.forEach((flash) => drawFlash(ctx, flash, nowMs));
      sayings.filter(isStarted).forEach((saying) => drawSaying(ctx, saying, nowMs));
    },
  };
}

function createParticle(from: Point, startMs: number, spec: Spray, index: number): Particle {
  const heading = spec.angle + (Math.random() - 0.5) * spec.spread;
  const pace = spec.speed * (0.4 + Math.random() * 0.8);
  return {
    from,
    speed: { x: Math.cos(heading) * pace, y: Math.sin(heading) * pace },
    size: spec.size * (0.5 + Math.random() * 0.8),
    color: spec.colors[index % spec.colors.length] ?? INK,
    startMs,
    ms: spec.ms * (0.6 + Math.random() * 0.6),
    gravity: spec.gravity,
  };
}

function shareOf({ startMs, ms }: Timed, nowMs: number): number {
  return (nowMs - startMs) / ms;
}

function drawCharm(ctx: Canvas, charm: Charm, nowMs: number) {
  const { from, to, arc } = charm;
  const share = shareOf(charm, nowMs);
  const size = Math.min(1, share * 6) * Math.min(1, (1 - share) * 5);
  const { shape, color } = CHARMS[charm.kind];
  ctx.save();
  ctx.translate(
    from.x + (to.x - from.x) * share,
    from.y + (to.y - from.y) * share - Math.sin(share * Math.PI) * arc,
  );
  ctx.rotate(Math.sin(share * 9) * 0.25);
  ctx.scale(size, size);
  createBrush(ctx).solid(svg(shape), color);
  ctx.restore();
}

function drawParticle(ctx: Canvas, particle: Particle, nowMs: number) {
  const { from, speed, gravity } = particle;
  const seconds = Math.max(0, nowMs - particle.startMs) / 1000;
  const share = shareOf(particle, nowMs);
  ctx.globalAlpha = 1 - share * share;
  ctx.fillStyle = particle.color;
  ctx.beginPath();
  ctx.arc(
    from.x + speed.x * seconds * (1 - share * 0.4),
    from.y + speed.y * seconds + (gravity * seconds * seconds) / 2,
    particle.size * (1 - share * 0.7),
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawFlash(ctx: Canvas, flash: Flash, nowMs: number) {
  const share = shareOf(flash, nowMs);
  const size = flash.size * (0.6 + share * 0.6);
  ctx.save();
  ctx.translate(flash.at.x, flash.at.y);
  ctx.rotate(share * 0.5);
  createBrush(ctx).solid(star(size), "#f2c14e");
  createBrush(ctx).flat(star(size * 0.6), "#fffbe8");
  ctx.restore();
}

function star(size: number): Path2D {
  const path = new Path2D();
  for (let point = 0; point < STAR_POINTS; point++) {
    const radius = point % 2 === 0 ? size : size * 0.48;
    const angle = (point / STAR_POINTS) * Math.PI * 2;
    path.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  path.closePath();
  return path;
}

function drawTracer(ctx: Canvas, tracer: Tracer, nowMs: number) {
  const { from, to } = tracer;
  const share = shareOf(tracer, nowMs);
  const passed = share * 0.8;
  ctx.strokeStyle = `rgba(255, 244, 200, ${1 - share})`;
  ctx.lineWidth = TRACER_WIDTH;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(from.x + (to.x - from.x) * passed, from.y + (to.y - from.y) * passed);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

function drawSaying(ctx: Canvas, saying: Saying, nowMs: number) {
  const { at, text, color, size } = saying;
  const share = shareOf(saying, nowMs);
  const scale = Math.min(1, share * 9) * (1 + Math.max(0, 0.35 - share * 2));
  const x = keptInside(at.x, widthOf(ctx, text, size));
  ctx.save();
  ctx.translate(x, Math.max(size, at.y - Math.sqrt(share) * SAYING_RISE));
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, (1 - share) * 3);
  drawWords(ctx, text, { x: 0, y: 0 }, { size, color });
  ctx.restore();
}

function keptInside(x: number, width: number): number {
  const reach = width / 2 + EDGE_MARGIN;
  return Math.min(ARENA.width - reach, Math.max(reach, x));
}
