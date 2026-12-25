export const LANES = [280, 500, 720];
export const TAIL_SPOTS = [390, 610];
export const JUMP_SECONDS = 0.55;
export const CLOTH = { start: [400, 600], shortest: 90, longest: 330, left: 70, right: 930 };
export const ROCK_FALL_SECONDS = 1.7;

const SNAP = { parry: 0.18, graze: 0.3, stun: 0.3, notice: 0.9, linger: 0.18 };
const RUN_SPEED = 430;
const CLOTH_MARGIN = 26;
const FIRE_TICK_SECONDS = 0.4;
const BREATH_USE = 0.62;
const BREATH_REST = 0.5;
const NOTHING = { axis: 0, held: false, pressed: false };

export const ATTACKS = {
  bite: {
    name: "Bite",
    people: 1,
    title: "Fend off the jaws!",
    help: "Press the button when the ring closes on you. If the ring breaks, it's a fake.",
    create: createBite,
  },
  tail: {
    name: "Tail sweep",
    people: 2,
    title: "Jump the tail!",
    help: "Press the button to jump as the tail reaches you.",
    create: createTail,
  },
  rocks: {
    name: "Falling rocks",
    people: 2,
    title: "Catch the rocks!",
    help: "You each hold one end of the blanket. Move left and right together.",
    create: createRocks,
  },
  fire: {
    name: "Fire breath",
    people: 3,
    title: "Hold the line!",
    help: "Hold the button to block when the fire points at you. Rest when it doesn't.",
    create: createFire,
  },
};

export function startAttack(kind, players, { pace = 1, easy = [], fierce = false } = {}) {
  const game = ATTACKS[kind].create(players, fierce);
  const kindness = (id) => (easy.includes(id) ? 1.45 : 1);
  return Object.assign(game, { kind, players, pace, kindness, time: 0, done: false });
}

export function stepAttack(game, inputs, seconds) {
  const events = [];
  const slowed = seconds * game.pace;
  game.time += slowed;
  game.step(slowed, (id) => inputs[id] ?? NOTHING, events);
  return events;
}

function createBite([player], fierce) {
  const snaps = [];
  let at = 1.4;
  const total = fierce ? 6 : 5;
  for (let index = 0; index < total; index++) {
    const fake = index > 0 && Math.random() < 0.3;
    snaps.push({ at, fake, settled: undefined });
    at += SNAP.notice + SNAP.graze + Math.random() * 0.45;
  }
  return {
    snaps,
    stunnedUntil: 0,
    step(_, inputOf, events) {
      if (inputOf(player).pressed && this.time >= this.stunnedUntil) {
        this.press(events);
      }
      for (const snap of this.snaps) {
        const deadline = snap.at + SNAP.graze * this.kindness(player);
        if (snap.settled === undefined && this.time > deadline) {
          snap.settled = snap.fake ? "fake" : "hit";
          if (!snap.fake) {
            events.push({ id: player, damage: 22, text: "Chomp!" });
          }
        }
      }
      this.done = this.time > at;
    },
    press(events) {
      const snap = this.snaps.find(
        ({ settled, at: when }) => settled === undefined && Math.abs(when - this.time) < 0.5,
      );
      const offset = snap === undefined ? Infinity : Math.abs(snap.at - this.time);
      if (snap === undefined || snap.fake || offset > SNAP.graze * this.kindness(player)) {
        this.stunnedUntil = this.time + SNAP.stun;
        events.push({ id: player, miss: true, text: snap?.fake ? "Faked out!" : "Too early!" });
      } else if (offset <= SNAP.parry * this.kindness(player)) {
        snap.settled = "parry";
        events.push({ id: player, good: true, text: "Blocked!" });
      } else {
        snap.settled = "graze";
        events.push({ id: player, damage: 7, text: "Grazed" });
      }
    },
    bot(id, skill) {
      const snap = this.snaps.find(({ settled }) => settled === undefined);
      if (snap === undefined) {
        return NOTHING;
      }
      snap.plan ??= {
        fooled: Math.random() > skill,
        late: (Math.random() - 0.5) * (1.1 - skill) * 1.2,
      };
      const due = this.time >= snap.at + snap.plan.late;
      return { ...NOTHING, pressed: due && (!snap.fake || snap.plan.fooled) };
    },
  };
}

export function jawGap(game) {
  const cue = snapCue(game);
  if (cue === undefined) {
    return 1;
  }
  return cue.broken ? 1 - cue.left : cue.left;
}

export function snapCue(game) {
  const snap = game.snaps.find(({ at }) => game.time < at + SNAP.linger);
  if (snap === undefined || game.time < snap.at - SNAP.notice) {
    return undefined;
  }
  const seconds = snap.at - game.time;
  const left = Math.max(0, seconds / SNAP.notice);
  return {
    left,
    broken: snap.fake && left < 0.5,
    ready: !snap.fake && Math.abs(seconds) <= SNAP.parry,
    settled: snap.settled !== undefined,
  };
}

function createTail(players, fierce) {
  const sweeps = [];
  let at = 0.9;
  const total = fierce ? 7 : 6;
  for (let index = 0; index < total; index++) {
    const seconds = 1.15 - index * 0.07 + (Math.random() - 0.5) * 0.35;
    sweeps.push({ at, seconds, fromLeft: Math.random() < 0.5, passed: [] });
    at += seconds + 0.12 + Math.random() * 0.35;
  }
  return {
    sweeps,
    jumpedAt: Object.fromEntries(players.map((id) => [id, -10])),
    step(_, inputOf, events) {
      for (const id of players) {
        if (inputOf(id).pressed && this.time - this.jumpedAt[id] > JUMP_SECONDS) {
          this.jumpedAt[id] = this.time;
          events.push({ id, jump: true });
        }
      }
      for (const sweep of this.sweeps) {
        players.forEach((id, index) => this.pass(sweep, id, index, events));
      }
      this.done = this.time > at + 0.2;
    },
    pass(sweep, id, index, events) {
      const when = arrival(sweep, index);
      if (this.time < when || sweep.passed.includes(id)) {
        return;
      }
      sweep.passed.push(id);
      const airborne = when - this.jumpedAt[id];
      const slack = 0.06 / this.kindness(id);
      if (airborne > slack && airborne < JUMP_SECONDS - slack) {
        events.push({ id, good: true, text: "Hop!" });
      } else {
        events.push({ id, damage: 17, text: "Oof!" });
      }
    },
    bot(id, skill) {
      const index = players.indexOf(id);
      const sweep = this.sweeps.find(({ passed }) => !passed.includes(id));
      if (sweep === undefined) {
        return NOTHING;
      }
      sweep.plans ??= {};
      sweep.plans[id] ??= 0.27 + (Math.random() - 0.5) * (1.15 - skill) * 1.1;
      return { ...NOTHING, pressed: this.time >= arrival(sweep, index) - sweep.plans[id] };
    },
  };
}

function arrival(sweep, index) {
  const along = (TAIL_SPOTS[index] + 100) / 1200;
  return sweep.at + sweep.seconds * (sweep.fromLeft ? along : 1 - along);
}

export function tailPosition(game) {
  const sweep = game.sweeps.find(
    ({ at, seconds }) => game.time >= at - 0.45 && game.time <= at + seconds,
  );
  if (sweep === undefined) {
    return undefined;
  }
  const along = Math.max(0, (game.time - sweep.at) / sweep.seconds);
  const x = -100 + 1200 * (sweep.fromLeft ? along : 1 - along);
  return { x, sweep, fromLeft: sweep.fromLeft, waiting: game.time < sweep.at };
}

export function jumpHeight(game, id) {
  const along = (game.time - game.jumpedAt[id]) / JUMP_SECONDS;
  return along > 0 && along < 1 ? Math.sin(along * Math.PI) * 105 : 0;
}

function createRocks(players, fierce) {
  const rocks = [];
  let at = 0.5;
  let x = 500;
  const total = fierce ? 11 : 9;
  for (let index = 0; index < total; index++) {
    x = Math.min(860, Math.max(140, x + (Math.random() - 0.5) * 520));
    rocks.push({ at, x, settled: undefined });
    if (index % 4 === 3) {
      const other = Math.min(880, Math.max(120, x + (Math.random() < 0.5 ? -190 : 190)));
      rocks.push({ at: at + 0.12, x: other, settled: undefined });
    }
    at += 0.85 - index * 0.015;
  }
  return {
    rocks,
    ends: Object.fromEntries(players.map((id, index) => [id, CLOTH.start[index]])),
    step(seconds, inputOf, events) {
      for (const id of players) {
        this.pull(id, inputOf(id).axis * RUN_SPEED * seconds);
      }
      for (const rock of this.rocks) {
        if (rock.settled === undefined && this.time >= rock.at + ROCK_FALL_SECONDS) {
          this.land(rock, events);
        }
      }
      this.done = this.time > at + ROCK_FALL_SECONDS;
    },
    pull(id, distance) {
      const [left, right] = players;
      const partner = id === left ? right : left;
      this.ends[id] = within(this.ends[id] + distance, CLOTH.left, CLOTH.right);
      const side = id === left ? 1 : -1;
      const gap = (this.ends[partner] - this.ends[id]) * side;
      const allowed = within(gap, CLOTH.shortest, CLOTH.longest);
      this.ends[partner] = within(this.ends[id] + allowed * side, CLOTH.left, CLOTH.right);
      if ((this.ends[partner] - this.ends[id]) * side < CLOTH.shortest) {
        this.ends[id] = this.ends[partner] - CLOTH.shortest * side;
      }
    },
    land(rock, events) {
      const [left, right] = players.map((id) => this.ends[id]);
      const margin = CLOTH_MARGIN * this.kindness(players[0]);
      const caught = rock.x > left - margin && rock.x < right + margin;
      rock.settled = caught ? "bounced" : "missed";
      rock.landedAt = this.time;
      players.forEach((id, index) => {
        if (!caught) {
          events.push({ id, damage: 12, text: "Bonk!", rock: index === 0 });
        }
      });
      if (caught) {
        events.push({ id: players[0], good: true, text: "Boing!" });
      }
    },
    bot(id, skill) {
      const coming = this.rocks.filter(({ settled, at: when }) => {
        return settled === undefined && this.time > when + 0.55 * (1.2 - skill);
      });
      if (coming.length === 0) {
        return NOTHING;
      }
      const pair = coming.slice(0, 2).filter(({ at: when }) => when - coming[0].at < 0.3);
      const spots = pair.map((rock) => rock.x);
      const goal = id === players[0] ? Math.min(...spots) - 60 : Math.max(...spots) + 60;
      const wobble = (1 - skill) * 60 * Math.sin(this.time * 3 + goal);
      const away = goal + wobble - this.ends[id];
      return { ...NOTHING, axis: Math.abs(away) < 14 ? 0 : Math.sign(away) };
    },
  };
}

function createFire(players, fierce) {
  const bursts = [];
  let at = 1;
  let lane = Math.floor(Math.random() * players.length);
  const total = fierce ? 7 : 6;
  for (let index = 0; index < total; index++) {
    const everyone = index === total - 1 || (fierce && index === 3);
    const seconds = 0.75 + Math.random() * 0.5;
    bursts.push({ at, end: at + seconds, lanes: everyone ? players.map((_, n) => n) : [lane] });
    at += seconds + (everyone ? 0.7 : 0.4);
    lane =
      (lane + 1 + Math.floor(Math.random() * Math.max(1, players.length - 1))) % players.length;
  }
  return {
    bursts,
    breath: Object.fromEntries(players.map((id) => [id, 1])),
    blocking: Object.fromEntries(players.map((id) => [id, false])),
    burning: Object.fromEntries(players.map((id) => [id, 0])),
    step(seconds, inputOf, events) {
      const burst = currentBurst(this);
      players.forEach((id, index) => {
        this.brace(id, inputOf(id).held, seconds);
        const burned = burst?.lanes.includes(index) && !this.blocking[id];
        this.burning[id] += burned ? seconds : 0;
        if (this.burning[id] > FIRE_TICK_SECONDS * this.kindness(id)) {
          this.burning[id] = 0;
          events.push({ id, damage: 16, text: "Hot!" });
        }
      });
      this.done = this.time > at;
    },
    brace(id, held, seconds) {
      const wasBlocking = this.blocking[id];
      this.blocking[id] = held && this.breath[id] > (wasBlocking ? 0 : 0.15);
      const change = this.blocking[id] ? -BREATH_USE / this.kindness(id) : BREATH_REST;
      this.breath[id] = within(this.breath[id] + change * seconds, 0, 1);
    },
    bot(id, skill) {
      const index = players.indexOf(id);
      const burst = this.bursts.find(({ end, lanes }) => this.time < end && lanes.includes(index));
      if (burst === undefined) {
        return NOTHING;
      }
      burst.plans ??= {};
      burst.plans[id] ??= Math.random() * (1.15 - skill) * 1.1 - 0.12;
      return { ...NOTHING, held: this.time > burst.at + burst.plans[id] };
    },
  };
}

export function currentBurst(game) {
  return game.bursts.find(({ at, end }) => game.time >= at && game.time < end);
}

export function nextBurst(game) {
  return game.bursts.find(({ at }) => game.time < at);
}

function within(value, low, high) {
  return Math.min(high, Math.max(low, value));
}
