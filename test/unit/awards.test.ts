import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { fightAwards } from "../../src/game/fight/awards.ts";
import { startFight, type FightMember } from "../../src/game/fight/fight.ts";
import type { FightState } from "../../src/game/fight/state.ts";

const TROLL: FightMember = { id: "t", name: "Tom", classId: "troll" };
const SURGEON: FightMember = { id: "s", name: "Sue", classId: "surgeon" };
const GUNSLINGER: FightMember = { id: "g", name: "Gus", classId: "gunslinger" };

function fightWith(change: (fight: FightState) => void): FightState {
  const fight = startFight([TROLL, SURGEON, GUNSLINGER]);
  change(fight);
  return fight;
}

function awardOf(fight: FightState, fighterId: string) {
  return fightAwards(fight).find((award) => award.fighterId === fighterId);
}

describe("fight awards", () => {
  test("the top damage dealer gets most damage", () => {
    const fight = fightWith((draft) => {
      draft.stats.g!.damageToDragon = 300;
      draft.stats.t!.damageToDragon = 100;
    });
    assert.deepEqual(awardOf(fight, "g"), {
      fighterId: "g",
      title: "Most damage",
      detail: "300 damage dealt",
    });
  });

  test("someone who tops nothing early still gets a later award", () => {
    const fight = fightWith((draft) => {
      draft.stats.g!.damageToDragon = 300;
      draft.stats.t!.damageToDragon = 100;
      draft.stats.t!.damagePrevented = 40;
    });
    assert.equal(awardOf(fight, "t")?.title, "Bodyguard");
  });

  test("healing and shielding both count toward top healer", () => {
    const fight = fightWith((draft) => {
      draft.stats.s!.healing = 20;
      draft.stats.s!.shielding = 30;
    });
    assert.equal(awardOf(fight, "s")?.detail, "50 healed or shielded");
  });

  test("a fighter who did nothing gets a consolation", () => {
    const fight = startFight([TROLL]);
    assert.equal(awardOf(fight, "t")?.title, "Gave it a go");
  });
});
