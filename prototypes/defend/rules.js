import { ATTACKS } from "./games.js";

const HEALTH_PER_FIGHTER = 150;
const COUNTER_DAMAGE = 30;
const DIRGE_PACE = 0.78;
const REVIVE_FRACTION = 0.45;
const PATTERNS = [
  ["bite", "fire"],
  ["tail", "rocks"],
  ["fire", "bite"],
  ["rocks", "tail"],
];

export const CLASSES = {
  troll: { name: "Troll", health: 160, abilities: ["taunt", "guard", "smash"] },
  carnie: { name: "Carnie", health: 140, abilities: ["step-right-up", "bumper-car", "striker"] },
  surgeon: { name: "Surgeon", health: 100, abilities: ["stitch", "transplant", "extract"] },
  gunslinger: { name: "Gunslinger", health: 100, abilities: ["quick-draw", "fan", "called-shot"] },
  bard: { name: "Bard", health: 100, abilities: ["anthem", "dirge", "chord"] },
};

export const ABILITIES = {
  taunt: { name: "Taunt", text: "The dragon picks you first for both attacks." },
  guard: { name: "Guard", text: "The most hurt teammate takes 60% less." },
  smash: { name: "Smash", text: "60 damage.", damage: 60 },
  "step-right-up": {
    name: "Step right up",
    text: "The dragon picks you first for both attacks. You get a 25 shield.",
  },
  "bumper-car": { name: "Bumper car", text: "A 50 shield. Each hit you take hits back for 20." },
  striker: { name: "High striker", text: "60 damage.", damage: 60 },
  stitch: { name: "Stitch", text: "Heals everyone for 14." },
  transplant: { name: "Transplant", text: "Heals the most hurt for 65. Extra becomes a shield." },
  extract: { name: "Extract", text: "Heals the two most hurt for 30 each." },
  "quick-draw": {
    name: "Quick draw",
    text: "45 damage, and defending is easier for you.",
    damage: 45,
  },
  fan: { name: "Fan the hammer", text: "65 damage.", damage: 65 },
  "called-shot": {
    name: "Called shot",
    text: "20 damage, and the dragon loses its second attack.",
    damage: 20,
  },
  anthem: { name: "Anthem", text: "Defending is easier for everyone." },
  dirge: { name: "Dirge", text: "The dragon's attacks are slower." },
  chord: { name: "Cleansing chord", text: "A 15 shield for everyone." },
  revive: { name: "Revive", text: "Gets a downed teammate back up." },
};

export function createFight(classIds) {
  const health = HEALTH_PER_FIGHTER * classIds.length;
  return {
    round: 1,
    outcome: undefined,
    fighters: classIds.map(newFighter),
    dragon: { health, maxHealth: health, enraged: false, pace: 1, staggered: false },
    playedThisTurn: [],
    satOutLastTurn: [],
  };
}

function newFighter(classId) {
  const { name, health } = CLASSES[classId];
  return {
    id: classId,
    classId,
    name,
    health,
    maxHealth: health,
    downed: false,
    shield: 0,
    block: 0,
    hitBack: 0,
    easier: false,
    taunting: false,
    threat: 0,
  };
}

export function abilitiesOf(fight, fighter) {
  const own = CLASSES[fighter.classId].abilities;
  return fight.fighters.some(({ downed }) => downed) ? [...own, "revive"] : own;
}

export function useAbility(fight, fighterId, abilityId) {
  const user = fight.fighters.find(({ id }) => id === fighterId);
  const damage = ABILITIES[abilityId].damage;
  const pops = damage === undefined ? [] : [strikeDragon(fight, user, damage)];
  pops.push(...applyExtra(fight, user, abilityId));
  return { text: `${user.name}: ${ABILITIES[abilityId].name}`, pops };
}

function applyExtra(fight, user, abilityId) {
  const living = livingFighters(fight);
  switch (abilityId) {
    case "taunt":
    case "step-right-up":
      for (const fighter of fight.fighters) {
        fighter.taunting = fighter === user;
      }
      raiseShield(user, abilityId === "taunt" ? 0 : 25);
      return [pop("dragon", "Taunted!", "good")];
    case "guard": {
      const friend = byHurt(living.filter((fighter) => fighter !== user))[0] ?? user;
      friend.block = 0.6;
      return [pop(friend.id, "Guarded", "good")];
    }
    case "bumper-car":
      raiseShield(user, 50);
      user.hitBack = 20;
      return [pop(user.id, "Shield 50", "good")];
    case "stitch":
      return living.map((fighter) => heal(fighter, 14));
    case "extract":
      return byHurt(living)
        .slice(0, 2)
        .map((fighter) => heal(fighter, 30));
    case "transplant": {
      const patient = byHurt(living)[0];
      raiseShield(patient, 65 - (patient.maxHealth - patient.health));
      return [heal(patient, 65)];
    }
    case "quick-draw":
      user.easier = true;
      return [];
    case "called-shot":
      fight.dragon.staggered = true;
      return [pop("dragon", "Staggered", "good")];
    case "anthem":
      return living.map((fighter) => {
        fighter.easier = true;
        return pop(fighter.id, "Inspired", "good");
      });
    case "dirge":
      fight.dragon.pace = DIRGE_PACE;
      return [pop("dragon", "Slowed", "good")];
    case "chord":
      return living.map((fighter) => {
        raiseShield(fighter, 15);
        return pop(fighter.id, "Shield 15", "good");
      });
    case "revive": {
      const friend = fight.fighters.find(({ downed }) => downed);
      friend.downed = false;
      friend.health = Math.round(friend.maxHealth * REVIVE_FRACTION);
      return [pop(friend.id, "Back up!", "good")];
    }
    default:
      return [];
  }
}

export function chooseForBot(fight, fighter) {
  if (fight.fighters.some(({ downed }) => downed)) {
    return "revive";
  }
  const taunted = fight.fighters.some(({ taunting }) => taunting);
  const badlyHurt = livingFighters(fight).filter(({ health, maxHealth }) => health < maxHealth / 2);
  switch (fighter.classId) {
    case "troll":
      return taunted ? "smash" : "taunt";
    case "carnie":
      return taunted ? "striker" : "step-right-up";
    case "surgeon":
      return ["stitch", "transplant", "extract"][Math.min(2, badlyHurt.length)];
    case "gunslinger":
      return fight.round % 4 === 3 ? "called-shot" : "fan";
    default:
      return ["dirge", "anthem", "chord"][fight.round % 3];
  }
}

export function planTurn(fight) {
  const pattern = PATTERNS[(fight.round - 1) % PATTERNS.length];
  return fight.dragon.staggered ? pattern.slice(0, 1) : pattern;
}

export function pickDefenders(fight, kind) {
  const chosen = livingFighters(fight)
    .map((fighter) => ({ id: fighter.id, order: pickingOrder(fight, fighter) }))
    .toSorted((one, other) => one.order - other.order)
    .slice(0, ATTACKS[kind].people)
    .map(({ id }) => id);
  fight.playedThisTurn.push(...chosen);
  return chosen;
}

function pickingOrder(fight, { id, taunting, threat }) {
  if (taunting) {
    return -Infinity;
  }
  const alreadyPlayed = fight.playedThisTurn.includes(id) ? 1000 : 0;
  const overdue = fight.satOutLastTurn.includes(id) ? 500 : 0;
  return alreadyPlayed - overdue - threat + Math.random();
}

export function canAttack(fight, kind) {
  return livingFighters(fight).length >= Math.min(2, ATTACKS[kind].people);
}

export function attackOptions(fight) {
  return {
    pace: fight.dragon.pace * (fight.dragon.enraged ? 1.12 : 1),
    fierce: fight.dragon.enraged,
    easy: fight.fighters.filter(({ easier }) => easier).map(({ id }) => id),
  };
}

export function hurt(fight, fighterId, base) {
  const fighter = fight.fighters.find(({ id }) => id === fighterId);
  if (fighter.downed) {
    return [];
  }
  const amount = Math.round(base * (1 - fighter.block));
  const absorbed = Math.min(fighter.shield, amount);
  fighter.shield -= absorbed;
  fighter.health = Math.max(0, fighter.health - (amount - absorbed));
  const pops = [pop(fighterId, absorbed === amount ? "Blocked" : `-${amount - absorbed}`, "bad")];
  if (fighter.hitBack > 0) {
    pops.push(strikeDragon(fight, fighter, fighter.hitBack));
  }
  if (fighter.health === 0) {
    fighter.downed = true;
    pops.push(pop(fighterId, "DOWN", "bad"));
  }
  if (livingFighters(fight).length === 0) {
    fight.outcome = "lost";
  }
  return pops;
}

export function counterattack(fight) {
  return strikeDragon(fight, undefined, COUNTER_DAMAGE);
}

export function endDragonTurn(fight) {
  for (const fighter of fight.fighters) {
    Object.assign(fighter, { shield: 0, block: 0, hitBack: 0, easier: false, taunting: false });
    fighter.threat = 0;
  }
  Object.assign(fight.dragon, { pace: 1, staggered: false });
  fight.satOutLastTurn = fight.fighters
    .map(({ id }) => id)
    .filter((id) => !fight.playedThisTurn.includes(id));
  fight.playedThisTurn = [];
  fight.round += 1;
}

function strikeDragon(fight, user, amount) {
  const dragon = fight.dragon;
  dragon.health = Math.max(0, dragon.health - amount);
  if (user !== undefined) {
    user.threat += amount;
  }
  if (dragon.health === 0) {
    fight.outcome ??= "won";
  }
  dragon.enraged = dragon.health <= dragon.maxHealth / 2;
  return pop("dragon", `-${amount}`, "good");
}

function raiseShield(fighter, amount) {
  fighter.shield = Math.max(fighter.shield, Math.round(amount));
}

function heal(fighter, amount) {
  const healed = Math.min(amount, fighter.maxHealth - fighter.health);
  fighter.health += healed;
  return pop(fighter.id, `+${healed}`, "good");
}

function byHurt(fighters) {
  return fighters.toSorted(
    (one, other) => one.health / one.maxHealth - other.health / other.maxHealth,
  );
}

export function livingFighters(fight) {
  return fight.fighters.filter(({ downed }) => !downed);
}

function pop(id, text, tone) {
  return { id, text, tone };
}
