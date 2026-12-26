import type { Random } from "../random.ts";

export type Grid = { columns: number; rows: number };

export type GridTree = ReadonlyMap<number, readonly number[]>;

export type GridEdge = readonly [number, number];

export function growTree(grid: Grid, wandering: number, random: Random): GridTree {
  const first = pickFrom([...Array(grid.columns * grid.rows).keys()], random);
  const tree = new Map<number, number[]>([[first, []]]);
  const growing = [first];
  while (growing.length > 0) {
    const cell = random.next() < wandering ? last(growing) : pickFrom(growing, random);
    const free = neighboursOf(grid, cell).filter((neighbour) => !tree.has(neighbour));
    if (free.length === 0) {
      growing.splice(growing.indexOf(cell), 1);
      continue;
    }
    const next = pickFrom(free, random);
    tree.get(cell)?.push(next);
    tree.set(next, [cell]);
    growing.push(next);
  }
  return tree;
}

export function longestWalk(tree: GridTree): number[] {
  const [anyCell = 0] = tree.keys();
  return farthestWalk(tree, last(farthestWalk(tree, anyCell)));
}

export function branchesOff(tree: GridTree, walk: readonly number[], depth: number): GridEdge[] {
  const onWalk = new Set(walk);
  return walk.slice(1, -1).flatMap((cell) =>
    linksOf(tree, cell)
      .filter((neighbour) => !onWalk.has(neighbour))
      .flatMap((neighbour) => branchFrom(tree, cell, neighbour, depth)),
  );
}

function branchFrom(tree: GridTree, from: number, to: number, depth: number): GridEdge[] {
  if (depth === 0) {
    return [];
  }
  const further = linksOf(tree, to).filter((neighbour) => neighbour !== from);
  return [[from, to], ...further.flatMap((next) => branchFrom(tree, to, next, depth - 1))];
}

function farthestWalk(tree: GridTree, start: number): number[] {
  const cameFrom = new Map<number, number | undefined>([[start, undefined]]);
  for (const cell of cameFrom.keys()) {
    for (const neighbour of linksOf(tree, cell)) {
      if (!cameFrom.has(neighbour)) {
        cameFrom.set(neighbour, cell);
      }
    }
  }
  return walkBack(cameFrom, last([...cameFrom.keys()])).reverse();
}

function walkBack(cameFrom: ReadonlyMap<number, number | undefined>, end: number): number[] {
  const walk: number[] = [];
  for (let cell: number | undefined = end; cell !== undefined; cell = cameFrom.get(cell)) {
    walk.push(cell);
  }
  return walk;
}

function linksOf(tree: GridTree, cell: number): readonly number[] {
  return tree.get(cell) ?? [];
}

function neighboursOf({ columns, rows }: Grid, cell: number): number[] {
  const column = cell % columns;
  const row = Math.floor(cell / columns);
  return [
    ...(column > 0 ? [cell - 1] : []),
    ...(column < columns - 1 ? [cell + 1] : []),
    ...(row > 0 ? [cell - columns] : []),
    ...(row < rows - 1 ? [cell + columns] : []),
  ];
}

function pickFrom(cells: readonly number[], random: Random): number {
  return cells[Math.floor(random.next() * cells.length)] ?? last(cells);
}

function last(cells: readonly number[]): number {
  const cell = cells.at(-1);
  if (cell === undefined) {
    throw new Error("there are no cells to choose from");
  }
  return cell;
}
