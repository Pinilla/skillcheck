import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ABILITIES } from "../../src/game/abilities.ts";
import type { Point } from "../../src/game/geometry.ts";
import type { MinigameResult } from "../../src/game/minigames/minigame.ts";
import {
  DRAGON_TARGET_ID,
  abilityRefusal,
  debuffsOf,
  enemiesInRange,
  resolveRevive,
  reviveRefusal,
  boostOf,
  dropFighter,
  endTurn,
  moveFighter,
  resolveAbility,
  startFight,
  targetsInRange,
  walkableTiles,
  type FightMember,
} from "../../src/game/fight/fight.ts";
import { ABILITY_RULES, FIGHT_SETTINGS } from "../../src/game/fight/rules.ts";
import {
  fighterById,
  type FightRefusal,
  type FightState,
  type FightUpdate,
} from "../../src/game/fight/state.ts";

const TROLL: FightMember = { id: "t", name: "Tom", classId: "troll" };
const SURGEON: FightMember = { id: "s", name: "Sue", classId: "surgeon" };
const GUNSLINGER: FightMember = { id: "g", name: "Gus", classId: "gunslinger" };
const BARD: FightMember = { id: "b", name: "Bea", classId: "bard" };
const SOLID: MinigameResult = { failed: false, score: 0.6, summary: "" };
const PERFECT: MinigameResult = { failed: false, score: 1, summary: "" };
const FAILED: MinigameResult = { failed: true, score: 0, summary: "" };

function updated(outcome: FightUpdate | FightRefusal): FightUpdate {
  if ("refused" in outcome) {
    assert.fail(outcome.refused);
  }
  return outcome;
}

function withChanges(state: FightState, change: (draft: FightState) => void): FightState {
  const draft = structuredClone(state);
  change(draft);
  return draft;
}

function placed(state: FightState, tiles: Record<string, Point>): FightState {
  return withChanges(state, (draft) => {
    for (const fighter of draft.fighters) {
      fighter.tile = tiles[fighter.id] ?? fighter.tile;
    }
  });
}

function fighter(state: FightState, id: string) {
  const found = fighterById(state, id);
  assert.ok(found);
  return found;
}

function endEveryTurn(state: FightState): FightUpdate {
  let update: FightUpdate = { state, events: [] };
  const firstRound = state.round;
  const events = [];
  while (update.state.round === firstRound && update.state.outcome === undefined) {
    update = updated(endTurn(update.state, update.state.activeId ?? ""));
    events.push(...update.events);
  }
  return { state: update.state, events };
}

describe("starting a fight", () => {
  test("fighters start on the bottom row with their class's health and the first one acts", () => {
    const fight = startFight([TROLL, GUNSLINGER]);
    assert.deepEqual(fighter(fight, "t").tile, FIGHT_SETTINGS.startTiles[0]);
    assert.equal(fighter(fight, "t").health, FIGHT_SETTINGS.maxHealth.troll);
    assert.equal(fighter(fight, "g").health, FIGHT_SETTINGS.maxHealth.gunslinger);
    assert.equal(fight.activeId, "t");
    assert.equal(fight.actionPoints, FIGHT_SETTINGS.actionPoints);
  });

  test("every ability has a fight rule", () => {
    for (const ability of ABILITIES) {
      assert.ok(ABILITY_RULES[ability.id], ability.id);
    }
  });
});

describe("moving", () => {
  test("each tile walked costs one action point", () => {
    const fight = startFight([GUNSLINGER]);
    const moved = updated(moveFighter(fight, "g", { x: 3, y: 7 })).state;
    assert.deepEqual(fighter(moved, "g").tile, { x: 3, y: 7 });
    assert.equal(moved.actionPoints, 1);
  });

  test("a tile further than the action points left is refused", () => {
    const fight = startFight([GUNSLINGER]);
    assert.deepEqual(moveFighter(fight, "g", { x: 3, y: 5 }), {
      refused: "You can't reach that tile.",
    });
  });

  test("nobody can walk through the dragon or another fighter", () => {
    const fight = placed(startFight([GUNSLINGER, BARD]), {
      g: { x: 5, y: 5 },
      b: { x: 6, y: 5 },
    });
    const walkable = walkableTiles(fight, "g");
    assert.equal(walkable.has("5,4"), true);
    assert.equal(walkable.has("5,3"), false);
    assert.equal(walkable.has("6,5"), false);
  });

  test("only the fighter whose turn it is can move", () => {
    const fight = startFight([GUNSLINGER, BARD]);
    assert.deepEqual(moveFighter(fight, "b", { x: 5, y: 9 }), { refused: "It isn't your turn." });
  });
});

describe("abilities", () => {
  test("a hit damages the dragon by the base damage times the power", () => {
    const fight = startFight([GUNSLINGER]);
    const after = resolveAbility(fight, "g", "quick-draw", undefined, SOLID).state;
    assert.equal(after.dragon.health, FIGHT_SETTINGS.dragon.health - Math.round(45 * 0.8));
    assert.equal(after.actionPoints, FIGHT_SETTINGS.actionPoints - FIGHT_SETTINGS.abilityCost);
  });

  test("a failed minigame does nothing but still spends the ability", () => {
    const fight = startFight([GUNSLINGER]);
    const after = resolveAbility(fight, "g", "quick-draw", undefined, FAILED).state;
    assert.equal(after.dragon.health, FIGHT_SETTINGS.dragon.health);
    assert.equal(after.abilityUsed, true);
  });

  test("only one ability per turn", () => {
    const fight = startFight([GUNSLINGER]);
    const after = resolveAbility(fight, "g", "quick-draw", undefined, SOLID).state;
    assert.equal(
      abilityRefusal(after, "g", "quick-draw", undefined),
      "You already used an ability this turn.",
    );
  });

  test("an ability needs two action points", () => {
    const fight = withChanges(startFight([GUNSLINGER]), (draft) => {
      draft.actionPoints = 1;
    });
    assert.equal(
      abilityRefusal(fight, "g", "quick-draw", undefined),
      "An ability needs 2 action points.",
    );
  });

  test("smash needs the troll next to the dragon", () => {
    const far = startFight([TROLL]);
    assert.match(abilityRefusal(far, "t", "smash", undefined) ?? "", /out of range/);
    const close = placed(far, { t: { x: 5, y: 4 } });
    assert.equal(abilityRefusal(close, "t", "smash", undefined), undefined);
  });

  test("another class's ability is refused", () => {
    const fight = startFight([GUNSLINGER]);
    assert.equal(
      abilityRefusal(fight, "g", "smash", undefined),
      "That isn't one of your abilities.",
    );
  });

  test("a heal restores health but never past the maximum", () => {
    const fight = withChanges(startFight([SURGEON, GUNSLINGER]), (draft) => {
      fighter(draft, "g").health = 90;
    });
    const after = resolveAbility(fight, "s", "transplant", "g", PERFECT).state;
    assert.equal(fighter(after, "g").health, 100);
  });

  test("guard can't target the troll itself", () => {
    const fight = startFight([TROLL, GUNSLINGER]);
    assert.deepEqual(
      targetsInRange(fight, "t", "guard").map((target) => target.id),
      ["g"],
    );
  });

  test("anthem inspires nearby allies until they use an ability", () => {
    const fight = startFight([BARD, GUNSLINGER]);
    const inspired = resolveAbility(fight, "b", "anthem", undefined, SOLID).state;
    assert.equal(boostOf(inspired, "g"), 0.8);
    assert.equal(boostOf(inspired, "b"), 0);
    const gunslingerTurn = updated(endTurn(inspired, "b")).state;
    const used = resolveAbility(gunslingerTurn, "g", "quick-draw", undefined, SOLID).state;
    assert.equal(boostOf(used, "g"), 0);
  });

  test("bringing the dragon to zero wins the fight", () => {
    const fight = withChanges(startFight([GUNSLINGER]), (draft) => {
      draft.dragon.health = 10;
    });
    const after = resolveAbility(fight, "g", "quick-draw", undefined, SOLID);
    assert.equal(after.state.outcome, "won");
    assert.equal(after.events.at(-1)?.text, "The dragon falls. Victory!");
  });
});

describe("the dragon's turn", () => {
  test("after the last fighter ends their turn the dragon acts and round two begins", () => {
    const fight = startFight([TROLL, GUNSLINGER]);
    const afterTroll = updated(endTurn(fight, "t")).state;
    assert.equal(afterTroll.activeId, "g");
    const nextRound = updated(endTurn(afterTroll, "g"));
    assert.equal(nextRound.state.round, 2);
    assert.equal(nextRound.state.activeId, "t");
    assert.ok(nextRound.events.some((event) => event.text === "The dragon's turn."));
  });

  test("the dragon stomps two tiles toward the nearest fighter", () => {
    const fight = placed(startFight([GUNSLINGER]), { g: { x: 5, y: 10 } });
    const after = endEveryTurn(fight).state;
    assert.deepEqual(after.dragon.corner, { x: 4, y: 3 });
    assert.equal(after.dragon.facing, "south");
  });

  test("the dragon bites a fighter in front of it", () => {
    const fight = placed(startFight([GUNSLINGER]), { g: { x: 5, y: 5 } });
    const after = endEveryTurn(fight).state;
    assert.equal(fighter(after, "g").health, 100 - FIGHT_SETTINGS.dragon.bite);
  });

  test("a taunt pulls the bite onto the troll even when someone else is closer", () => {
    const fight = placed(startFight([TROLL, GUNSLINGER]), {
      t: { x: 7, y: 5 },
      g: { x: 5, y: 4 },
    });
    const taunted = resolveAbility(fight, "t", "taunt", undefined, SOLID).state;
    const after = endEveryTurn(taunted).state;
    assert.equal(
      fighter(after, "t").health,
      FIGHT_SETTINGS.maxHealth.troll - FIGHT_SETTINGS.dragon.bite,
    );
    assert.equal(fighter(after, "g").health, 100);
  });

  test("a guarded ally takes less from the bite", () => {
    const fight = placed(startFight([TROLL, GUNSLINGER]), {
      t: { x: 3, y: 6 },
      g: { x: 5, y: 4 },
    });
    const guarded = resolveAbility(fight, "t", "guard", "g", SOLID).state;
    const after = endEveryTurn(guarded).state;
    const block = 0.6 * 0.8;
    assert.equal(
      fighter(after, "g").health,
      100 - Math.round(FIGHT_SETTINGS.dragon.bite * (1 - block)),
    );
  });

  test("a dirge weakens the dragon's next attacks", () => {
    const fight = placed(startFight([BARD]), { b: { x: 5, y: 5 } });
    const weakened = resolveAbility(fight, "b", "dirge", undefined, SOLID).state;
    const after = endEveryTurn(weakened).state;
    const weakening = 0.4 * 0.8;
    assert.equal(
      fighter(after, "b").health,
      100 - Math.round(FIGHT_SETTINGS.dragon.bite * (1 - weakening)),
    );
    assert.equal(after.dragon.weakening, 0);
  });

  test("the tail whip hits fighters behind the dragon, and a wall stops the knockback", () => {
    const fight = placed(startFight([TROLL, GUNSLINGER]), {
      t: { x: 5, y: 0 },
      g: { x: 0, y: 11 },
    });
    const after = endEveryTurn(fight);
    const whip = after.events.find((event) => event.text.startsWith("Tail whip!"));
    assert.equal(
      whip?.text,
      `Tail whip! Tom takes ${FIGHT_SETTINGS.dragon.tailWhip} and is knocked back.`,
    );
    assert.deepEqual(fighter(after.state, "t").tile, { x: 5, y: 0 });
  });

  test("a whipped fighter flies two tiles when there is room", () => {
    const fight = withChanges(
      placed(startFight([GUNSLINGER, BARD]), {
        g: { x: 5, y: 2 },
        b: { x: 0, y: 11 },
      }),
      (draft) => {
        draft.dragon.corner = { x: 4, y: 3 };
        draft.dragon.facing = "south";
      },
    );
    const after = endEveryTurn(fight).state;
    assert.deepEqual(fighter(after, "g").tile, { x: 5, y: 0 });
  });

  test("a fighter at zero health is downed and skipped", () => {
    const fight = withChanges(
      placed(startFight([TROLL, GUNSLINGER]), {
        t: { x: 0, y: 11 },
        g: { x: 5, y: 4 },
      }),
      (draft) => {
        fighter(draft, "g").health = 10;
      },
    );
    const after = endEveryTurn(fight).state;
    assert.equal(fighter(after, "g").downed, true);
    const trollTurn = updated(endTurn(after, "t")).state;
    assert.equal(trollTurn.round, 3);
  });

  test("when everyone is down the fight is lost", () => {
    const fight = withChanges(placed(startFight([GUNSLINGER]), { g: { x: 5, y: 4 } }), (draft) => {
      fighter(draft, "g").health = 10;
    });
    const after = endEveryTurn(fight);
    assert.equal(after.state.outcome, "lost");
    assert.equal(after.events.at(-1)?.text, "Everyone is down. The dragon wins.");
  });

  test("a fighter who leaves on their turn passes it on", () => {
    const fight = startFight([TROLL, GUNSLINGER]);
    const after = dropFighter(fight, "t").state;
    assert.equal(fighter(after, "t").downed, true);
    assert.equal(after.activeId, "g");
  });

  test("every event carries the fight as it was right after it", () => {
    const fight = placed(startFight([GUNSLINGER]), { g: { x: 5, y: 5 } });
    const { events } = endEveryTurn(fight);
    const bite = events.find((event) => event.text.startsWith("The dragon bites"));
    assert.equal(bite?.after.fighters[0]?.health, 100 - FIGHT_SETTINGS.dragon.bite);
  });
});

function dragonTurn(state: FightState): FightUpdate {
  return endEveryTurn(state);
}

function onDragonTurn(state: FightState, turnsTaken: number): FightState {
  return withChanges(state, (draft) => {
    draft.dragon.turnsTaken = turnsTaken;
  });
}

function primedFlame(state: FightState): FightState {
  const primed = dragonTurn(onDragonTurn(state, 1)).state;
  assert.ok(primed.dragon.flame.length > 0);
  return primed;
}

describe("flame breath", () => {
  test("on its second turn the dragon marks a cone of fire for next turn", () => {
    const fight = placed(startFight([GUNSLINGER]), { g: { x: 0, y: 11 } });
    const after = dragonTurn(onDragonTurn(fight, 1));
    assert.ok(after.state.dragon.flame.length > 0);
    assert.ok(after.events.some((event) => event.text.includes("draws a deep breath")));
  });

  test("fighters on the marked tiles are burned and blinded, and the dragon doesn't bite", () => {
    const primed = primedFlame(placed(startFight([GUNSLINGER]), { g: { x: 0, y: 11 } }));
    const inFire = primed.dragon.flame[0];
    assert.ok(inFire);
    const after = dragonTurn(placed(primed, { g: inFire })).state;
    const gus = fighter(after, "g");
    assert.equal(gus.health, 100 - FIGHT_SETTINGS.flame.damage);
    assert.deepEqual(debuffsOf(after, "g"), ["blind"]);
    assert.deepEqual(after.dragon.flame, []);
  });

  test("rubble between the dragon and a fighter shields them from the flame", () => {
    const primed = primedFlame(placed(startFight([GUNSLINGER]), { g: { x: 0, y: 11 } }));
    const facingDown = primed.dragon.facing === "south";
    assert.ok(facingDown);
    const behindRubble = withChanges(
      placed(primed, { g: { x: 5, y: primed.dragon.corner.y + 6 } }),
      (draft) => {
        draft.dragon.flame = [{ x: 5, y: draft.dragon.corner.y + 6 }];
        draft.rubble = [{ x: 5, y: draft.dragon.corner.y + 4 }];
      },
    );
    const after = dragonTurn(behindRubble).state;
    assert.equal(fighter(after, "g").health, 100);
  });

  test("a staggered dragon chokes on its flame", () => {
    const primed = primedFlame(placed(startFight([GUNSLINGER]), { g: { x: 0, y: 11 } }));
    const shot = resolveAbility(primed, "g", "called-shot", undefined, SOLID).state;
    const inFire = shot.dragon.flame[0];
    assert.ok(inFire);
    const after = dragonTurn(placed(shot, { g: inFire }));
    assert.equal(fighter(after.state, "g").debuffs.blind, 0);
    assert.ok(after.events.some((event) => event.text.includes("chokes on its flame")));
  });

  test("blindness lasts through two of the fighter's turns", () => {
    const blinded = withChanges(
      placed(startFight([GUNSLINGER]), { g: { x: 0, y: 11 } }),
      (draft) => {
        fighter(draft, "g").debuffs.blind = FIGHT_SETTINGS.flame.blindTurns;
      },
    );
    const once = dragonTurn(blinded).state;
    assert.deepEqual(debuffsOf(once, "g"), ["blind"]);
    const twice = dragonTurn(once).state;
    assert.deepEqual(debuffsOf(twice, "g"), []);
  });
});

describe("imps", () => {
  test("on its third turn the dragon summons two imps", () => {
    const fight = placed(startFight([GUNSLINGER]), { g: { x: 5, y: 11 } });
    const after = dragonTurn(onDragonTurn(fight, 2)).state;
    assert.equal(after.imps.length, FIGHT_SETTINGS.imps.perSummon);
  });

  test("imps go for the surgeon and confuse them", () => {
    const fight = withChanges(
      placed(startFight([GUNSLINGER, SURGEON]), {
        g: { x: 10, y: 11 },
        s: { x: 2, y: 9 },
      }),
      (draft) => {
        draft.imps = [{ id: "imp-1", tile: { x: 1, y: 7 }, health: 30, maxHealth: 30 }];
      },
    );
    const after = dragonTurn(fight).state;
    assert.equal(fighter(after, "s").debuffs.confused, FIGHT_SETTINGS.imps.confusedTurns);
    assert.equal(fighter(after, "g").debuffs.confused, 0);
  });

  test("a gunslinger can shoot an imp instead of the dragon", () => {
    const fight = withChanges(startFight([GUNSLINGER]), (draft) => {
      draft.imps = [{ id: "imp-1", tile: { x: 3, y: 7 }, health: 30, maxHealth: 30 }];
    });
    assert.deepEqual(
      enemiesInRange(fight, "g", "quick-draw").map((enemy) => enemy.id),
      [DRAGON_TARGET_ID, "imp-1"],
    );
    const after = resolveAbility(fight, "g", "quick-draw", "imp-1", SOLID).state;
    assert.deepEqual(after.imps, []);
    assert.equal(after.dragon.health, FIGHT_SETTINGS.dragon.health);
  });
});

describe("curing", () => {
  test("extract pulls every debuff out of a teammate", () => {
    const fight = withChanges(
      placed(startFight([SURGEON, GUNSLINGER]), { s: { x: 5, y: 10 }, g: { x: 6, y: 10 } }),
      (draft) => {
        fighter(draft, "g").debuffs = { blind: 2, confused: 1 };
      },
    );
    const after = resolveAbility(fight, "s", "extract", "g", SOLID).state;
    assert.deepEqual(debuffsOf(after, "g"), []);
  });

  test("cleansing chord removes one debuff from everyone in its reach", () => {
    const fight = withChanges(
      placed(startFight([BARD, GUNSLINGER]), { b: { x: 5, y: 10 }, g: { x: 6, y: 10 } }),
      (draft) => {
        fighter(draft, "g").debuffs = { blind: 2, confused: 1 };
        fighter(draft, "b").debuffs = { blind: 0, confused: 2 };
      },
    );
    const after = resolveAbility(fight, "b", "cleansing-chord", undefined, SOLID).state;
    assert.deepEqual(debuffsOf(after, "g"), ["confused"]);
    assert.deepEqual(debuffsOf(after, "b"), []);
  });
});

describe("phase two", () => {
  test("dropping the dragon to half health starts phase two", () => {
    const fight = withChanges(startFight([GUNSLINGER]), (draft) => {
      draft.dragon.health = FIGHT_SETTINGS.dragon.health / 2 + 10;
    });
    const after = resolveAbility(fight, "g", "quick-draw", undefined, SOLID);
    assert.equal(after.state.dragon.enraged, true);
    assert.ok(after.events.some((event) => event.text.includes("Phase two")));
  });

  test("an enraged dragon marks debris above the fighters", () => {
    const fight = withChanges(placed(startFight([GUNSLINGER]), { g: { x: 0, y: 11 } }), (draft) => {
      draft.dragon.enraged = true;
    });
    const after = dragonTurn(fight).state;
    assert.deepEqual(after.debris, [{ x: 0, y: 11 }]);
  });

  test("debris hurts whoever stays and leaves rubble where nobody stood", () => {
    const fight = withChanges(
      placed(startFight([GUNSLINGER, BARD]), {
        g: { x: 0, y: 11 },
        b: { x: 11, y: 11 },
      }),
      (draft) => {
        draft.debris = [
          { x: 0, y: 11 },
          { x: 10, y: 11 },
        ];
      },
    );
    const after = dragonTurn(fight).state;
    assert.equal(fighter(after, "g").health, 100 - FIGHT_SETTINGS.debris.damage);
    assert.deepEqual(after.rubble, [{ x: 10, y: 11 }]);
  });

  test("nobody can walk onto rubble", () => {
    const fight = withChanges(startFight([GUNSLINGER]), (draft) => {
      draft.rubble = [{ x: 3, y: 9 }];
    });
    assert.equal(walkableTiles(fight, "g").has("3,9"), false);
  });

  test("the dragon crushes rubble it walks over", () => {
    const fight = withChanges(placed(startFight([GUNSLINGER]), { g: { x: 5, y: 10 } }), (draft) => {
      draft.rubble = [{ x: 5, y: 5 }];
    });
    const after = dragonTurn(fight).state;
    assert.deepEqual(after.rubble, []);
  });
});

describe("revives", () => {
  function downedGunslinger(): FightState {
    return withChanges(
      placed(startFight([SURGEON, GUNSLINGER]), {
        s: { x: 5, y: 10 },
        g: { x: 6, y: 10 },
      }),
      (draft) => {
        const gus = fighter(draft, "g");
        gus.downed = true;
        gus.health = 0;
      },
    );
  }

  test("a teammate standing next to the downed fighter can revive them", () => {
    assert.equal(reviveRefusal(downedGunslinger(), "s", "g"), undefined);
  });

  test("a teammate too far away can't", () => {
    const far = placed(downedGunslinger(), { s: { x: 2, y: 10 } });
    assert.equal(reviveRefusal(far, "s", "g"), "Stand next to Gus to revive them.");
  });

  test("a good revive brings them back with part of their health", () => {
    const after = resolveRevive(downedGunslinger(), "s", "g", SOLID).state;
    const gus = fighter(after, "g");
    assert.equal(gus.downed, false);
    assert.equal(gus.health, Math.round(100 * FIGHT_SETTINGS.revive.baseHealthFraction * 0.8));
    assert.equal(after.abilityUsed, true);
  });

  test("a failed revive leaves them down but doesn't use up their revive", () => {
    const after = resolveRevive(downedGunslinger(), "s", "g", FAILED).state;
    assert.equal(fighter(after, "g").downed, true);
    assert.equal(fighter(after, "g").revived, false);
  });

  test("each fighter can only be revived once per fight", () => {
    const revived = resolveRevive(downedGunslinger(), "s", "g", SOLID).state;
    const downedAgain = withChanges(revived, (draft) => {
      const gus = fighter(draft, "g");
      gus.downed = true;
      gus.health = 0;
      draft.abilityUsed = false;
      draft.actionPoints = 4;
    });
    assert.equal(reviveRefusal(downedAgain, "s", "g"), "Gus was already revived once this fight.");
  });
});
