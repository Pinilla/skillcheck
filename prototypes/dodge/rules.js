export const HALL = { width: 1000, height: 620, margin: 30 };
export const DRAGON_BODY = 62;
export const BITE = { reach: 200, half: 0.6, windup: 0.75, lock: 0.45, active: 0.14, damage: 42 };
export const FIRE = { reach: 460, half: 0.34, windup: 1, active: 2.4, turn: 1.15, damage: 28 };
export const TAIL = { reach: 205, windup: 0.85, active: 0.5, damage: 32, push: 420 };
export const ROCK = { radius: 48, fall: 1.15, damage: 30 };
export const RUBBLE_RADIUS = 30;
export const REVIVE = { reach: 70, seconds: 2.2, fraction: 0.4 };

const RECOVER = 0.4;
const APPROACH = { speed: 170, seconds: 0.9, near: 150 };
const WALK_SPEED = 230;
const UNTOUCHABLE_SECONDS = 0.8;
const MAX_RUBBLE = 5;
const ROCK_EVERY = 1.9;
const DIRGE_PACE = 0.7;
const ANTHEM_SPEED = 1.25;
const UNTOUCHED_BONUS = 1.5;
const HEALTH_PER_FIGHTER = 150;
const PATTERNS = [
  ["bite", "fire", "bite"],
  ["tail", "bite", "fire"],
  ["fire", "tail", "bite", "bite"],
  ["bite", "tail", "fire", "bite"],
];

export const CLASSES = {
  troll: { name: "Troll", health: 160, abilities: ["taunt", "guard", "smash"] },
  carnie: { name: "Carnie", health: 140, abilities: ["step-right-up", "bumper-car", "striker"] },
  surgeon: { name: "Surgeon", health: 100, abilities: ["stitch", "transplant", "extract"] },
  gunslinger: { name: "Gunslinger", health: 100, abilities: ["quick-draw", "fan", "called-shot"] },
  bard: { name: "Bard", health: 100, abilities: ["anthem", "dirge", "chord"] },
};

export const ABILITIES = {
  taunt: {
    name: "Taunt",
    text: "The dragon chases you this turn. Run its fire away from the others.",
  },
  guard: { name: "Guard", text: "The most hurt teammate takes 60% less." },
  smash: { name: "Smash", text: "60 damage.", damage: 60 },
  "step-right-up": {
    name: "Step right up",
    text: "The dragon chases you, and you get a 25 shield.",
  },
  "bumper-car": { name: "Bumper car", text: "A 50 shield. Each hit you take hits back for 45." },
  striker: { name: "High striker", text: "60 damage.", damage: 60 },
  stitch: { name: "Stitch", text: "Heals everyone for 12." },
  transplant: { name: "Transplant", text: "Heals the most hurt for 65. Extra becomes a shield." },
  extract: { name: "Extract", text: "Cures Blind for everyone and heals them for 8." },
  "quick-draw": {
    name: "Quick draw",
    text: "45 damage, and you walk faster this turn.",
    damage: 45,
  },
  fan: { name: "Fan the hammer", text: "65 damage.", damage: 65 },
  "called-shot": {
    name: "Called shot",
    text: "20 damage, and its fire fizzles this turn.",
    damage: 20,
  },
  anthem: { name: "Anthem", text: "Everyone walks faster this turn." },
  dirge: { name: "Dirge", text: "Every attack is slower this turn." },
  chord: { name: "Cleansing chord", text: "Cures Blind for everyone, and a small shield for all." },
};

export function createFight(classIds) {
  const health = HEALTH_PER_FIGHTER * classIds.length;
  return {
    round: 1,
    outcome: undefined,
    fighters: classIds.map(newFighter),
    dragon: {
      x: HALL.width / 2,
      y: 210,
      aim: Math.PI / 2,
      health,
      maxHealth: health,
      enraged: false,
      attack: undefined,
      queue: [],
      targetId: undefined,
      pace: 1,
      fizzles: false,
    },
    rocks: [],
    rubble: [],
    nextRock: 0,
    clock: 0,
  };
}

function newFighter(classId, index, all) {
  const { name, health } = CLASSES[classId];
  return {
    id: classId,
    classId,
    name,
    x: HALL.width / 2 + (index - (all.length - 1) / 2) * 110,
    y: 400,
    health,
    maxHealth: health,
    downed: false,
    shield: 0,
    block: 0,
    hitBack: 0,
    quick: false,
    blind: false,
    burned: false,
    taunting: false,
    threat: 0,
    safeUntil: 0,
    push: { x: 0, y: 0 },
    hitsTaken: 0,
    untouched: false,
    revival: 0,
  };
}

export function useAbility(fight, fighterId, abilityId) {
  const user = fight.fighters.find((fighter) => fighter.id === fighterId);
  const power = user.untouched ? UNTOUCHED_BONUS : 1;
  user.untouched = false;
  const pops = applyAbility(fight, user, abilityId, power);
  return { text: `${user.name}: ${ABILITIES[abilityId].name}`, pops, crit: power > 1 };
}

function applyAbility(fight, user, abilityId, power) {
  const damage = Math.round((ABILITIES[abilityId].damage ?? 0) * power);
  const living = livingFighters(fight);
  const pops = damage > 0 ? [strikeDragon(fight, user, damage)] : [];
  switch (abilityId) {
    case "taunt":
    case "step-right-up":
      for (const fighter of fight.fighters) {
        fighter.taunting = fighter === user;
      }
      if (abilityId === "step-right-up") {
        raiseShield(user, 25 * power);
      }
      return [pop("dragon", "Taunted!", "good")];
    case "guard": {
      const friend = mostHurt(living.filter((fighter) => fighter !== user)) ?? user;
      friend.block = Math.min(0.9, 0.6 * power);
      return [pop(friend.id, "Guarded", "good")];
    }
    case "bumper-car":
      raiseShield(user, 50 * power);
      user.hitBack = Math.round(45 * power);
      return [pop(user.id, `Shield ${user.shield}`, "good")];
    case "stitch":
      return living.map((fighter) => heal(fighter, 12 * power));
    case "transplant": {
      const patient = mostHurt(living);
      const missing = patient.maxHealth - patient.health;
      raiseShield(patient, Math.max(0, 65 * power - missing));
      return [heal(patient, 65 * power)];
    }
    case "extract":
      return living.map((fighter) => {
        fighter.blind = false;
        return heal(fighter, 8 * power);
      });
    case "quick-draw":
      user.quick = true;
      return pops;
    case "called-shot":
      fight.dragon.fizzles = true;
      return [...pops, pop("dragon", "Staggered", "good")];
    case "anthem":
      for (const fighter of living) {
        fighter.quick = true;
      }
      return living.map((fighter) => pop(fighter.id, "Faster", "good"));
    case "dirge":
      fight.dragon.pace = DIRGE_PACE;
      return [pop("dragon", "Slowed", "good")];
    case "chord":
      return living.map((fighter) => {
        fighter.blind = false;
        raiseShield(fighter, 12 * power);
        return pop(fighter.id, `Shield ${fighter.shield}`, "good");
      });
    default:
      return pops;
  }
}

function raiseShield(fighter, amount) {
  fighter.shield = Math.max(fighter.shield, Math.round(amount));
}

function heal(fighter, amount) {
  const healed = Math.min(Math.round(amount), fighter.maxHealth - fighter.health);
  fighter.health += healed;
  return pop(fighter.id, `+${healed}`, "good");
}

function strikeDragon(fight, user, amount) {
  const dragon = fight.dragon;
  dragon.health = Math.max(0, dragon.health - amount);
  user.threat += amount;
  if (dragon.health === 0) {
    fight.outcome = "won";
  } else if (dragon.health <= dragon.maxHealth / 2) {
    dragon.enraged = true;
  }
  return pop("dragon", `-${amount}`, "good");
}

export function chooseForBot(fight, fighter) {
  const hurt = livingFighters(fight).filter((ally) => ally.health < ally.maxHealth * 0.55);
  const taunted = fight.fighters.some((ally) => ally.taunting);
  switch (fighter.classId) {
    case "troll":
      return taunted ? "smash" : "taunt";
    case "carnie":
      return taunted ? "striker" : "step-right-up";
    case "surgeon":
      return hurt.length === 1 || hurt.some((ally) => ally.health < 35) ? "transplant" : "stitch";
    case "gunslinger":
      return fight.round % 4 === 3 ? "called-shot" : "fan";
    default:
      return fight.fighters.some((ally) => ally.blind) ? "chord" : pickSong(fight.round);
  }
}

function pickSong(round) {
  return round % 2 === 0 ? "anthem" : "dirge";
}

export function beginWave(fight) {
  const dragon = fight.dragon;
  const pattern = PATTERNS[(fight.round - 1) % PATTERNS.length];
  dragon.queue = dragon.enraged ? [...pattern, "tail"] : [...pattern];
  dragon.attack = undefined;
  dragon.targetId = chooseTarget(fight)?.id;
  fight.clock = 0;
  fight.nextRock = 0.4;
  for (const fighter of fight.fighters) {
    fighter.hitsTaken = 0;
    fighter.burned = false;
    fighter.safeUntil = 0;
  }
}

function chooseTarget(fight) {
  const living = livingFighters(fight);
  const taunter = living.find((fighter) => fighter.taunting);
  return taunter ?? living.toSorted((one, other) => other.threat - one.threat)[0];
}

export function endWave(fight) {
  for (const fighter of fight.fighters) {
    fighter.untouched = !fighter.downed && fighter.hitsTaken === 0;
    fighter.blind = fighter.burned;
    Object.assign(fighter, { shield: 0, block: 0, hitBack: 0, quick: false, taunting: false });
    fighter.threat = 0;
    fighter.revival = 0;
  }
  Object.assign(fight.dragon, { pace: 1, fizzles: false, attack: undefined, targetId: undefined });
  fight.rocks = [];
  fight.round += 1;
}

export function isWaveOver(fight) {
  const dragon = fight.dragon;
  return fight.outcome !== undefined || (dragon.attack === undefined && dragon.queue.length === 0);
}

export function stepWave(fight, directions, seconds) {
  const events = [];
  fight.clock += seconds;
  for (const fighter of fight.fighters) {
    walk(fight, fighter, directions[fighter.id] ?? { x: 0, y: 0 }, seconds);
  }
  helpDowned(fight, seconds, events);
  const slowed = seconds * fight.dragon.pace;
  runDragon(fight, slowed, events);
  runRocks(fight, slowed, events);
  if (livingFighters(fight).length === 0) {
    fight.outcome = "lost";
  }
  return events;
}

function walk(fight, fighter, direction, seconds) {
  if (!fighter.downed) {
    const length = Math.max(1, Math.hypot(direction.x, direction.y));
    const speed = WALK_SPEED * (fighter.quick ? ANTHEM_SPEED : 1);
    fighter.x += ((direction.x / length) * speed + fighter.push.x) * seconds;
    fighter.y += ((direction.y / length) * speed + fighter.push.y) * seconds;
  }
  const fade = Math.max(0, 1 - seconds * 5);
  fighter.push.x *= fade;
  fighter.push.y *= fade;
  pushOut(fighter, fight.dragon, DRAGON_BODY);
  for (const rubble of fight.rubble) {
    pushOut(fighter, rubble, RUBBLE_RADIUS + 12);
  }
  fighter.x = clamp(fighter.x, HALL.margin, HALL.width - HALL.margin);
  fighter.y = clamp(fighter.y, HALL.margin, HALL.height - HALL.margin);
}

function pushOut(fighter, obstacle, radius) {
  const distance = Math.hypot(fighter.x - obstacle.x, fighter.y - obstacle.y) || 1;
  if (distance < radius) {
    fighter.x = obstacle.x + ((fighter.x - obstacle.x) / distance) * radius;
    fighter.y = obstacle.y + ((fighter.y - obstacle.y) / distance) * radius;
  }
}

function helpDowned(fight, seconds, events) {
  for (const downed of fight.fighters.filter((fighter) => fighter.downed)) {
    const helped = livingFighters(fight).some((ally) => distanceTo(ally, downed) < REVIVE.reach);
    downed.revival = helped ? downed.revival + seconds : 0;
    if (downed.revival >= REVIVE.seconds) {
      downed.downed = false;
      downed.revival = 0;
      downed.health = Math.round(downed.maxHealth * REVIVE.fraction);
      downed.safeUntil = fight.clock + 1.5;
      events.push({ kind: "revive", pops: [pop(downed.id, "Revived!", "good")] });
    }
  }
}

function runDragon(fight, seconds, events) {
  const dragon = fight.dragon;
  const target = currentTarget(fight);
  if (target === undefined) {
    return;
  }
  if (dragon.attack === undefined) {
    const kind = dragon.queue.shift();
    if (kind === undefined) {
      return;
    }
    dragon.attack = { kind, stage: "approach", time: 0 };
  }
  const attack = dragon.attack;
  attack.time += seconds;
  switch (attack.stage) {
    case "approach":
      approach(dragon, target, seconds);
      if (attack.time >= APPROACH.seconds || distanceTo(dragon, target) < APPROACH.near) {
        enterStage(attack, "windup", events);
      }
      return;
    case "windup":
      windUp(fight, attack, target, seconds, events);
      return;
    case "active":
      strike(fight, attack, target, seconds, events);
      return;
    default:
      if (attack.time >= RECOVER) {
        dragon.attack = undefined;
      }
  }
}

function currentTarget(fight) {
  const living = livingFighters(fight);
  const target = living.find((fighter) => fighter.id === fight.dragon.targetId);
  if (target === undefined && living.length > 0) {
    const nearest = living.toSorted(
      (one, other) => distanceTo(one, fight.dragon) - distanceTo(other, fight.dragon),
    )[0];
    fight.dragon.targetId = nearest.id;
    return nearest;
  }
  return target;
}

function approach(dragon, target, seconds) {
  turnToward(dragon, target, 5 * seconds);
  const distance = distanceTo(dragon, target);
  if (distance > APPROACH.near) {
    dragon.x += ((target.x - dragon.x) / distance) * APPROACH.speed * seconds;
    dragon.y += ((target.y - dragon.y) / distance) * APPROACH.speed * seconds;
  }
  dragon.x = clamp(dragon.x, 130, HALL.width - 130);
  dragon.y = clamp(dragon.y, 150, HALL.height - 130);
}

function enterStage(attack, stage, events) {
  attack.stage = stage;
  attack.time = 0;
  events.push({ kind: `${attack.kind}-${stage}`, pops: [] });
}

function windUp(fight, attack, target, seconds, events) {
  const dragon = fight.dragon;
  const { windup, lock = Infinity } = SPECS[attack.kind];
  if (attack.kind !== "tail" && attack.time < lock) {
    turnToward(dragon, target, 6 * seconds);
  }
  if (attack.time < windup) {
    return;
  }
  if (attack.kind === "fire" && dragon.fizzles) {
    enterStage(attack, "recover", events);
    events.push({ kind: "choke", pops: [pop("dragon", "Choked!", "good")] });
    return;
  }
  attack.start = dragon.aim + Math.PI;
  enterStage(attack, "active", events);
}

const SPECS = { bite: BITE, fire: FIRE, tail: TAIL };

function strike(fight, attack, target, seconds, events) {
  const dragon = fight.dragon;
  if (attack.kind === "fire") {
    turnToward(dragon, target, FIRE.turn * seconds);
  }
  for (const fighter of livingFighters(fight)) {
    if (isStruck(fight, attack, fighter)) {
      hurt(fight, fighter, attack.kind, SPECS[attack.kind].damage, events);
    }
  }
  if (attack.time >= SPECS[attack.kind].active) {
    enterStage(attack, "recover", events);
  }
}

function isStruck(fight, attack, fighter) {
  const dragon = fight.dragon;
  switch (attack.kind) {
    case "bite":
      return isInCone(dragon, dragon.aim, BITE, fighter);
    case "fire":
      return isInCone(dragon, dragon.aim, FIRE, fighter) && !isCovered(fight, fighter);
    default:
      return (
        distanceTo(dragon, fighter) < TAIL.reach &&
        Math.abs(angleBetween(tailAngle(attack), angleTo(dragon, fighter))) < 0.45
      );
  }
}

export function tailAngle(attack) {
  return attack.start + (attack.time / TAIL.active) * Math.PI * 2;
}

export function isInCone(origin, aim, { reach, half }, point) {
  return (
    distanceTo(origin, point) < reach && Math.abs(angleBetween(aim, angleTo(origin, point))) < half
  );
}

export function isCovered(fight, point) {
  const dragon = fight.dragon;
  const distance = distanceTo(dragon, point);
  return fight.rubble.some((rubble) => {
    const away = distanceTo(dragon, rubble);
    const spread = Math.atan2(RUBBLE_RADIUS + 8, away);
    const offset = Math.abs(angleBetween(angleTo(dragon, rubble), angleTo(dragon, point)));
    return away < distance && offset < spread;
  });
}

function hurt(fight, fighter, source, base, events) {
  if (fight.clock < fighter.safeUntil || fighter.downed) {
    return;
  }
  const amount = Math.round(base * (1 - fighter.block));
  const absorbed = Math.min(fighter.shield, amount);
  fighter.shield -= absorbed;
  fighter.health = Math.max(0, fighter.health - (amount - absorbed));
  fighter.safeUntil = fight.clock + UNTOUCHABLE_SECONDS;
  fighter.hitsTaken += 1;
  fighter.burned ||= source === "fire";
  if (source === "tail") {
    const angle = angleTo(fight.dragon, fighter);
    fighter.push = { x: Math.cos(angle) * TAIL.push, y: Math.sin(angle) * TAIL.push };
  }
  const text = absorbed === amount ? "Blocked" : `-${amount - absorbed}`;
  const pops = [pop(fighter.id, text, "bad")];
  if (fighter.hitBack > 0) {
    pops.push(strikeDragon(fight, fighter, fighter.hitBack));
  }
  if (fighter.health === 0) {
    fighter.downed = true;
    fighter.revival = 0;
    pops.push(pop(fighter.id, "DOWN", "bad"));
  }
  events.push({ kind: fighter.downed ? "down" : "hurt", source, id: fighter.id, pops });
}

function runRocks(fight, seconds, events) {
  if (fight.dragon.enraged && !isWaveOver(fight)) {
    fight.nextRock -= seconds;
    if (fight.nextRock <= 0) {
      fight.nextRock = ROCK_EVERY;
      const living = livingFighters(fight);
      const marked = living.filter((_, index) => (index + Math.floor(fight.clock)) % 2 === 0);
      for (const { x, y } of marked.length > 0 ? marked : living) {
        fight.rocks.push({ x, y, time: 0 });
      }
      events.push({ kind: "crack", pops: [] });
    }
  }
  for (const rock of fight.rocks) {
    rock.time += seconds;
    if (rock.time >= ROCK.fall) {
      landRock(fight, rock, events);
    }
  }
  fight.rocks = fight.rocks.filter((rock) => rock.time < ROCK.fall);
}

function landRock(fight, rock, events) {
  events.push({ kind: "rock", pops: [] });
  for (const fighter of livingFighters(fight)) {
    if (distanceTo(rock, fighter) < ROCK.radius) {
      hurt(fight, fighter, "rock", ROCK.damage, events);
    }
  }
  if (distanceTo(rock, fight.dragon) > DRAGON_BODY + RUBBLE_RADIUS) {
    fight.rubble.push({ x: rock.x, y: rock.y });
    fight.rubble = fight.rubble.slice(-MAX_RUBBLE);
  }
}

function turnToward(dragon, target, most) {
  const difference = angleBetween(dragon.aim, angleTo(dragon, target));
  dragon.aim += clamp(difference, -most, most);
}

export function livingFighters(fight) {
  return fight.fighters.filter((fighter) => !fighter.downed);
}

function mostHurt(fighters) {
  return fighters.toSorted(
    (one, other) => one.health / one.maxHealth - other.health / other.maxHealth,
  )[0];
}

export function distanceTo(from, to) {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

export function angleTo(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

export function angleBetween(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

function pop(id, text, tone) {
  return { id, text, tone };
}
