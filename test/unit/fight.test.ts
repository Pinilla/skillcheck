import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ABILITIES, type ClassId } from "../../src/game/abilities.ts";
import { ATTACKS } from "../../src/game/defenses/attacks.ts";
import type { AttackKind } from "../../src/game/defenses/defense.ts";
import {
  abilityBlocker,
  abilityRefusal,
  allyTargets,
  boostOf,
  debuffsOf,
  dropFighter,
  markAway,
  resolveAbility,
  resolveDefense,
  resolveRevive,
  reviveRefusal,
  skipTurn,
  startFight,
  type FightMember,
} from "../../src/game/fight/fight.ts";
import { ABILITY_RULES, FIGHT_SETTINGS } from "../../src/game/fight/rules.ts";
import type { Fighter, FightState, FightUpdate } from "../../src/game/fight/state.ts";
import type { MinigameResult } from "../../src/game/minigames/minigame.ts";
import { movesOfSkill } from "../support/defense-players.ts";

const SEED = 11;
const POWER_ONE = 0.6;
const CRIT: MinigameResult = { failed: false, score: 1, summary: "" };
const STEADY: MinigameResult = { failed: false, score: POWER_ONE, summary: "" };
const FAILED: MinigameResult = { failed: true, score: 0, summary: "" };
const TURNS: readonly AttackKind[][] = FIGHT_SETTINGS.dragon.turns;

function member(id: string, classId: ClassId): FightMember {
  return { id, name: id.toUpperCase(), classId };
}

function fightOf(...members: FightMember[]): FightState {
  return startFight(members, SEED);
}

function duo(): FightState {
  return fightOf(member("g", "gunslinger"), member("t", "troll"));
}

function changed(state: FightState, change: (draft: FightState) => void): FightState {
  const draft = structuredClone(state);
  change(draft);
  return draft;
}

function fighter(state: FightState, id: string): Fighter {
  const found = state.fighters.find((one) => one.id === id);
  assert.ok(found, `expected fighter ${id}`);
  return found;
}

function skip(state: FightState): FightState {
  const update = skipTurn(state, state.activeId ?? "");
  assert.ok("state" in update);
  return update.state;
}

function skipToDragon(state: FightState): FightState {
  let current = state;
  while (current.activeId !== undefined) {
    current = skip(current);
  }
  return current;
}

function facing(attack: AttackKind, state: FightState): FightState {
  const turnsTaken = TURNS.findIndex((turn) => turn[0] === attack);
  return skipToDragon(changed(state, (draft) => (draft.dragon.turnsTaken = turnsTaken)));
}

function defendPerfectly(state: FightState): FightUpdate {
  assert.ok(state.defense, "expected a defense");
  return resolveDefense(state, movesOfSkill(state.defense, 1, SEED));
}

function standStill(state: FightState): FightUpdate {
  assert.ok(state.defense, "expected a defense");
  return resolveDefense(state, {});
}

function textsOf(update: FightUpdate): string[] {
  return update.events.map(({ text }) => text);
}

describe("turns", () => {
  test("the dragon's health grows with the party", () => {
    assert.equal(duo().dragon.maxHealth, FIGHT_SETTINGS.dragon.healthPerFighter * 2);
  });

  test("one ability ends your turn", () => {
    const { state } = resolveAbility(duo(), "g", "quick-draw", undefined, STEADY);
    assert.equal(state.activeId, "t");
  });

  test("a failed ability ends your turn too", () => {
    const { state } = resolveAbility(duo(), "g", "quick-draw", undefined, FAILED);
    assert.equal(state.activeId, "t");
    assert.equal(state.dragon.health, state.dragon.maxHealth);
  });

  test("the dragon attacks after everyone has had a turn", () => {
    const state = skipToDragon(duo());
    assert.equal(state.activeId, undefined);
    assert.equal(state.defense?.attack, TURNS[0]?.[0]);
  });

  test("a new round starts after the dragon's second attack", () => {
    const second = defendPerfectly(skipToDragon(duo())).state;
    assert.equal(second.defense?.attack, TURNS[0]?.[1]);
    const after = defendPerfectly(second).state;
    assert.deepEqual([after.round, after.activeId, after.defense], [2, "g", undefined]);
  });

  test("skipping someone else's turn is refused", () => {
    assert.deepEqual(skipTurn(duo(), "t"), { refused: "It isn't your turn." });
  });

  test("a downed fighter's turn is passed over", () => {
    const state = changed(duo(), (draft) => (fighter(draft, "t").downed = true));
    assert.ok(skip(state).defense);
  });
});

describe("choosing an ability", () => {
  test("another class's ability is refused", () => {
    assert.equal(abilityBlocker(duo(), "g", "smash"), "That isn't one of your abilities.");
  });

  test("an ability for an ally needs a target", () => {
    const state = fightOf(member("s", "surgeon"), member("t", "troll"));
    assert.match(abilityRefusal(state, "s", "stitch", undefined) ?? "", /Pick a teammate/);
    assert.equal(abilityRefusal(state, "s", "stitch", "t"), undefined);
  });

  test("the surgeon can heal themselves, but the troll can't guard themselves", () => {
    const state = fightOf(member("s", "surgeon"), member("t", "troll"));
    const ids = (playerId: string, abilityId: string) =>
      allyTargets(state, playerId, abilityId).map(({ id }) => id);
    assert.deepEqual(ids("s", "stitch"), ["s", "t"]);
    assert.deepEqual(ids("t", "guard"), ["s"]);
  });

  test("guard is blocked when nobody else stands", () => {
    const alone = fightOf(member("t", "troll"));
    assert.equal(abilityBlocker(alone, "t", "guard"), "There's no teammate left to help.");
  });

  test("protecting everyone else is blocked when nobody else stands", () => {
    const alone = fightOf(member("c", "carnie"));
    assert.equal(abilityBlocker(alone, "c", "step-right-up"), "There's no teammate left to help.");
  });

  test("every ability has a rule", () => {
    assert.deepEqual(
      ABILITIES.map(({ id }) => id).toSorted(),
      Object.keys(ABILITY_RULES).toSorted(),
    );
  });
});

describe("abilities", () => {
  test("damage abilities hurt the dragon by their base at normal power", () => {
    const { state } = resolveAbility(duo(), "g", "quick-draw", undefined, STEADY);
    assert.ok(state.dragon.health < state.dragon.maxHealth);
    assert.equal(state.stats.g?.damageDealt, state.dragon.maxHealth - state.dragon.health);
  });

  test("the surgeon can hurt the dragon when nobody needs healing", () => {
    const healthy = fightOf(member("s", "surgeon"));
    assert.equal(abilityRefusal(healthy, "s", "malpractice", undefined), undefined);
    const { state } = resolveAbility(healthy, "s", "malpractice", undefined, STEADY);
    assert.ok(state.dragon.health < healthy.dragon.health);
  });

  test("a stitch heals at the start of the ally's turns", () => {
    const hurt = changed(fightOf(member("s", "surgeon"), member("t", "troll")), (draft) => {
      fighter(draft, "t").health = 50;
    });
    const { state } = resolveAbility(hurt, "s", "stitch", "t", STEADY);
    assert.ok(fighter(state, "t").health > 50);
    assert.equal(fighter(state, "t").mending?.turnsLeft, 2);
  });

  test("a transplant past full health becomes a shield", () => {
    const state = fightOf(member("s", "surgeon"), member("t", "troll"));
    const after = resolveAbility(state, "s", "transplant", "t", STEADY).state;
    assert.ok(fighter(after, "t").shield > 0);
  });

  test("a shield soaks damage before health", () => {
    const state = skipToDragon(
      changed(fightOf(member("t", "troll")), (draft) => (fighter(draft, "t").shield = 1000)),
    );
    const after = standStill(state).state;
    assert.equal(fighter(after, "t").health, fighter(after, "t").maxHealth);
  });

  test("guard lowers the damage an ally takes", () => {
    const damageTaken = (block: number) => {
      const state = changed(fightOf(member("t", "troll")), (draft) => {
        fighter(draft, "t").block = block;
      });
      return 160 - fighter(standStill(skipToDragon(state)).state, "t").health;
    };
    assert.equal(damageTaken(0.5), damageTaken(0) / 2);
  });

  test("trash talk lowers the damage everyone but the troll takes", () => {
    const state = resolveAbility(trioLedBy("troll"), "x", "trash-talk", undefined, STEADY).state;
    assert.deepEqual(
      blocksOf(state).map((block) => block > 0),
      [false, true, true],
    );
  });

  test("guard protects one ally more than trash talk does", () => {
    const start = trioLedBy("troll");
    const guarded = resolveAbility(start, "x", "guard", "g", STEADY).state;
    const insulted = resolveAbility(start, "x", "trash-talk", undefined, STEADY).state;
    assert.ok(fighter(guarded, "g").block > fighter(insulted, "g").block);
  });

  test("step right up shields everyone but the carnie", () => {
    const start = trioLedBy("carnie");
    const state = resolveAbility(start, "x", "step-right-up", undefined, STEADY).state;
    assert.deepEqual(
      state.fighters.map(({ shield }) => shield > 0),
      [false, true, true],
    );
  });

  test("trash talk covers both dragon attacks and then wears off", () => {
    const start = resolveAbility(trioLedBy("troll"), "x", "trash-talk", undefined, STEADY).state;
    const second = defendPerfectly(skipToDragon(start)).state;
    assert.deepEqual(blocksOf(second), blocksOf(start));
    assert.deepEqual(blocksOf(defendPerfectly(second).state), [0, 0, 0]);
  });

  test("bumper car hits the dragon back when an attack lands", () => {
    const start = fightOf(member("c", "carnie"));
    const bumping = resolveAbility(start, "c", "bumper-car", undefined, STEADY).state;
    const update = standStill(bumping);
    assert.ok(textsOf(update).some((text) => /bumper hits back/.test(text)));
    assert.ok(update.state.dragon.health < bumping.dragon.health);
  });

  test("a called shot costs the dragon its second attack", () => {
    const start = fightOf(member("g", "gunslinger"));
    const state = resolveAbility(start, "g", "called-shot", undefined, STEADY).state;
    assert.equal(state.defense?.attack, TURNS[0]?.[0]);
    assert.equal(defendPerfectly(state).state.round, 2);
    assert.equal(state.stats.g?.chokes, 1);
  });

  test("an anthem makes the next defense easier, once", () => {
    const start = fightOf(member("b", "bard"), member("g", "gunslinger"));
    const sung = resolveAbility(start, "b", "anthem", undefined, STEADY).state;
    assert.ok(boostOf(sung, "g") > 0);
    const facingBite = changed(skipToDragon(sung), () => {});
    const eased = facingBite.defense?.eases[facingBite.defense.defenderIds[0] ?? ""] ?? 0;
    const target = facingBite.defense?.defenderIds[0] ?? "";
    assert.equal(eased > 1, target === "g");
    assert.equal(boostOf(facingBite, target), 0);
  });

  test("a dirge weakens both attacks and then wears off", () => {
    const start = fightOf(member("b", "bard"));
    const first = resolveAbility(start, "b", "dirge", undefined, STEADY).state;
    const second = defendPerfectly(first).state;
    assert.ok(second.dragon.weakening > 0);
    assert.equal(defendPerfectly(second).state.dragon.weakening, 0);
  });

  test("extract removes every debuff from one ally", () => {
    const state = resolveAbility(debuffedPair("surgeon"), "x", "extract", "t", STEADY).state;
    assert.deepEqual(debuffsOf(state, "t"), []);
  });

  test("a cleansing chord removes one debuff, and a crit removes all", () => {
    const start = debuffedPair("bard");
    const steady = resolveAbility(start, "x", "cleansing-chord", undefined, STEADY).state;
    const crit = resolveAbility(start, "x", "cleansing-chord", undefined, CRIT).state;
    assert.equal(debuffsOf(steady, "t").length, 1);
    assert.equal(debuffsOf(crit, "t").length, 0);
  });
});

function trioLedBy(classId: ClassId): FightState {
  return fightOf(member("x", classId), member("g", "gunslinger"), member("s", "surgeon"));
}

function blocksOf(state: FightState): number[] {
  return state.fighters.map(({ block }) => block);
}

function debuffedPair(classId: ClassId): FightState {
  return changed(fightOf(member("x", classId), member("t", "troll")), (draft) => {
    fighter(draft, "t").debuffs = { blind: 1, confused: 2 };
  });
}

describe("the dragon's attacks", () => {
  test("the bite goes for whoever hurt the dragon most", () => {
    const threatened = changed(duo(), (draft) => (fighter(draft, "t").threat = 40));
    assert.deepEqual(facing("bite", threatened).defense?.defenderIds, ["t"]);
  });

  test("an attack takes as many people as it needs", () => {
    const four = fightOf(
      member("g", "gunslinger"),
      member("t", "troll"),
      member("s", "surgeon"),
      member("b", "bard"),
    );
    assert.equal(facing("bite", four).defense?.defenderIds.length, 1);
    assert.equal(facing("tail", four).defense?.defenderIds.length, 2);
    assert.equal(facing("flame", four).defense?.defenderIds.length, 3);
  });

  test("a small party defends with everyone it has", () => {
    assert.deepEqual(facing("flame", duo()).defense?.defenderIds.toSorted(), ["g", "t"]);
  });

  test("the second attack picks people who haven't defended yet", () => {
    const first = facing("bite", duo());
    const four = changed(first, (draft) => (draft.dragon.attacksLeft = ["bite"]));
    const second = defendPerfectly(four).state;
    assert.notDeepEqual(second.defense?.defenderIds, first.defense?.defenderIds);
  });

  test("someone who is offline isn't picked while a teammate is here", () => {
    const state = markAway(
      changed(duo(), (draft) => (fighter(draft, "g").threat = 99)),
      "g",
    );
    assert.deepEqual(facing("bite", state).defense?.defenderIds, ["t"]);
  });

  test("failing a defense hurts the defenders", () => {
    const state = skipToDragon(fightOf(member("t", "troll")));
    const after = standStill(state).state;
    assert.ok(fighter(after, "t").health < fighter(after, "t").maxHealth);
    assert.ok((after.stats.t?.damageTaken.bite ?? 0) > 0);
  });

  test("a perfect defense still takes the attack's least damage", () => {
    for (const attack of ["bite", "tail", "rocks", "imps", "flame"] as const) {
      const state = facing(attack, fightOf(member("t", "troll")));
      const after = defendPerfectly(state).state;
      assert.equal(after.stats.t?.damageTaken[attack], ATTACKS[attack].leastDamage);
    }
  });

  test("a perfect defense leaves no debuff", () => {
    for (const attack of ["imps", "flame"] as const) {
      const state = changed(facing(attack, fightOf(member("t", "troll"))), (draft) => {
        draft.dragon.attacksLeft = [];
      });
      assert.deepEqual(debuffsOf(defendPerfectly(state).state, "t"), []);
    }
  });

  test("a perfect defense counts towards the defender's stats", () => {
    const after = defendPerfectly(skipToDragon(fightOf(member("t", "troll")))).state;
    assert.equal(after.stats.t?.perfectDefenses, 1);
  });

  test("a defender the least damage knocks out doesn't strike back", () => {
    const frail = changed(skipToDragon(fightOf(member("t", "troll"))), (draft) => {
      fighter(draft, "t").health = 1;
    });
    const { state } = defendPerfectly(frail);
    assert.equal(state.dragon.health, frail.dragon.health);
  });

  test("a perfect defense strikes back", () => {
    const state = skipToDragon(duo());
    const update = defendPerfectly(state);
    assert.ok(textsOf(update).some((text) => text.startsWith("Perfect defense!")));
    assert.equal(
      state.dragon.health - update.state.dragon.health,
      FIGHT_SETTINGS.defense.counterattack,
    );
  });

  test("the fire blinds whoever it burns, for their next turn", () => {
    const state = facing("flame", fightOf(member("t", "troll"), member("c", "carnie")));
    const sturdy = changed(state, (draft) => {
      draft.fighters.forEach((one) => (one.shield = 1000));
      draft.dragon.attacksLeft = [];
    });
    assert.deepEqual(debuffsOf(standStill(sturdy).state, "t"), ["blind"]);
  });

  test("the imps confuse whoever they scratch", () => {
    const state = changed(facing("imps", fightOf(member("t", "troll"))), (draft) => {
      draft.dragon.attacksLeft = [];
    });
    assert.deepEqual(debuffsOf(standStill(state).state, "t"), ["confused"]);
  });

  test("swatted imps are counted", () => {
    const state = facing("imps", fightOf(member("t", "troll")));
    assert.ok((defendPerfectly(state).state.stats.t?.impsKilled ?? 0) > 0);
  });

  test("below half health the dragon enrages and its attacks get fierce", () => {
    const weak = changed(duo(), (draft) => (draft.dragon.health = draft.dragon.maxHealth / 2 + 1));
    const { state } = resolveAbility(weak, "g", "quick-draw", undefined, STEADY);
    assert.equal(state.dragon.enraged, true);
    assert.equal(skipToDragon(state).defense?.fierce, true);
  });
});

describe("going down and coming back", () => {
  test("the fight is lost when everyone is down", () => {
    const frail = changed(skipToDragon(fightOf(member("g", "gunslinger"))), (draft) => {
      fighter(draft, "g").health = 1;
    });
    const { state } = standStill(frail);
    assert.deepEqual([state.outcome, state.defense], ["lost", undefined]);
  });

  test("the fight is won when the dragon's health runs out", () => {
    const nearly = changed(duo(), (draft) => (draft.dragon.health = 1));
    const { state } = resolveAbility(nearly, "g", "quick-draw", undefined, STEADY);
    assert.equal(state.outcome, "won");
  });

  test("a revive brings a teammate back and uses the turn", () => {
    const state = changed(duo(), (draft) => (fighter(draft, "t").downed = true));
    const after = resolveRevive(state, "g", "t", STEADY).state;
    assert.equal(fighter(after, "t").downed, false);
    assert.equal(after.activeId, "t");
  });

  test("a teammate can be revived only once a fight", () => {
    const state = changed(duo(), (draft) => {
      Object.assign(fighter(draft, "t"), { downed: true, revived: true });
    });
    assert.match(reviveRefusal(state, "g", "t") ?? "", /already revived/);
  });

  test("someone who leaves on their turn hands it on", () => {
    const { state } = dropFighter(duo(), "g");
    assert.deepEqual([fighter(state, "g").downed, state.activeId], [true, "t"]);
  });
});

describe("a whole fight", () => {
  test("a good party beats the dragon and a careless one loses", () => {
    assert.equal(playedOut(0.85).outcome, "won");
    assert.equal(playedOut(0).outcome, "lost");
  });
});

function playedOut(skill: number): FightState {
  let state = duo();
  const score = skill === 0 ? 0.05 : skill;
  for (let step = 0; step < 400 && state.outcome === undefined; step++) {
    if (state.defense !== undefined) {
      const moves = skill === 0 ? {} : movesOfSkill(state.defense, skill, step);
      state = resolveDefense(state, moves).state;
      continue;
    }
    const ability = state.activeId === "g" ? "fan-the-hammer" : "smash";
    const result = { failed: false, score, summary: "" };
    state = resolveAbility(state, state.activeId ?? "", ability, undefined, result).state;
  }
  return state;
}
