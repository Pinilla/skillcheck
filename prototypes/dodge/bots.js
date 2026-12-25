import {
  BITE,
  FIRE,
  HALL,
  ROCK,
  TAIL,
  angleBetween,
  angleTo,
  clamp,
  distanceTo,
  isCovered,
} from "./rules.js";

const DIRECTIONS = [
  { x: 0, y: 0 },
  ...Array.from({ length: 12 }, (_, index) => {
    const angle = (index / 12) * Math.PI * 2;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  }),
];
const LOOK_AHEAD = [35, 80, 140];
const NOTICE_SECONDS = 0.3;

export function createBot({ thinkSeconds = 0.2, sloppiness = 0.25 } = {}) {
  let direction = DIRECTIONS[0];
  let thinkAgainAt = 0;
  return {
    steer(fight, fighter) {
      if (fight.clock < thinkAgainAt && fight.clock > 0.05) {
        return direction;
      }
      const slow = fighter.blind ? 1.8 : 1;
      thinkAgainAt = fight.clock + thinkSeconds * slow * (0.7 + Math.random() * 0.6);
      direction = bestDirection(fight, fighter, sloppiness * slow);
      return direction;
    },
  };
}

function bestDirection(fight, fighter, sloppiness) {
  const goal = goalFor(fight, fighter);
  let best = { direction: DIRECTIONS[0], cost: Infinity };
  for (const direction of DIRECTIONS) {
    let cost = Math.random() * sloppiness;
    for (const step of LOOK_AHEAD) {
      const point = {
        x: clamp(fighter.x + direction.x * step, HALL.margin, HALL.width - HALL.margin),
        y: clamp(fighter.y + direction.y * step, HALL.margin, HALL.height - HALL.margin),
      };
      cost += dangerAt(fight, fighter, point) + distanceTo(point, goal) * 0.0022;
    }
    if (cost < best.cost) {
      best = { direction, cost };
    }
  }
  return distanceTo(fighter, goal) < 14 && best.cost < 0.3 ? DIRECTIONS[0] : best.direction;
}

function goalFor(fight, fighter) {
  const dragon = fight.dragon;
  const downed = fight.fighters.find((ally) => ally.downed);
  const helper = fight.fighters.find((ally) => !ally.downed && ally.id !== dragon.targetId);
  if (downed !== undefined && helper === fighter) {
    return downed;
  }
  if (fighter.id === dragon.targetId) {
    return around(dragon, angleTo(dragon, fighter), 165);
  }
  const target = fight.fighters.find((ally) => ally.id === dragon.targetId);
  const away = target === undefined ? Math.PI / 2 : angleTo(dragon, target) + Math.PI;
  const place = fight.fighters.indexOf(fighter) - (fight.fighters.length - 1) / 2;
  return around(dragon, away + place * 0.5, 290);
}

function around(center, angle, radius) {
  return {
    x: clamp(center.x + Math.cos(angle) * radius, 60, HALL.width - 60),
    y: clamp(center.y + Math.sin(angle) * radius, 60, HALL.height - 60),
  };
}

function dangerAt(fight, fighter, point) {
  return rockDanger(fight, point) + attackDanger(fight, fighter, point);
}

function rockDanger(fight, point) {
  return fight.rocks.filter(
    (rock) => rock.time > NOTICE_SECONDS && distanceTo(rock, point) < ROCK.radius + 16,
  ).length;
}

function attackDanger(fight, fighter, point) {
  const dragon = fight.dragon;
  const attack = dragon.attack;
  if (attack === undefined || attack.stage === "approach" || attack.stage === "recover") {
    return 0;
  }
  if (attack.stage === "windup" && attack.time < NOTICE_SECONDS) {
    return 0;
  }
  const distance = distanceTo(dragon, point);
  const offset = Math.abs(angleBetween(dragon.aim, angleTo(dragon, point)));
  switch (attack.kind) {
    case "bite":
      return distance < BITE.reach + 20 && offset < BITE.half + 0.12 ? 1.4 : 0;
    case "tail":
      return distance < TAIL.reach + 20 ? 1 + (TAIL.reach - distance) / TAIL.reach : 0;
    default: {
      if (dragon.fizzles || distance > FIRE.reach + 20 || isCovered(fight, point)) {
        return 0;
      }
      const margin = fighter.id === dragon.targetId ? 1.3 : 0.75;
      return Math.max(0, margin - offset) * 1.6 + (offset < FIRE.half + 0.08 ? 1 : 0);
    }
  }
}
