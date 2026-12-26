import { INK, blob, oval, polygon, svg, type Brush, type Corner } from "./brush.ts";

const FUR = "#9a6238";
const MUZZLE = "#f0b98d";
const NOSE = "#e8637d";
const STEEL = "#aab4c8";
const BUNNY = "#f6f1f7";
const EAR = "#f3a5bd";
const SHELL = "#39436e";
const ROCK = "#8d8398";

export function drawMole(brush: Brush, { helmet, dazed }: { helmet: boolean; dazed: boolean }) {
  brush.solid(
    blob([
      [-36, 6],
      [-44, -40],
      [-34, -86],
      [0, -98],
      [34, -86],
      [44, -40],
      [36, 6],
    ]),
    FUR,
  );
  brush.solid(oval(0, -38, 27, 21), MUZZLE);
  brush.solid(svg("M-10 -32 h20 v13 q-10 6 -20 0 z"), "#fffaf0");
  brush.outline(svg("M0 -32 v15"), brush.line * 0.7);
  brush.solid(oval(0, -51, 10, 7), NOSE);
  drawFace(brush, dazed, -66, 15);
  for (const side of [-1, 1]) {
    brush.solid(oval(side * 38, -10, 11, 8, side * 0.5), MUZZLE);
  }
  if (helmet) {
    drawHelmet(brush);
  }
}

function drawHelmet(brush: Brush) {
  brush.solid(svg("M-41 -72 Q-42 -116 0 -118 Q42 -116 41 -72 z"), STEEL);
  brush.solid(svg("M-7 -117 h14 v44 h-14 z"), "#dfe5f0");
  brush.solid(svg("M-50 -80 h100 q4 14 -4 14 h-92 q-8 0 -4 -14 z"), STEEL);
}

export function drawBunny(brush: Brush, dazed: boolean) {
  for (const side of [-1, 1]) {
    brush.turned({ x: side * 15, y: -74 }, side * 0.22, () => {
      brush.solid(oval(0, -26, 12, 32), BUNNY);
      brush.flat(oval(0, -24, 5, 21), EAR);
    });
  }
  brush.solid(
    blob([
      [-30, 6],
      [-38, -40],
      [-28, -80],
      [0, -88],
      [28, -80],
      [38, -40],
      [30, 6],
    ]),
    BUNNY,
  );
  for (const side of [-1, 1]) {
    brush.flat(oval(side * 24, -42, 7, 5), EAR);
    brush.solid(oval(side * 14, -8, 9, 11), BUNNY);
  }
  drawFace(brush, dazed, -56, 14);
  brush.flat(oval(0, -44, 5, 4), NOSE);
  brush.outline(svg("M-8 -36 q4 5 8 0 q4 5 8 0"), brush.line * 0.7);
}

export function drawBomb(brush: Brush, clockMs: number) {
  brush.solid(oval(0, -38, 40, 40), SHELL);
  brush.flat(oval(-15, -54, 9, 13, 0.6), "#7d8bc4");
  brush.solid(svg("M-15 -84 h30 v13 h-30 z"), SHELL);
  brush.outline(svg("M0 -84 q2 -20 20 -18"), brush.line * 1.6);
  for (const side of [-1, 1]) {
    brush.flat(oval(side * 14, -34, 8, 9), "#ffffff");
    brush.flat(oval(side * 12, -32, 3.5, 5), INK);
    brush.outline(svg(`M${side * 25} -50 L${side * 6} -42`), brush.line * 1.4);
  }
  brush.outline(svg("M-10 -14 q10 -8 20 0"), brush.line);
  const flare = 12 + Math.sin(clockMs / 40) * 4;
  drawSpark(brush, 22, -102, flare);
}

function drawSpark(brush: Brush, x: number, y: number, size: number) {
  const points = Array.from({ length: 12 }, (_, index) => {
    const radius = index % 2 === 0 ? size : size * 0.5;
    const angle = (index / 12) * Math.PI * 2;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius] as const;
  });
  brush.solid(polygon(points), "#ffb52e");
  brush.flat(oval(x, y, size * 0.32), "#fffbe8");
}

function drawFace(brush: Brush, dazed: boolean, y: number, apart: number) {
  for (const x of [-apart, apart]) {
    if (dazed) {
      brush.outline(svg(`M${x - 6} ${y - 6} l12 12 M${x + 6} ${y - 6} l-12 12`), brush.line * 1.1);
    } else {
      brush.flat(oval(x, y, 7, 9), INK);
      brush.flat(oval(x - 2, y - 3.5, 2.6, 3), "#ffffff");
    }
  }
}

export function drawBoulder(brush: Brush, radius: number) {
  const unit = radius / 40;
  const sized = (points: readonly Corner[]): Corner[] =>
    points.map(([x, y]) => [x * unit, y * unit] as const);
  brush.solid(
    polygon(
      sized([
        [-38, 8],
        [-30, -24],
        [-6, -38],
        [24, -32],
        [40, -6],
        [32, 26],
        [4, 38],
        [-26, 30],
      ]),
    ),
    ROCK,
  );
  brush.flat(
    polygon(
      sized([
        [-26, -20],
        [-6, -32],
        [16, -27],
        [-2, -12],
      ]),
    ),
    "#b9afc4",
  );
  brush.outline(
    svg(`M${6 * unit} ${2 * unit} l${12 * unit} ${10 * unit} l${-4 * unit} ${12 * unit}`),
    brush.line * 0.7,
  );
}
