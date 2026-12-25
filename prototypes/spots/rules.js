const Rules = (() => {
  const RING = ["north", "east", "south", "west"];
  const FAR_BACK = "back";
  const NEIGHBORS = {
    north: ["west", "east"],
    east: ["north", "south", "back"],
    south: ["west", "east", "back"],
    west: ["north", "south", "back"],
    back: ["west", "south", "east"],
  };
  const SPOT_NAMES = {
    north: "the top spot",
    east: "the right spot",
    south: "the bottom spot",
    west: "the left spot",
    back: "far back",
  };
  const NUMBERS = {
    dragonHealthPerFighter: 150,
    bite: 35,
    tail: 20,
    fire: 50,
    rocks: 25,
    scratch: 8,
    impHealth: 30,
    debuffTurns: 2,
    maxBlock: 0.9,
    maxWeakening: 0.8,
    reviveFraction: 0.4,
    failBelow: 0.15,
  };
  const FIRE_TURNS = { first: 2, every: 3 };
  const IMP_TURNS = { first: 3, every: 4 };
  const IMP_FAVORITES = ["surgeon", "bard"];

  const CLASSES = {
    troll: { name: "Troll", health: 160, abilities: ["taunt", "guard", "smash"] },
    carnie: { name: "Carnie", health: 140, abilities: ["step-right-up", "bumper-car", "striker"] },
    surgeon: { name: "Surgeon", health: 100, abilities: ["stitch", "transplant", "extract"] },
    gunslinger: {
      name: "Gunslinger",
      health: 100,
      abilities: ["quick-draw", "fan", "called-shot"],
    },
    bard: { name: "Bard", health: 100, abilities: ["anthem", "dirge", "chord"] },
  };

  const ABILITIES = {
    taunt: {
      name: "Taunt",
      target: "none",
      from: "ring",
      text: "Turns the dragon to you now and holds it. It follows if you move.",
    },
    guard: {
      name: "Guard",
      target: "teammate",
      reach: "anywhere",
      text: "A teammate takes 60% less until the dragon's turn ends.",
    },
    smash: {
      name: "Smash",
      target: "enemy",
      reach: "close",
      power: 60,
      text: "60 damage, up close.",
    },
    "step-right-up": {
      name: "Step right up",
      target: "none",
      from: "ring",
      shield: 25,
      text: "Turns the dragon to you now and holds it, behind a 25 shield.",
    },
    "bumper-car": {
      name: "Bumper car",
      target: "none",
      text: "A 50 shield. Each bite or tail that lands on you hits back for 45.",
    },
    striker: {
      name: "High striker",
      target: "enemy",
      reach: "close",
      power: 60,
      text: "60 damage, up close.",
    },
    stitch: {
      name: "Stitch",
      target: "ally",
      reach: "anywhere",
      text: "Heals 15 at the start of the next 3 turns. Works from anywhere.",
    },
    transplant: {
      name: "Transplant",
      target: "ally",
      reach: "near",
      text: "Heals 65 on your spot or the next one over. Extra becomes a shield.",
    },
    extract: {
      name: "Extract",
      target: "ally",
      reach: "near",
      text: "Cures Blind and Confused on your spot or the next one over.",
    },
    "quick-draw": {
      name: "Quick draw",
      target: "enemy",
      reach: "anywhere",
      power: 45,
      text: "45 damage from anywhere.",
    },
    fan: {
      name: "Fan the hammer",
      target: "enemy",
      reach: "close",
      power: 65,
      text: "65 damage, up close.",
    },
    "called-shot": {
      name: "Called shot",
      target: "none",
      text: "Staggers the dragon from anywhere, so its next fire fizzles.",
    },
    anthem: {
      name: "Anthem",
      target: "none",
      text: "Makes the next skill check easier for allies on your spot or the next one over.",
    },
    dirge: {
      name: "Dirge",
      target: "none",
      text: "The dragon hits 40% softer on its next turn. Works from anywhere.",
    },
    chord: {
      name: "Cleansing chord",
      target: "none",
      text: "Cures Blind and Confused on your spot and the next one over.",
    },
    revive: {
      name: "Revive",
      target: "downed",
      text: "Brings back a teammate on your spot. Once each.",
    },
  };

  function createFight(classIds, spots = {}) {
    const health = NUMBERS.dragonHealthPerFighter * classIds.length;
    const state = {
      round: 1,
      outcome: undefined,
      activeId: undefined,
      fighters: classIds.map((classId) => newFighter(classId, spots[classId] ?? "south")),
      dragon: {
        health,
        maxHealth: health,
        facing: "south",
        turnsTaken: 0,
        enraged: false,
        fire: false,
        staggered: false,
        weakening: 0,
        tauntedBy: undefined,
        tauntRounds: 0,
      },
      falling: [],
      rubble: [],
      imps: [],
      nextImp: 1,
    };
    startTurn(state, state.fighters[0], () => undefined);
    return state;
  }

  function newFighter(classId, spot) {
    const { name, health } = CLASSES[classId];
    return {
      id: classId,
      classId,
      name,
      spot,
      health,
      maxHealth: health,
      downed: false,
      revived: false,
      shield: 0,
      block: 0,
      hitBack: 0,
      mending: undefined,
      blind: 0,
      confused: 0,
      inspired: false,
      threat: 0,
      steps: 0,
      acted: false,
    };
  }

  function recording(state, change) {
    const draft = structuredClone(state);
    const events = [];
    const tell = (text, details = {}) => {
      events.push({ text, pops: [], ...details, state: structuredClone(draft) });
    };
    change(draft, tell);
    return { state: draft, events };
  }

  function moveOptions(state) {
    const fighter = activeFighter(state);
    if (fighter === undefined || state.outcome !== undefined || fighter.steps === 0) {
      return [];
    }
    return NEIGHBORS[fighter.spot];
  }

  function move(state, spot) {
    return recording(state, (draft, tell) => {
      const fighter = activeFighter(draft);
      fighter.spot = spot;
      fighter.steps -= 1;
      tell(`${fighter.name} moves to ${SPOT_NAMES[spot]}.`, { fx: "step" });
      followTaunter(draft, tell);
      endTurnIfSpent(draft, tell);
    });
  }

  function followTaunter(draft, tell) {
    const dragon = draft.dragon;
    const taunter = draft.fighters.find((fighter) => fighter.id === dragon.tauntedBy);
    if (taunter === undefined) {
      return;
    }
    if (taunter.downed || taunter.spot === FAR_BACK) {
      releaseTaunt(dragon);
      tell(`The dragon loses interest in ${taunter.name}.`);
      return;
    }
    if (dragon.facing !== taunter.spot) {
      dragon.facing = taunter.spot;
      tell(`The dragon follows ${taunter.name}.`, { fx: "turn" });
    }
  }

  function releaseTaunt(dragon) {
    dragon.tauntedBy = undefined;
    dragon.tauntRounds = 0;
  }

  function abilityChoices(state) {
    const fighter = activeFighter(state);
    if (fighter === undefined) {
      return [];
    }
    const ids = [...CLASSES[fighter.classId].abilities];
    if (targetsFor(state, fighter, "revive").length > 0) {
      ids.push("revive");
    }
    return ids.map((id) => ({
      id,
      ...ABILITIES[id],
      targets: targetsFor(state, fighter, id),
      problem: problemWith(state, fighter, id),
    }));
  }

  function problemWith(state, fighter, abilityId) {
    const ability = ABILITIES[abilityId];
    if (fighter.acted) {
      return "Already used an ability this turn.";
    }
    if (ability.from === "ring" && fighter.spot === FAR_BACK) {
      return "Step up to the dragon first.";
    }
    if (ability.target !== "none" && targetsFor(state, fighter, abilityId).length === 0) {
      return ability.reach === "close" ? "Step up to the dragon first." : "Nobody in reach.";
    }
    return undefined;
  }

  function targetsFor(state, fighter, abilityId) {
    const ability = ABILITIES[abilityId];
    const living = livingFighters(state);
    switch (ability.target) {
      case "enemy":
        return enemiesInReach(state, fighter, ability.reach);
      case "ally":
        return living.filter((ally) => isInReach(fighter, ally.spot, ability.reach)).map(idOf);
      case "teammate":
        return living.filter((ally) => ally !== fighter).map(idOf);
      case "downed":
        return state.fighters
          .filter((ally) => ally.downed && !ally.revived && ally.spot === fighter.spot)
          .map(idOf);
      default:
        return [];
    }
  }

  function enemiesInReach(state, fighter, reach) {
    const imps = state.imps
      .filter((imp) => reach === "anywhere" || imp.spot === fighter.spot)
      .map(idOf);
    const reachesDragon = reach === "anywhere" || fighter.spot !== FAR_BACK;
    return reachesDragon ? ["dragon", ...imps] : imps;
  }

  function isInReach(fighter, spot, reach) {
    return reach === "anywhere" || isNear(fighter.spot, spot);
  }

  function isNear(spot, other) {
    return spot === other || NEIGHBORS[spot].includes(other);
  }

  function useAbility(state, abilityId, targetId, check) {
    return recording(state, (draft, tell) => {
      const user = activeFighter(draft);
      user.acted = true;
      user.inspired = false;
      if (check.score < NUMBERS.failBelow) {
        tell(`${user.name}'s ${ABILITIES[abilityId].name} fails.`, {
          pops: [pop(user.id, "Failed", "bad")],
        });
      } else {
        const power = (0.5 + 0.5 * check.score) * (check.crit ? 1.5 : 1);
        applyAbility({ draft, tell, user, abilityId, targetId, power, crit: check.crit });
        if (check.crit && draft.outcome === undefined) {
          user.steps += 1;
          tell(`A crit! ${user.name} gets an extra move.`, {
            pops: [pop(user.id, "+1 move", "good")],
          });
        }
      }
      endTurnIfSpent(draft, tell);
    });
  }

  function applyAbility(context) {
    const { draft, tell, user, abilityId, targetId, power, crit } = context;
    const ability = ABILITIES[abilityId];
    const target = draft.fighters.find((fighter) => fighter.id === targetId);
    switch (abilityId) {
      case "taunt":
      case "step-right-up":
        tauntDragon(context, Math.round((ability.shield ?? 0) * power));
        return;
      case "guard":
        target.block = Math.min(NUMBERS.maxBlock, 0.6 * power);
        tell(`${user.name} guards ${target.name}.`, { pops: [pop(target.id, "Guarded", "good")] });
        return;
      case "smash":
      case "striker":
      case "quick-draw":
      case "fan":
        strike(context, Math.round(ability.power * power));
        return;
      case "bumper-car":
        user.shield = Math.max(user.shield, Math.round(50 * power));
        user.hitBack = Math.round(45 * power);
        tell(`${user.name} climbs into a bumper car.`, {
          pops: [pop(user.id, `Shield ${user.shield}`, "good")],
        });
        return;
      case "stitch":
        target.mending = { amount: Math.round(15 * power), turns: 3 };
        tell(`${user.name} stitches up ${target.name}.`, {
          pops: [pop(target.id, "Stitched", "good")],
        });
        return;
      case "transplant":
        transplant(context, target, Math.round(65 * power));
        return;
      case "extract":
        cure(tell, [target]);
        return;
      case "called-shot":
        draft.dragon.staggered = true;
        tell("The dragon staggers. Its next fire will fizzle.", {
          pops: [pop("dragon", "Staggered", "good")],
        });
        return;
      case "anthem":
        inspire(context);
        return;
      case "dirge":
        draft.dragon.weakening = Math.min(NUMBERS.maxWeakening, 0.4 * power);
        tell("The dirge saps the dragon's strength.", {
          pops: [pop("dragon", "Weakened", "good")],
        });
        return;
      case "chord":
        cure(
          tell,
          livingFighters(draft).filter((ally) => isNear(user.spot, ally.spot)),
        );
        return;
      case "revive":
        revive(tell, target, power, crit);
        return;
    }
  }

  function tauntDragon({ draft, tell, user, crit }, shield) {
    const dragon = draft.dragon;
    dragon.tauntedBy = user.id;
    dragon.tauntRounds = crit ? 2 : 1;
    dragon.facing = user.spot;
    user.shield = Math.max(user.shield, shield);
    const duration = crit ? " for two rounds" : "";
    tell(`${user.name} taunts the dragon. It turns to face them${duration}.`, {
      fx: "turn",
      pops: [pop("dragon", "Taunted!", "good")],
    });
  }

  function strike({ draft, tell, user, abilityId, targetId }, amount) {
    const label = `${user.name}'s ${ABILITIES[abilityId].name}`;
    const imp = draft.imps.find((candidate) => candidate.id === targetId);
    if (imp === undefined) {
      user.threat += amount;
      hurtDragon(draft, tell, amount, `${label} hits the dragon for ${amount}.`, user.id);
      return;
    }
    imp.health -= amount;
    const pops = [pop(imp.id, `-${amount}`, "good")];
    if (imp.health <= 0) {
      tell(`${label} pops an imp.`, { pops, fx: "hit", from: user.id });
      draft.imps = draft.imps.filter((other) => other !== imp);
      tell("");
    } else {
      tell(`${label} hits an imp for ${amount}.`, { pops, fx: "hit", from: user.id });
    }
  }

  function hurtDragon(draft, tell, amount, text, from) {
    const dragon = draft.dragon;
    dragon.health = Math.max(0, dragon.health - amount);
    tell(text, { fx: "hit", from, pops: [pop("dragon", `-${amount}`, "good")] });
    if (dragon.health === 0) {
      draft.outcome = "won";
      tell("The dragon falls. Victory!", { fx: "won" });
      return;
    }
    if (!dragon.enraged && dragon.health <= dragon.maxHealth / 2) {
      dragon.enraged = true;
      tell("The dragon roars! From now on it brings rocks down from the ceiling.", {
        fx: "roar",
        pops: [pop("dragon", "ENRAGED", "bad")],
      });
    }
  }

  function transplant({ tell, user }, target, amount) {
    const healed = Math.min(amount, target.maxHealth - target.health);
    target.health += healed;
    const extra = amount - healed;
    target.shield = Math.max(target.shield, extra);
    const shielded = extra > 0 ? `, with a ${extra} shield on top` : "";
    tell(`${user.name} heals ${target.name} for ${healed}${shielded}.`, {
      pops: [pop(target.id, `+${healed}`, "good")],
    });
  }

  function cure(tell, targets) {
    const cured = targets.filter((fighter) => fighter.blind > 0 || fighter.confused > 0);
    for (const fighter of cured) {
      fighter.blind = 0;
      fighter.confused = 0;
    }
    const names = cured.map((fighter) => fighter.name).join(", ");
    tell(cured.length === 0 ? "Nobody in reach had anything to cure." : `Cured: ${names}.`, {
      pops: cured.map((fighter) => pop(fighter.id, "Cured", "good")),
    });
  }

  function inspire({ draft, tell, user }) {
    const listeners = livingFighters(draft).filter(
      (ally) => ally !== user && isNear(user.spot, ally.spot),
    );
    for (const listener of listeners) {
      listener.inspired = true;
    }
    tell(listeners.length === 0 ? "Nobody is close enough to hear it." : "The anthem rings out.", {
      pops: listeners.map((listener) => pop(listener.id, "Inspired", "good")),
    });
  }

  function revive(tell, target, power) {
    target.downed = false;
    target.revived = true;
    target.health = Math.round(target.maxHealth * Math.min(1, NUMBERS.reviveFraction * power));
    tell(`${target.name} is back on their feet.`, { pops: [pop(target.id, "Revived", "good")] });
  }

  function endTurn(state) {
    return recording(state, passTurn);
  }

  function endTurnIfSpent(draft, tell) {
    const fighter = activeFighter(draft);
    if (draft.outcome === undefined && fighter.steps === 0 && fighter.acted) {
      passTurn(draft, tell);
    }
  }

  function passTurn(draft, tell) {
    const index = draft.fighters.findIndex((fighter) => fighter.id === draft.activeId);
    const next = draft.fighters.slice(index + 1).find((fighter) => !fighter.downed);
    if (next !== undefined) {
      startTurn(draft, next, tell);
      return;
    }
    dragonTurn(draft, tell);
    if (draft.outcome === undefined) {
      draft.round += 1;
      startTurn(draft, livingFighters(draft)[0], tell);
    }
  }

  function startTurn(draft, fighter, tell) {
    draft.activeId = fighter.id;
    fighter.steps = 1;
    fighter.acted = false;
    if (fighter.mending === undefined) {
      return;
    }
    const healed = Math.min(fighter.mending.amount, fighter.maxHealth - fighter.health);
    fighter.health += healed;
    fighter.mending.turns -= 1;
    if (fighter.mending.turns === 0) {
      fighter.mending = undefined;
    }
    if (healed > 0) {
      tell(`The stitches heal ${fighter.name} for ${healed}.`, {
        pops: [pop(fighter.id, `+${healed}`, "good")],
      });
    }
  }

  function dragonTurn(draft, tell) {
    draft.activeId = undefined;
    draft.dragon.turnsTaken += 1;
    for (const fighter of draft.fighters) {
      fighter.blind = Math.max(0, fighter.blind - 1);
      fighter.confused = Math.max(0, fighter.confused - 1);
    }
    for (const act of [dropRocks, attackFront, sweepTail, moveImps, prepareNextRound]) {
      if (draft.outcome !== undefined) {
        return;
      }
      act(draft, tell);
    }
  }

  function dropRocks(draft, tell) {
    const spots = draft.falling;
    if (spots.length === 0) {
      return;
    }
    draft.falling = [];
    draft.rubble = [...new Set([...draft.rubble, ...spots])];
    const struck = livingFighters(draft).filter((fighter) => spots.includes(fighter.spot));
    hurtGroup(draft, tell, struck, NUMBERS.rocks, {
      text: "Rocks crash down, and the rubble stays as cover.",
      fx: "rocks",
      spots,
    });
  }

  function plannedAttack(state) {
    const living = livingFighters(state);
    const facing = state.dragon.facing;
    const headcount = (spot) => living.filter((fighter) => fighter.spot === spot).length;
    if (headcount(facing) > 0) {
      return { facing, spots: attackedSpots(state, facing) };
    }
    const fullest = RING.reduce((best, spot) => (headcount(spot) > headcount(best) ? spot : best));
    if (headcount(fullest) > 0) {
      return { facing: fullest, spots: attackedSpots(state, fullest) };
    }
    return { facing: "south", spots: [FAR_BACK], leap: true };
  }

  function attackedSpots(state, facing) {
    const burnsThrough = state.dragon.fire && facing === "south";
    return burnsThrough ? ["south", FAR_BACK] : [facing];
  }

  function attackFront(draft, tell) {
    const plan = plannedAttack(draft);
    const dragon = draft.dragon;
    if (plan.leap) {
      dragon.facing = "south";
      tell("Nobody is near the dragon, so it goes for the far back.", { fx: "turn" });
    } else if (plan.facing !== dragon.facing) {
      dragon.facing = plan.facing;
      tell(`Nobody is in front of it, so the dragon spins to ${SPOT_NAMES[plan.facing]}.`, {
        fx: "turn",
      });
    }
    if (dragon.fire) {
      breatheFire(draft, tell, plan);
    } else {
      bite(draft, tell, plan);
    }
  }

  function breatheFire(draft, tell, plan) {
    const dragon = draft.dragon;
    dragon.fire = false;
    if (dragon.staggered) {
      dragon.staggered = false;
      tell("Still staggered, the dragon chokes on its fire.", {
        pops: [pop("dragon", "Choked!", "good")],
      });
      return;
    }
    if (draft.rubble.includes(plan.facing)) {
      draft.rubble = draft.rubble.filter((spot) => spot !== plan.facing);
      tell("The rubble takes the whole blast and crumbles.", {
        fx: "fire",
        spots: [plan.facing],
        pops: livingFighters(draft)
          .filter((fighter) => plan.spots.includes(fighter.spot))
          .map((fighter) => pop(fighter.id, "Safe", "good")),
      });
      return;
    }
    const burned = livingFighters(draft).filter((fighter) => plan.spots.includes(fighter.spot));
    for (const fighter of burned) {
      fighter.blind = NUMBERS.debuffTurns;
    }
    hurtGroup(draft, tell, burned, softened(draft, NUMBERS.fire), {
      text: "The dragon breathes fire, and the smoke blinds whoever it catches.",
      fx: "fire",
      spots: plan.spots,
    });
  }

  function bite(draft, tell, plan) {
    const bitten = livingFighters(draft).filter((fighter) => plan.spots.includes(fighter.spot));
    hurtGroup(draft, tell, bitten, softened(draft, NUMBERS.bite), {
      text: `The dragon bites at ${SPOT_NAMES[plan.spots[0]]}.`,
      fx: "bite",
      spots: plan.spots,
    });
    hitBack(draft, tell, bitten);
  }

  function sweepTail(draft, tell) {
    const spot = opposite(draft.dragon.facing);
    const struck = livingFighters(draft).filter((fighter) => fighter.spot === spot);
    if (struck.length === 0) {
      return;
    }
    hurtGroup(draft, tell, struck, softened(draft, NUMBERS.tail), {
      text: `Its tail sweeps ${SPOT_NAMES[spot]}.`,
      fx: "tail",
      spots: [spot],
    });
    hitBack(draft, tell, struck);
  }

  function hitBack(draft, tell, struck) {
    for (const fighter of struck) {
      if (fighter.hitBack > 0 && !fighter.downed && draft.outcome === undefined) {
        const text = `${fighter.name} bumps the dragon back for ${fighter.hitBack}.`;
        hurtDragon(draft, tell, fighter.hitBack, text, fighter.id);
      }
    }
  }

  function moveImps(draft, tell) {
    for (const imp of draft.imps) {
      const prey = preyOf(draft);
      if (prey === undefined || draft.outcome !== undefined) {
        return;
      }
      imp.spot = stepToward(imp.spot, prey.spot);
      if (imp.spot !== prey.spot) {
        tell(`An imp scurries toward ${prey.name}.`);
        continue;
      }
      prey.confused = NUMBERS.debuffTurns;
      hurtGroup(draft, tell, [prey], NUMBERS.scratch, {
        text: `An imp scratches ${prey.name} and confuses them.`,
      });
    }
  }

  function preyOf(state) {
    const living = livingFighters(state);
    const favorite = IMP_FAVORITES.map((classId) =>
      living.find((fighter) => fighter.classId === classId),
    ).find((fighter) => fighter !== undefined);
    return favorite ?? living.find((fighter) => fighter.spot === FAR_BACK) ?? living.at(-1);
  }

  function stepToward(from, to) {
    if (from === to || NEIGHBORS[from].includes(to)) {
      return to;
    }
    return NEIGHBORS[from].find((spot) => NEIGHBORS[spot].includes(to));
  }

  function prepareNextRound(draft, tell) {
    const dragon = draft.dragon;
    for (const fighter of draft.fighters) {
      fighter.shield = 0;
      fighter.block = 0;
      fighter.hitBack = 0;
    }
    dragon.weakening = 0;
    if (isScheduled(dragon.turnsTaken, IMP_TURNS)) {
      summonImps(draft, tell);
    }
    if (dragon.enraged) {
      markRocks(draft, tell);
    }
    chooseNextFacing(draft, tell);
    if (isScheduled(dragon.turnsTaken, FIRE_TURNS)) {
      dragon.fire = true;
      tell("The dragon draws a deep breath. Fire next turn, wherever it's facing!", {
        fx: "breath",
        pops: [pop("dragon", "Breath!", "bad")],
      });
    }
  }

  function chooseNextFacing(draft, tell) {
    const dragon = draft.dragon;
    dragon.tauntRounds = Math.max(0, dragon.tauntRounds - 1);
    if (dragon.tauntRounds === 0) {
      releaseTaunt(dragon);
      const angriest = livingFighters(draft)
        .filter((fighter) => fighter.threat > 0 && fighter.spot !== FAR_BACK)
        .sort((one, other) => other.threat - one.threat)[0];
      if (angriest !== undefined && angriest.spot !== dragon.facing) {
        dragon.facing = angriest.spot;
        tell(`The dragon turns to ${angriest.name}, who hit it hardest this round.`, {
          fx: "turn",
        });
      }
    }
    for (const fighter of draft.fighters) {
      fighter.threat = 0;
    }
  }

  function summonImps(draft, tell) {
    const count = Math.ceil(draft.fighters.length / 2);
    for (let made = 0; made < count; made++) {
      draft.imps.push({
        id: `imp-${draft.nextImp}`,
        spot: FAR_BACK,
        health: NUMBERS.impHealth,
        maxHealth: NUMBERS.impHealth,
      });
      draft.nextImp += 1;
    }
    tell(count === 1 ? "An imp appears far back." : `${count} imps appear far back.`);
  }

  function markRocks(draft, tell) {
    const occupied = [...new Set(livingFighters(draft).map((fighter) => fighter.spot))];
    const count = draft.fighters.length > 2 ? 2 : 1;
    const offset = draft.dragon.turnsTaken % occupied.length;
    const rotated = [...occupied.slice(offset), ...occupied.slice(0, offset)];
    draft.falling = rotated.slice(0, count);
    const names = draft.falling.map((spot) => SPOT_NAMES[spot]).join(" and ");
    tell(`The ceiling cracks above ${names}.`, { fx: "crack" });
  }

  function hurtGroup(draft, tell, struck, base, details) {
    const pops = struck.map((fighter) => {
      const amount = Math.round(base * (1 - fighter.block));
      const absorbed = Math.min(fighter.shield, amount);
      fighter.shield -= absorbed;
      fighter.health = Math.max(0, fighter.health - (amount - absorbed));
      return pop(fighter.id, absorbed === amount ? "Blocked" : `-${amount - absorbed}`, "bad");
    });
    tell(details.text, { ...details, pops });
    for (const fighter of struck) {
      if (fighter.health === 0 && !fighter.downed) {
        fighter.downed = true;
        fighter.mending = undefined;
        tell(`${fighter.name} is down!`, { pops: [pop(fighter.id, "DOWN", "bad")] });
      }
    }
    if (livingFighters(draft).length === 0) {
      draft.outcome = "lost";
      tell("Everyone is down. The dragon wins.");
    }
  }

  function forecast(state) {
    const dragon = state.dragon;
    const plan = plannedAttack(state);
    const tail = opposite(plan.facing);
    const covered = state.rubble.includes(plan.facing) || state.falling.includes(plan.facing);
    const hits = {};
    for (const fighter of livingFighters(state)) {
      const list = [];
      if (state.falling.includes(fighter.spot)) {
        list.push(expected(fighter, NUMBERS.rocks, "rocks"));
      }
      if (plan.spots.includes(fighter.spot)) {
        if (!dragon.fire) {
          list.push(expected(fighter, softened(state, NUMBERS.bite), "bite"));
        } else if (dragon.staggered || covered) {
          list.push({ kind: "safe", amount: 0 });
        } else {
          list.push(expected(fighter, softened(state, NUMBERS.fire), "fire"));
        }
      }
      if (fighter.spot === tail) {
        list.push(expected(fighter, softened(state, NUMBERS.tail), "tail"));
      }
      hits[fighter.id] = list;
    }
    return { ...plan, tail, hits, spins: plan.facing !== dragon.facing, covered };
  }

  function expected(fighter, base, kind) {
    return { kind, amount: Math.round(base * (1 - fighter.block)) };
  }

  function softened(state, amount) {
    return Math.round(amount * (1 - state.dragon.weakening));
  }

  function isScheduled(turn, { first, every }) {
    return turn >= first && (turn - first) % every === 0;
  }

  function opposite(spot) {
    return RING[(RING.indexOf(spot) + 2) % RING.length];
  }

  function livingFighters(state) {
    return state.fighters.filter((fighter) => !fighter.downed);
  }

  function activeFighter(state) {
    return state.fighters.find((fighter) => fighter.id === state.activeId);
  }

  function idOf(thing) {
    return thing.id;
  }

  function pop(id, text, tone) {
    return { id, text, tone };
  }

  return {
    CLASSES,
    RING,
    SPOT_NAMES,
    createFight,
    activeFighter,
    moveOptions,
    move,
    abilityChoices,
    useAbility,
    endTurn,
    forecast,
    opposite,
  };
})();

if (typeof module !== "undefined") {
  module.exports = Rules;
}
