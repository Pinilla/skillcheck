export const INK = "#1c1226";

const OUTLINE = 4.5;
const LIGHT_SHIFT = { x: -5, y: -6 };
const CURVE_STEPS = 10;

export function createBrush(ctx, scale = 1) {
  const line = OUTLINE / Math.sqrt(scale);
  const light = { x: LIGHT_SHIFT.x / scale, y: LIGHT_SHIFT.y / scale };

  function outline(path, width = line) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke(path);
  }

  function shaded(path, color) {
    ctx.fillStyle = darker(color);
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    ctx.translate(light.x, light.y);
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  }

  return {
    ctx,
    line,
    outline,
    shaded,
    solid(path, color) {
      shaded(path, color);
      outline(path);
    },
    flat(path, color) {
      ctx.fillStyle = color;
      ctx.fill(path);
    },
    fused(paths, color) {
      for (const path of paths) {
        outline(path, line * 2);
      }
      for (const path of paths) {
        ctx.fillStyle = darker(color);
        ctx.fill(path);
      }
      for (const path of paths) {
        shadedInside(path, color);
      }
    },
    inside(path, draw) {
      ctx.save();
      ctx.clip(path);
      draw();
      ctx.restore();
    },
    turned(pivot, angle, draw) {
      ctx.save();
      ctx.translate(pivot.x, pivot.y);
      ctx.rotate(angle);
      draw();
      ctx.restore();
    },
  };

  function shadedInside(path, color) {
    ctx.save();
    ctx.clip(path);
    ctx.translate(light.x, light.y);
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  }
}

export function at(x, y) {
  return { x, y };
}

export function blob(points) {
  const path = new Path2D();
  const corners = points.map(([x, y]) => at(x, y));
  const count = corners.length;
  const start = middle(corners[count - 1], corners[0]);
  path.moveTo(start.x, start.y);
  corners.forEach((corner, index) => {
    const next = middle(corner, corners[(index + 1) % count]);
    path.quadraticCurveTo(corner.x, corner.y, next.x, next.y);
  });
  path.closePath();
  return path;
}

export function polygon(points) {
  const path = new Path2D();
  points.forEach(([x, y], index) => {
    if (index === 0) {
      path.moveTo(x, y);
    } else {
      path.lineTo(x, y);
    }
  });
  path.closePath();
  return path;
}

export function oval(x, y, radiusX, radiusY = radiusX, turn = 0) {
  const path = new Path2D();
  path.ellipse(x, y, radiusX, radiusY, turn, 0, Math.PI * 2);
  return path;
}

export function svg(data) {
  return new Path2D(data);
}

export function tube(from, bend, to, startWidth, endWidth) {
  const left = [];
  const right = [];
  for (let step = 0; step <= CURVE_STEPS; step++) {
    const share = step / CURVE_STEPS;
    const point = curvePoint(from, bend, to, share);
    const normal = curveNormal(from, bend, to, share);
    const half = (startWidth + (endWidth - startWidth) * share) / 2;
    left.push(at(point.x + normal.x * half, point.y + normal.y * half));
    right.unshift(at(point.x - normal.x * half, point.y - normal.y * half));
  }
  return tubePath(left, right, to, endWidth / 2, from, startWidth / 2);
}

function tubePath(left, right, end, endRadius, start, startRadius) {
  const path = new Path2D();
  path.moveTo(left[0].x, left[0].y);
  left.forEach(({ x, y }) => path.lineTo(x, y));
  addRoundEnd(path, left[left.length - 1], end, endRadius);
  right.forEach(({ x, y }) => path.lineTo(x, y));
  addRoundEnd(path, right[right.length - 1], start, startRadius);
  path.closePath();
  return path;
}

function addRoundEnd(path, edge, center, radius) {
  const angle = Math.atan2(edge.y - center.y, edge.x - center.x);
  path.arc(center.x, center.y, radius, angle, angle - Math.PI, true);
}

export function curvePoint(from, bend, to, share) {
  const rest = 1 - share;
  return at(
    rest * rest * from.x + 2 * rest * share * bend.x + share * share * to.x,
    rest * rest * from.y + 2 * rest * share * bend.y + share * share * to.y,
  );
}

function curveNormal(from, bend, to, share) {
  const x = 2 * (1 - share) * (bend.x - from.x) + 2 * share * (to.x - bend.x);
  const y = 2 * (1 - share) * (bend.y - from.y) + 2 * share * (to.y - bend.y);
  const length = Math.hypot(x, y) || 1;
  return at(-y / length, x / length);
}

export function bendOf(from, to, length, side) {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const distance = Math.hypot(x, y) || 1;
  const slack = Math.sqrt(Math.max(0, length * length - distance * distance));
  const center = middle(from, to);
  return at(center.x - (y / distance) * slack * side, center.y + (x / distance) * slack * side);
}

export function rotated(point, pivot, angle) {
  const x = point.x - pivot.x;
  const y = point.y - pivot.y;
  return at(
    pivot.x + x * Math.cos(angle) - y * Math.sin(angle),
    pivot.y + x * Math.sin(angle) + y * Math.cos(angle),
  );
}

function middle(one, other) {
  return at((one.x + other.x) / 2, (one.y + other.y) / 2);
}

export function darker(color, share = 0.26) {
  const value = Number.parseInt(color.slice(1), 16);
  const ink = Number.parseInt(INK.slice(1), 16);
  const mixed = [16, 8, 0].map((shift) => {
    const own = (value >> shift) & 255;
    const dark = (ink >> shift) & 255;
    return Math.round(own + (dark - own) * share);
  });
  return `rgb(${mixed.join(",")})`;
}
