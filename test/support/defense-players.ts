import { ARENA } from "../../src/game/arena.ts";
import { biteLayout } from "../../src/game/defenses/bite.ts";
import type {
  DefenseMove,
  DefenseSetup,
  MovesByDefender,
} from "../../src/game/defenses/defense.ts";
import { flameLayout } from "../../src/game/defenses/flame.ts";
import { impPosition, impsLayout, rolesAt } from "../../src/game/defenses/imps.ts";
import {
  blanketAt,
  rocksLayout,
  startingX,
  walkWithBlanket,
  type RocksLayout,
} from "../../src/game/defenses/rocks.ts";
import { JUMP_MS, tailArrivalMs, tailLayout } from "../../src/game/defenses/tail.ts";
import { clamp } from "../../src/game/geometry.ts";
import { createRandom, type Random } from "../../src/game/random.ts";

const NOWHERE = { x: 0, y: 0 };
const FRAME_MS = 1000 / 60;
const TWIN_WINDOW_MS = 200;

export function movesOfSkill(setup: DefenseSetup, skill: number, seed: number): MovesByDefender {
  const random = createRandom(seed);
  switch (setup.attack) {
    case "bite":
      return eachDefender(setup, () => blockSnaps(setup, skill, random));
    case "tail":
      return eachDefender(setup, () => jumpSweeps(setup, skill, random));
    case "flame":
      return passShield(setup, skill, random);
    case "imps":
      return eachDefender(setup, (id) => swatImps(setup, id, skill, random));
    case "rocks":
      return chaseRocks(setup, skill, random);
  }
}

function eachDefender(
  setup: DefenseSetup,
  play: (defenderId: string) => DefenseMove[],
): MovesByDefender {
  return Object.fromEntries(
    setup.defenderIds.map((id) => [id, play(id).toSorted((one, other) => one.atMs - other.atMs)]),
  );
}

function press(atMs: number, at = NOWHERE): DefenseMove {
  return { kind: "press", atMs, at };
}

function wobble(random: Random, skill: number, atWorstMs: number): number {
  const spread = random.next() + random.next() + random.next() - 1.5;
  return (spread / 1.5) * atWorstMs * (1 - skill);
}

function forgets(random: Random, skill: number): boolean {
  return random.next() < (1 - skill) * 0.25;
}

function blockSnaps(setup: DefenseSetup, skill: number, random: Random): DefenseMove[] {
  return biteLayout(setup)
    .snaps.filter(({ fake }) => (fake ? forgets(random, skill) : !forgets(random, skill)))
    .map(({ atMs }) => press(atMs + wobble(random, skill, 700)));
}

function jumpSweeps(setup: DefenseSetup, skill: number, random: Random): DefenseMove[] {
  const { jumpers, sweeps } = tailLayout(setup);
  const middle = jumpers.reduce((sum, { x }) => sum + x, 0) / jumpers.length;
  return sweeps
    .filter(() => !forgets(random, skill))
    .map((sweep) => press(tailArrivalMs(sweep, middle) - JUMP_MS / 2 + wobble(random, skill, 750)));
}

function passShield(setup: DefenseSetup, skill: number, random: Random): MovesByDefender {
  const { blockers, bursts, firstHolder } = flameLayout(setup);
  const moves: Record<string, DefenseMove[]> = Object.fromEntries(
    blockers.map(({ id }) => [id, []]),
  );
  const movesIn = (lane: number) => moves[blockers[lane]?.id ?? ""];
  let holder = firstHolder;
  let safeFromMs = 500;
  for (const { atMs, endMs, lane } of bursts) {
    const toId = blockers[lane]?.id ?? "";
    if (lane !== holder && !forgets(random, skill)) {
      movesIn(holder)?.push({
        kind: "throw",
        atMs: safeFromMs + 80 + wobble(random, skill, 900),
        toId,
      });
      holder = lane;
    }
    if (!forgets(random, skill)) {
      movesIn(lane)?.push(press(atMs - 100 + Math.abs(wobble(random, skill, 1100))), {
        kind: "release",
        atMs: endMs + 60,
      });
    }
    safeFromMs = endMs;
  }
  return Object.fromEntries(
    Object.entries(moves).map(([id, own]) => [id, own.toSorted((one, two) => one.atMs - two.atMs)]),
  );
}

function swatImps(setup: DefenseSetup, id: string, skill: number, random: Random): DefenseMove[] {
  const layout = impsLayout(setup);
  const missedInTheDark = () => layout.hunters.length > 1 && forgets(random, skill);
  return layout.imps
    .filter(({ atMs }) => rolesAt(layout, atMs)?.swatter.id === id)
    .filter(() => !missedInTheDark() && !forgets(random, skill))
    .map((imp) => {
      const atMs = imp.atMs + imp.flightMs * random.between(0.45, 0.85);
      const at = impPosition(layout, imp, atMs);
      const off = () => wobble(random, skill, 170);
      return press(atMs, { x: at.x + off(), y: at.y + off() });
    });
}

function chaseRocks(setup: DefenseSetup, skill: number, random: Random): MovesByDefender {
  const layout = rocksLayout(setup);
  const moves: Record<string, DefenseMove[]> = Object.fromEntries(
    layout.holderIds.map((id) => [id, []]),
  );
  const mistakes = layout.rocks.map(() => wobble(random, skill, 330));
  const lastMs = (layout.rocks.at(-1)?.atMs ?? 0) + layout.fallMs;
  for (let nowMs = FRAME_MS; nowMs < lastMs; nowMs += FRAME_MS) {
    const beat = layout.rocks.findIndex(({ atMs }) => atMs + layout.fallMs > nowMs);
    const goal = clampToArena(middleOfTwins(layout, beat) + (mistakes[beat] ?? 0));
    const before = blanketAt(layout, moves, nowMs);
    layout.holderIds.forEach((id, index) => {
      const alone = layout.holderIds.length === 1;
      const own = moves[id]?.at(-1);
      const x = own?.kind === "steer" ? own.x : startingX(layout, id);
      const partner = index === 0 ? before.right : before.left;
      const wanted = alone ? goal : goal + (index === 0 ? -100 : 100);
      const direction = Math.abs(wanted - x) < 10 ? 0 : Math.sign(wanted - x);
      const next = walkWithBlanket(x, alone ? undefined : partner, direction, FRAME_MS);
      moves[id]?.push({ kind: "steer", atMs: nowMs, x: next });
    });
  }
  return moves;
}

function middleOfTwins(layout: RocksLayout, beat: number): number {
  const rock = layout.rocks[beat] ?? { atMs: 0, x: 0 };
  const together = layout.rocks.filter(({ atMs }) => Math.abs(atMs - rock.atMs) < TWIN_WINDOW_MS);
  return together.reduce((sum, { x }) => sum + x, 0) / together.length;
}

function clampToArena(x: number): number {
  return clamp(x, 0, ARENA.width);
}
