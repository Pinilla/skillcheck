import { createRandom } from "../random.ts";
import {
  easeOf,
  movesOf,
  paceOf,
  pressTimes,
  type DefenseGame,
  type DefenseSetup,
  type Verdict,
} from "./defense.ts";

export type Snap = { atMs: number; fake: boolean };

export type BiteLayout = {
  defenderId: string;
  snaps: Snap[];
  closingMs: number;
  blockMs: number;
  grazeMs: number;
};

export type SnapCue = {
  beat: number;
  left: number;
  broken: boolean;
  ready: boolean;
};

const FIRST_SNAP_MS = 1400;
const CLOSING_MS = 900;
const BLOCK_MS = 180;
const GRAZE_MS = 300;
const STUN_MS = 300;
const LINGER_MS = 180;
const MAX_EXTRA_GAP_MS = 450;
const FAKE_CHANCE = 0.3;
const SNAPS = { calm: 5, fierce: 6 };
const DAMAGE = { hit: 20, graze: 7 };

export const BITE: DefenseGame<BiteLayout> = {
  layout: biteLayout,
  durationMs(layout) {
    return lastSnap(layout).atMs + layout.grazeMs + 400;
  },
  judge(layout, moves, untilMs) {
    const verdicts: Verdict[] = [];
    let next = 0;
    let stunnedUntilMs = 0;

    function settleSnapsBefore(atMs: number) {
      for (let snap = layout.snaps[next]; snap !== undefined; snap = layout.snaps[next]) {
        const deadline = snap.atMs + layout.grazeMs;
        if (deadline >= atMs) {
          return;
        }
        if (!snap.fake) {
          add(deadline, "hit", "Chomp!", DAMAGE.hit);
        }
        next += 1;
      }
    }

    function add(atMs: number, tone: Verdict["tone"], text: string, damage = 0) {
      verdicts.push({ defenderId: layout.defenderId, atMs, tone, text, damage, beat: next });
    }

    function press(atMs: number) {
      const snap = layout.snaps[next];
      if (snap === undefined || atMs < stunnedUntilMs) {
        return;
      }
      const offset = Math.abs(snap.atMs - atMs);
      if (snap.fake || offset > layout.grazeMs) {
        stunnedUntilMs = atMs + STUN_MS;
        add(atMs, "slip", snap.fake ? "Faked out!" : "Too early!");
        return;
      }
      if (offset <= layout.blockMs) {
        add(atMs, "good", "Blocked!");
      } else {
        add(atMs, "hit", "Grazed", DAMAGE.graze);
      }
      next += 1;
    }

    for (const atMs of pressTimes(movesOf(moves, layout.defenderId), untilMs)) {
      settleSnapsBefore(atMs);
      press(atMs);
    }
    settleSnapsBefore(untilMs);
    return verdicts;
  },
};

export function biteLayout(setup: DefenseSetup): BiteLayout {
  const random = createRandom(setup.seed);
  const pace = paceOf(setup);
  const defenderId = setup.defenderIds[0] ?? "";
  const ease = easeOf(setup, defenderId);
  const closingMs = CLOSING_MS * pace;
  const snaps: Snap[] = [];
  let atMs = FIRST_SNAP_MS;
  for (let index = 0; index < (setup.fierce ? SNAPS.fierce : SNAPS.calm); index++) {
    snaps.push({ atMs, fake: index > 0 && random.next() < FAKE_CHANCE });
    atMs += closingMs + GRAZE_MS * ease + random.between(0, MAX_EXTRA_GAP_MS);
  }
  return {
    defenderId,
    snaps,
    closingMs,
    blockMs: BLOCK_MS * ease,
    grazeMs: GRAZE_MS * ease,
  };
}

export function snapCue(layout: BiteLayout, nowMs: number): SnapCue | undefined {
  const beat = layout.snaps.findIndex(({ atMs }) => nowMs < atMs + LINGER_MS);
  const snap = layout.snaps[beat];
  if (snap === undefined || nowMs < snap.atMs - layout.closingMs) {
    return undefined;
  }
  const leftMs = snap.atMs - nowMs;
  const left = Math.max(0, leftMs / layout.closingMs);
  return {
    beat,
    left,
    broken: snap.fake && left < 0.5,
    ready: !snap.fake && Math.abs(leftMs) <= layout.blockMs,
  };
}

export function jawGap(cue: SnapCue | undefined): number {
  if (cue === undefined) {
    return 1;
  }
  return cue.broken ? 1 - cue.left : cue.left;
}

function lastSnap(layout: BiteLayout): Snap {
  const last = layout.snaps.at(-1);
  if (last === undefined) {
    throw new Error("a bite needs at least one snap");
  }
  return last;
}
