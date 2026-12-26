import { INK, createBrush, svg } from "./brush.js";

const GRAVITY = 900;
const CHARMS = {
  cross: {
    color: "#6fe07a",
    path: svg("M-5 -15 h10 v10 h10 v10 h-10 v10 h-10 v-10 h-10 v-10 h10 z"),
  },
  note: {
    color: "#c79bff",
    path: svg("M-2 8 V-18 L16 -23 V-13 L4 -10 V10 Q2 18 -7 17 Q-15 15 -12 8 Q-8 4 -2 8 z"),
  },
  puck: {
    color: "#f2c14e",
    path: svg("M0 -18 L5 -6 L18 -5 L8 3 L12 16 L0 9 L-12 16 L-8 3 L-18 -5 L-5 -6 z"),
  },
};

export function createEffects() {
  let particles = [];
  let texts = [];
  let bursts = [];
  let charms = [];
  let shake = { startMs: 0, ms: 1, size: 0 };

  function spray(
    at,
    nowMs,
    { count, colors, speed, angle, spread, size, lifeMs, gravity, grows = false },
  ) {
    for (let index = 0; index < count; index++) {
      const heading = angle + (Math.random() - 0.5) * spread;
      const pace = speed * (0.4 + Math.random() * 0.8);
      particles.push({
        x: at.x,
        y: at.y,
        speedX: Math.cos(heading) * pace,
        speedY: Math.sin(heading) * pace,
        size: size * (0.5 + Math.random() * 0.8),
        color: colors[index % colors.length],
        startMs: nowMs,
        lifeMs: lifeMs * (0.6 + Math.random() * 0.6),
        gravity,
        grows,
      });
    }
  }

  return {
    impact(at, nowMs, size = 60) {
      bursts.push({ at, startMs: nowMs, ms: 190, size, kind: "star" });
      spray(at, nowMs, {
        count: 12,
        colors: ["#fff4c9", "#f2c14e", "#ff8a2b"],
        speed: 380,
        angle: 0,
        spread: Math.PI * 2,
        size: 6,
        lifeMs: 420,
        gravity: GRAVITY,
      });
    },
    dust(at, nowMs) {
      for (const angle of [Math.PI + 0.25, -0.25]) {
        spray(at, nowMs, {
          count: 9,
          colors: ["#a07a94", "#c29bab", "#7d5a78"],
          speed: 260,
          angle,
          spread: 0.7,
          size: 15,
          lifeMs: 620,
          gravity: -60,
        });
      }
    },
    muzzle(at, nowMs) {
      bursts.push({ at, startMs: nowMs, ms: 110, size: 46, kind: "star" });
    },
    tracer(from, to, nowMs) {
      bursts.push({ at: from, to, startMs: nowMs, ms: 120, size: 7, kind: "tracer" });
    },
    fireBreath(from, to, nowMs) {
      spray(from, nowMs, {
        count: 7,
        colors: ["#ffe07a", "#ff8a2b", "#e8452f"],
        speed: 860,
        angle: Math.atan2(to.y - from.y, to.x - from.x),
        spread: 0.34,
        size: 34,
        lifeMs: 700,
        gravity: -80,
        grows: true,
      });
    },
    send(kind, from, to, startMs, { ms = 620, arc = 60 } = {}) {
      charms.push({ kind, from, to, startMs, ms, arc });
    },
    say(at, nowMs, text, color, size = 34) {
      texts.push({ at, startMs: nowMs, text, color, size });
    },
    shake(nowMs, size, ms = 320) {
      shake = { startMs: nowMs, ms, size };
    },
    shakeOffset(nowMs) {
      const left = Math.max(0, 1 - (nowMs - shake.startMs) / shake.ms);
      const size = shake.size * left * left;
      return { x: Math.sin(nowMs / 13) * size, y: Math.cos(nowMs / 17) * size };
    },
    draw(ctx, nowMs) {
      particles = particles.filter(({ startMs, lifeMs }) => nowMs - startMs < lifeMs);
      bursts = bursts.filter(({ startMs, ms }) => nowMs - startMs < ms);
      texts = texts.filter(({ startMs }) => nowMs - startMs < 1100);
      particles.forEach((particle) => drawParticle(ctx, particle, nowMs));
      charms = charms.filter(({ startMs, ms }) => nowMs - startMs < ms);
      charms
        .filter(({ startMs }) => nowMs >= startMs)
        .forEach((charm) => drawCharm(ctx, charm, nowMs));
      bursts.forEach((burst) => drawBurst(ctx, burst, nowMs));
      texts.forEach((text) => drawText(ctx, text, nowMs));
    },
  };
}

function drawCharm(ctx, { kind, from, to, startMs, ms, arc }, nowMs) {
  const share = (nowMs - startMs) / ms;
  const size = Math.min(1, share * 6) * Math.min(1, (1 - share) * 5);
  ctx.save();
  ctx.translate(
    from.x + (to.x - from.x) * share,
    from.y + (to.y - from.y) * share - Math.sin(share * Math.PI) * arc,
  );
  ctx.rotate(Math.sin(share * 9) * 0.25);
  ctx.scale(size, size);
  createBrush(ctx).solid(CHARMS[kind].path, CHARMS[kind].color);
  ctx.restore();
}

function drawParticle(ctx, particle, nowMs) {
  const seconds = (nowMs - particle.startMs) / 1000;
  const share = (nowMs - particle.startMs) / particle.lifeMs;
  const x = particle.x + particle.speedX * seconds * (1 - share * 0.4);
  const y = particle.y + particle.speedY * seconds + (particle.gravity * seconds * seconds) / 2;
  ctx.globalAlpha = 1 - share * share;
  ctx.fillStyle = particle.color;
  ctx.beginPath();
  ctx.arc(x, y, particleSize(particle, share), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function particleSize({ size, grows }, share) {
  return grows ? size * (0.2 + share * 0.9) : size * Math.max(0, 1 - share * 0.7);
}

function drawBurst(ctx, burst, nowMs) {
  const share = (nowMs - burst.startMs) / burst.ms;
  if (burst.kind === "tracer") {
    drawTracer(ctx, burst, share);
    return;
  }
  ctx.save();
  ctx.translate(burst.at.x, burst.at.y);
  ctx.rotate(share * 0.5);
  const size = burst.size * (0.6 + share * 0.6);
  drawStar(ctx, size, "#f2c14e", true);
  drawStar(ctx, size * 0.6, "#fffbe8", false);
  ctx.restore();
}

function drawStar(ctx, size, color, outlined) {
  ctx.beginPath();
  for (let point = 0; point < 16; point++) {
    const radius = point % 2 === 0 ? size : size * 0.48;
    const angle = (point / 16) * Math.PI * 2;
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (outlined) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.stroke();
  }
}

function drawTracer(ctx, { at, to, size }, share) {
  const start = share * 0.8;
  ctx.strokeStyle = `rgba(255, 244, 200, ${1 - share})`;
  ctx.lineWidth = size;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(at.x + (to.x - at.x) * start, at.y + (to.y - at.y) * start);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

function drawText(ctx, { at, startMs, text, color, size }, nowMs) {
  const share = (nowMs - startMs) / 1100;
  const pop = Math.min(1, share * 9);
  const scale = pop * (1 + Math.max(0, 0.35 - share * 2));
  ctx.save();
  ctx.translate(at.x, at.y - Math.sqrt(share) * 52);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, (1 - share) * 3);
  ctx.font = `900 ${size}px "Trebuchet MS", "Arial Black", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.26;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
