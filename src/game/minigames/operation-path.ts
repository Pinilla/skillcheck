import { ARENA } from "../arena.ts";
import { distanceBetween, type Point } from "../geometry.ts";
import { itemAt } from "../lists.ts";
import { createRandom, pickOne, type Random } from "../random.ts";
import { branchesOff, growTree, longestWalk, type Grid, type GridEdge } from "./grid-tree.ts";

export type PathShape = "spiral" | "maze" | "jagged";

export type OperationPath = {
  path: Point[];
  deadEnds: Point[][];
};

type Outline = (angle: number) => Point;

type BranchingWalk = { walk: number[]; branches: GridEdge[] };

type LatticeOptions = Grid & { jitter: { x: number; y: number }; random: Random };

export const WALL_THICKNESS = 10;

const AREA = { left: 110, right: 850, top: 104, bottom: 486 };
const AREA_WIDTH = AREA.right - AREA.left;
const AREA_HEIGHT = AREA.bottom - AREA.top;
const GAP_BETWEEN_WALLS = 16;

const FULL_TURN = Math.PI * 2;
const SPIRAL = { end: 0.1, stepsPerTurn: 48, mostOffCenter: 40 };
const OUTLINE = { slimmest: 0.72, shortestReach: 148, attempts: 24 };
const LOBES = { counts: [2, 3, 4, 5], least: 0.45, most: 0.85 };
const RIPPLE = { size: 0.03, perTurn: 7 };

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

function spiral(corridorWidth: number, random: Random): Point[] {
  const outline = roomyOutline(random);
  const startAngle = random.between(0, FULL_TURN);
  const middle = {
    x: ARENA.width / 2 + offCenter(outline, random),
    y: (AREA.top + AREA.bottom) / 2,
  };
  const shrinkPerTurn = corridorClearance(corridorWidth) / narrowestReach(outline);
  const turns = (1 - SPIRAL.end) / shrinkPerTurn;
  const steps = Math.ceil(turns * SPIRAL.stepsPerTurn);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const share = step / steps;
    const { x, y } = outline(startAngle + share * turns * FULL_TURN);
    const reach = 1 - share * (1 - SPIRAL.end);
    return { x: middle.x + x * reach, y: middle.y + y * reach };
  });
}

function roomyOutline(random: Random): Outline {
  const outlines = Array.from({ length: OUTLINE.attempts }, () =>
    fittedOutline(lobedOutline(random), random),
  );
  return (
    outlines.find((outline) => narrowestReach(outline) >= OUTLINE.shortestReach) ??
    outlines.reduce((best, next) => (narrowestReach(next) > narrowestReach(best) ? next : best))
  );
}

function lobedOutline(random: Random): Outline {
  const lobes = pickOne(LOBES.counts, random);
  const depth = random.between(LOBES.least, LOBES.most) / lobes;
  const lobeShift = random.between(0, FULL_TURN);
  const rippleShift = random.between(0, FULL_TURN);
  return (angle) => {
    const reach =
      1 +
      depth * Math.cos(angle * lobes + lobeShift) +
      RIPPLE.size * Math.sin(angle * RIPPLE.perTurn + rippleShift);
    return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
  };
}

function fittedOutline(outline: Outline, random: Random): Outline {
  const points = pointsAround(outline);
  const width = (AREA_WIDTH / 2) * random.between(OUTLINE.slimmest, 1);
  const scaleX = width / Math.max(...points.map(({ x }) => Math.abs(x)));
  const scaleY = AREA_HEIGHT / 2 / Math.max(...points.map(({ y }) => Math.abs(y)));
  return (angle) => {
    const { x, y } = outline(angle);
    return { x: x * scaleX, y: y * scaleY };
  };
}

function offCenter(outline: Outline, random: Random): number {
  const width = Math.max(...pointsAround(outline).map(({ x }) => Math.abs(x)));
  const room = Math.min(SPIRAL.mostOffCenter, AREA_WIDTH / 2 - width);
  return random.between(-room, room);
}

function narrowestReach(outline: Outline): number {
  const points = pointsAround(outline);
  return Math.min(
    ...points.map((point, index) => {
      const next = itemAt(points, (index + 1) % points.length);
      return Math.abs(point.x * next.y - point.y * next.x) / distanceBetween(point, next);
    }),
  );
}

function pointsAround(outline: Outline): Point[] {
  return Array.from({ length: SPIRAL.stepsPerTurn }, (_, step) =>
    outline((step / SPIRAL.stepsPerTurn) * FULL_TURN),
  );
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
  return (cell) => itemAt(places, cell);
}

function longestOf(walks: readonly number[][]): number[] {
  return walks.reduce((best, walk) => (walk.length > best.length ? walk : best), []);
}
