import { ARENA } from "../arena.ts";
import type { Point } from "../geometry.ts";
import { createRandom, type Random } from "../random.ts";
import { branchesOff, growTree, longestWalk, type Grid, type GridEdge } from "./grid-tree.ts";

export type PathShape = "loops" | "spiral" | "maze" | "jagged";

export type OperationPath = {
  path: Point[];
  deadEnds: Point[][];
};

type BranchingWalk = { walk: number[]; branches: GridEdge[] };

type LatticeOptions = Grid & { jitter: { x: number; y: number }; random: Random };

export const WALL_THICKNESS = 10;

const AREA = { left: 110, right: 850, top: 104, bottom: 486 };
const AREA_WIDTH = AREA.right - AREA.left;
const AREA_HEIGHT = AREA.bottom - AREA.top;
const GAP_BETWEEN_WALLS = 16;

const THREAD_ROWS = { spacing: 108, right: 796 };
const LOOP_SPOTS = [
  { from: 218, to: 372 },
  { from: 590, to: 735 },
];
const LOOP_RADIUS = 50;
const LOOP_FILLET = 54;
const LOOP_ARC_STEP = Math.PI / 10;
const HUMP = { height: 84, halfWidth: 105, steps: 12 };

const SPIRAL_END = 0.1;
const SPIRAL_STEP = Math.PI / 24;
const SPIRAL_RIPPLE = { size: 14, perTurn: 7 };

const JAGGED = { columns: 8, rows: 4, shortest: 19, mostJitter: 14, attempts: 12 };
const MAZE = { wandering: 0.6, steps: 13, branchDepth: 3, fewestDeadEndCells: 10, attempts: 16 };

export function generateOperationPath(
  shape: PathShape,
  corridorWidth: number,
  seed: number,
): OperationPath {
  const random = createRandom(seed);
  const { path, deadEnds } = drawShape(shape, corridorWidth, random);
  const flip = randomFlip(random);
  return { path: path.map(flip), deadEnds: deadEnds.map((points) => points.map(flip)) };
}

export function corridorClearance(corridorWidth: number): number {
  return corridorWidth + WALL_THICKNESS * 2 + GAP_BETWEEN_WALLS;
}

function drawShape(shape: PathShape, corridorWidth: number, random: Random): OperationPath {
  switch (shape) {
    case "loops":
      return { path: loopedThread(random), deadEnds: [] };
    case "spiral":
      return { path: spiral(corridorWidth, random), deadEnds: [] };
    case "jagged":
      return { path: jaggedCut(corridorWidth, random), deadEnds: [] };
    case "maze":
      return maze(corridorWidth, random);
  }
}

function randomFlip(random: Random): (point: Point) => Point {
  const flipsX = random.next() < 0.5;
  const flipsY = random.next() < 0.5;
  return ({ x, y }) => ({
    x: flipsX ? ARENA.width - x : x,
    y: flipsY ? AREA.top + AREA.bottom - y : y,
  });
}

function loopedThread(random: Random): Point[] {
  const middle = (AREA.top + AREA.bottom) / 2;
  const humpAt = Math.floor(random.next() * LOOP_SPOTS.length * 2);
  const upper = threadRow(humpAt, random);
  const lower = threadRow(humpAt - LOOP_SPOTS.length, random);
  const half = THREAD_ROWS.spacing / 2;
  return [
    ...upper.map(({ x, y }) => ({ x, y: middle - half + y })),
    ...arc({ x: THREAD_ROWS.right, y: middle }, half, -Math.PI / 2, Math.PI / 2, Math.PI / 8),
    ...lower.map(({ x, y }) => ({ x, y: middle + half - y })).reverse(),
  ];
}

function threadRow(humpAt: number, random: Random): Point[] {
  return [
    { x: AREA.left, y: 0 },
    ...LOOP_SPOTS.flatMap(({ from, to }, spot) => {
      const x = random.between(from, to);
      return spot === humpAt ? humpAround(x) : loopAround(x);
    }),
    { x: THREAD_ROWS.right, y: 0 },
  ];
}

function loopAround(x: number): Point[] {
  const slant = Math.PI / 4;
  const reach = LOOP_FILLET * Math.sin(slant);
  const crossingY = -LOOP_FILLET * (1 - Math.cos(slant));
  const center = { x, y: crossingY - LOOP_RADIUS * Math.SQRT2 };
  const rising = arc(
    { x: x - reach, y: -LOOP_FILLET },
    LOOP_FILLET,
    Math.PI / 2,
    slant,
    Math.PI / 12,
  );
  const falling = rising.map((point) => ({ x: x * 2 - point.x, y: point.y })).reverse();
  return [
    ...rising,
    ...arc(center, LOOP_RADIUS, slant, slant - Math.PI * 1.5, LOOP_ARC_STEP),
    ...falling,
  ];
}

function humpAround(x: number): Point[] {
  return Array.from({ length: HUMP.steps + 1 }, (_, step) => {
    const share = step / HUMP.steps;
    return {
      x: x + (share * 2 - 1) * HUMP.halfWidth,
      y: (-HUMP.height * (1 - Math.cos(share * Math.PI * 2))) / 2,
    };
  });
}

function arc(center: Point, radius: number, from: number, to: number, step: number): Point[] {
  const steps = Math.ceil(Math.abs(to - from) / step);
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = from + ((to - from) * index) / steps;
    return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
  });
}

function spiral(corridorWidth: number, random: Random): Point[] {
  const shrinkPerTurn = corridorClearance(corridorWidth) / (AREA_HEIGHT / 2);
  const totalAngle = ((1 - SPIRAL_END) / shrinkPerTurn) * Math.PI * 2;
  const startAngle = random.between(0, Math.PI * 2);
  const rippleShift = random.between(0, Math.PI * 2);
  const steps = Math.ceil(totalAngle / SPIRAL_STEP);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const share = step / steps;
    const angle = startAngle + share * totalAngle;
    const reach = 1 - share * (1 - SPIRAL_END);
    const ripple =
      SPIRAL_RIPPLE.size * reach * Math.sin(angle * SPIRAL_RIPPLE.perTurn + rippleShift);
    return {
      x: ARENA.width / 2 + Math.cos(angle) * ((AREA_WIDTH / 2) * reach + ripple),
      y: (AREA.top + AREA.bottom) / 2 + Math.sin(angle) * (AREA_HEIGHT / 2) * reach,
    };
  });
}

function jaggedCut(corridorWidth: number, random: Random): Point[] {
  const jitterFor = (spacing: number) =>
    Math.min(JAGGED.mostJitter, Math.max(0, (spacing - corridorClearance(corridorWidth)) / 2));
  const placeOf = lattice({
    ...JAGGED,
    jitter: {
      x: jitterFor(AREA_WIDTH / (JAGGED.columns - 1)),
      y: jitterFor(AREA_HEIGHT / (JAGGED.rows - 1)),
    },
    random,
  });
  const walks = Array.from({ length: JAGGED.attempts }, () =>
    longestWalk(growTree(JAGGED, 1, random)),
  );
  const walk = walks.find(({ length }) => length > JAGGED.shortest) ?? longestOf(walks);
  return walk.map(placeOf);
}

function maze(corridorWidth: number, random: Random): OperationPath {
  const clearance = corridorClearance(corridorWidth);
  const grid = {
    columns: Math.floor(AREA_WIDTH / clearance) + 1,
    rows: Math.floor(AREA_HEIGHT / clearance) + 1,
  };
  const placeOf = lattice({ ...grid, jitter: { x: 0, y: 0 }, random });
  const { walk, branches } = branchingWalk(grid, random);
  return {
    path: walk.map(placeOf),
    deadEnds: branches.map((edge) => edge.map(placeOf)),
  };
}

function branchingWalk(grid: Grid, random: Random): BranchingWalk {
  const candidates = Array.from({ length: MAZE.attempts }, () => {
    const tree = growTree(grid, MAZE.wandering, random);
    const walk = longestWalk(tree).slice(0, MAZE.steps + 1);
    return { walk, branches: branchesOff(tree, walk, MAZE.branchDepth) };
  });
  const longest = Math.max(...candidates.map(({ walk }) => walk.length));
  const longWalks = candidates.filter(({ walk }) => walk.length === longest);
  return (
    longWalks.find(({ branches }) => branches.length >= MAZE.fewestDeadEndCells) ??
    longWalks.reduce((best, next) => (next.branches.length > best.branches.length ? next : best))
  );
}

function lattice({ columns, rows, jitter, random }: LatticeOptions): (cell: number) => Point {
  const places = Array.from({ length: columns * rows }, (_, cell) => ({
    x:
      AREA.left +
      ((cell % columns) / (columns - 1)) * AREA_WIDTH +
      random.between(-jitter.x, jitter.x),
    y:
      AREA.top +
      (Math.floor(cell / columns) / (rows - 1)) * AREA_HEIGHT +
      random.between(-jitter.y, jitter.y),
  }));
  return (cell) => {
    const place = places[cell];
    if (place === undefined) {
      throw new Error(`the grid has no cell ${cell}`);
    }
    return place;
  };
}

function longestOf(walks: readonly number[][]): number[] {
  return walks.reduce((best, walk) => (walk.length > best.length ? walk : best), []);
}
