import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ATTACKS, startDefense } from "../../src/game/defenses/attacks.ts";
import { biteLayout } from "../../src/game/defenses/bite.ts";
import type {
  AttackKind,
  DefenseMove,
  DefenseSetup,
  MovesByDefender,
  Verdict,
} from "../../src/game/defenses/defense.ts";
import { flameLayout } from "../../src/game/defenses/flame.ts";
import { impPosition, impsLayout } from "../../src/game/defenses/imps.ts";
import { rocksLayout, startingX, walkWithBlanket } from "../../src/game/defenses/rocks.ts";
import { JUMP_MS, acceptedJumps, tailArrivalMs, tailLayout } from "../../src/game/defenses/tail.ts";
import { movesOfSkill } from "../support/defense-players.ts";

const KINDS = Object.keys(ATTACKS) as AttackKind[];
const SEEDS = Array.from({ length: 25 }, (_, index) => index * 31 + 7);
const NOWHERE = { x: 0, y: 0 };

function setupOf(attack: AttackKind, change: Partial<DefenseSetup> = {}): DefenseSetup {
  return { attack, seed: 7, defenderIds: ["a"], eases: {}, fierce: false, ...change };
}

function fullParty(attack: AttackKind): string[] {
  return ["a", "b", "c"].slice(0, ATTACKS[attack].people);
}

function verdictsOf(setup: DefenseSetup, moves: MovesByDefender): Verdict[] {
  return startDefense(setup).judge(moves, Infinity);
}

function damageOf(verdicts: readonly Verdict[]): number {
  return verdicts.reduce((sum, { damage }) => sum + damage, 0);
}

function press(atMs: number, at = NOWHERE): DefenseMove {
  return { kind: "press", atMs, at };
}

function firstVerdict(setup: DefenseSetup, moves: readonly DefenseMove[]): Verdict | undefined {
  return verdictsOf(setup, { a: moves })[0];
}

describe("every dragon attack", () => {
  for (const attack of KINDS) {
    test(`${attack}: a perfect player alone takes no damage`, () => {
      for (const seed of SEEDS) {
        const setup = setupOf(attack, { seed });
        assert.equal(damageOf(verdictsOf(setup, movesOfSkill(setup, 1, seed))), 0, `seed ${seed}`);
      }
    });

    test(`${attack}: a perfect full group takes no damage from an enraged dragon`, () => {
      for (const seed of SEEDS) {
        const setup = setupOf(attack, { seed, fierce: true, defenderIds: fullParty(attack) });
        assert.equal(damageOf(verdictsOf(setup, movesOfSkill(setup, 1, seed))), 0, `seed ${seed}`);
      }
    });

    test(`${attack}: doing nothing hurts every defender`, () => {
      const setup = setupOf(attack, { defenderIds: fullParty(attack) });
      const hurt = new Set(
        verdictsOf(setup, {})
          .filter(({ damage }) => damage > 0)
          .map(({ defenderId }) => defenderId),
      );
      assert.deepEqual([...hurt].toSorted(), fullParty(attack));
    });

    test(`${attack}: judging up to a moment gives the verdicts of the full run up to then`, () => {
      const setup = setupOf(attack, { defenderIds: fullParty(attack) });
      const moves = movesOfSkill(setup, 0.5, 3);
      const defense = startDefense(setup);
      const halfwayMs = defense.durationMs / 2;
      assert.deepEqual(
        defense.judge(moves, halfwayMs).filter(({ damage }) => damage > 0),
        defense.judge(moves, Infinity).filter(({ damage, atMs }) => damage > 0 && atMs < halfwayMs),
      );
    });
  }
});

describe("the bite", () => {
  const setup = setupOf("bite");
  const layout = biteLayout(setup);
  const firstSnapMs = layout.snaps[0]?.atMs ?? 0;

  test("pressing as the ring closes blocks the snap", () => {
    assert.equal(firstVerdict(setup, [press(firstSnapMs)])?.text, "Blocked!");
  });

  test("pressing a little late only grazes", () => {
    const verdict = firstVerdict(setup, [press(firstSnapMs + layout.blockMs + 20)]);
    assert.equal(verdict?.text, "Grazed");
  });

  test("pressing far too early stuns, but a second press can still block", () => {
    const verdicts = verdictsOf(setup, { a: [press(firstSnapMs - 800), press(firstSnapMs)] });
    assert.deepEqual(
      verdicts.slice(0, 2).map(({ text }) => text),
      ["Too early!", "Blocked!"],
    );
  });

  test("a fake snap never hurts someone who waits", () => {
    const seed = SEEDS.find((one) => biteLayout(setupOf("bite", { seed: one })).snaps.some(isFake));
    const faked = setupOf("bite", { seed: seed ?? 0 });
    const snaps = biteLayout(faked).snaps;
    const hits = verdictsOf(faked, {}).filter(({ tone }) => tone === "hit");
    assert.equal(hits.length, snaps.filter((snap) => !snap.fake).length);
    assert.ok(hits.length < snaps.length);
  });

  test("a boost widens the time to block", () => {
    const eased = biteLayout(setupOf("bite", { eases: { a: 1.5 } }));
    assert.equal(eased.blockMs, layout.blockMs * 1.5);
  });
});

function isFake({ fake }: { fake: boolean }): boolean {
  return fake;
}

describe("the tail whip", () => {
  const setup = setupOf("tail");
  const layout = tailLayout(setup);
  const arrivalMs = tailArrivalMs(layout.sweeps[0]!, layout.jumpers[0]!.x);

  test("being in the air as the tail arrives clears it", () => {
    assert.equal(firstVerdict(setup, [press(arrivalMs - JUMP_MS / 2)])?.tone, "good");
  });

  test("jumping too early lands on the tail", () => {
    assert.equal(firstVerdict(setup, [press(arrivalMs - JUMP_MS - 50)])?.tone, "hit");
  });

  test("a press in mid-air doesn't start another jump", () => {
    assert.deepEqual(acceptedJumps([press(0), press(200), press(700)], Infinity), [0, 700]);
  });
});

describe("the falling rocks", () => {
  test("two holders carry one blanket, so a rock that lands hits both", () => {
    const setup = setupOf("rocks", { defenderIds: ["a", "b"] });
    const firstHit = verdictsOf(setup, {}).find(({ tone }) => tone === "hit");
    const together = verdictsOf(setup, {}).filter(({ beat }) => beat === firstHit?.beat);
    assert.deepEqual(
      together.map(({ defenderId }) => defenderId),
      ["a", "b"],
    );
  });

  test("a holder can't walk through their partner", () => {
    const x = walkWithBlanket(400, 500, 1, 1000);
    assert.ok(x < 500);
  });

  test("a stretched blanket pulls a standing holder back", () => {
    assert.ok(walkWithBlanket(200, 560, 0, 100) > 200);
  });

  test("the first defender starts on the left", () => {
    const layout = rocksLayout(setupOf("rocks", { defenderIds: ["a", "b"] }));
    assert.ok(startingX(layout, "a") < startingX(layout, "b"));
  });
});

describe("the imps", () => {
  const setup = setupOf("imps", { defenderIds: ["a", "b"] });
  const layout = impsLayout(setup);
  const first = layout.imps[0]!;
  const swatAtMs = first.atMs + first.flightMs / 2;
  const where = impPosition(layout, first, swatAtMs);

  test("either player can swat an imp aimed at the other", () => {
    const verdicts = verdictsOf(setup, { b: [press(swatAtMs, where)] });
    const swat = verdicts.find(({ tone }) => tone === "good");
    assert.deepEqual([swat?.defenderId, swat?.beat, first.target], ["b", 0, 0]);
  });

  test("a miss stuns, so an instant second swing does nothing", () => {
    const moves = [press(swatAtMs - 100, { x: 480, y: 530 }), press(swatAtMs, where)];
    const swats = verdictsOf(setup, { a: moves }).filter(({ tone }) => tone !== "hit");
    assert.deepEqual(
      swats.map(({ text }) => text),
      ["Whiff!"],
    );
  });

  test("one imp can't be swatted twice", () => {
    const moves = { a: [press(swatAtMs, where)], b: [press(swatAtMs + 1, where)] };
    const beats = verdictsOf(setup, moves)
      .filter(({ tone }) => tone === "good")
      .map(({ beat }) => beat);
    assert.equal(new Set(beats).size, beats.length);
  });
});

describe("the fire breath", () => {
  test("the last burst covers everyone", () => {
    const layout = flameLayout(setupOf("flame", { defenderIds: ["a", "b", "c"] }));
    assert.deepEqual(layout.bursts.at(-1)?.lanes, [0, 1, 2]);
  });

  test("holding the block the whole time runs out of breath", () => {
    const setup = setupOf("flame");
    assert.ok(damageOf(verdictsOf(setup, { a: [press(0)] })) > 0);
  });
});
