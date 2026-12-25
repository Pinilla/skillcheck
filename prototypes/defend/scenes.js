import {
  LANES,
  ROCK_FALL_SECONDS,
  TAIL_SPOTS,
  currentBurst,
  jawGap,
  jumpHeight,
  nextBurst,
  snapCue,
  tailPosition,
} from "./games.js";

const FLOOR = 480;
const MOUTH = { x: 505, y: 150 };
const BITE_CENTER = { x: 500, y: 350 };
const FIRE_NOTICE_SECONDS = 0.45;
const BOUNCE_SECONDS = 0.5;
const DRAGON_FEET = 300;

const SCENES = {
  bite: { place: () => ({ x: BITE_CENTER.x, y: BITE_CENTER.y + 55, size: 120 }), paint: paintBite },
  tail: { place: placeJumper, paint: paintTail },
  rocks: { place: placeHolder, paint: paintRocks },
  fire: { place: placeBlocker, paint: paintFire },
};

export function placeOfDefender(game, id) {
  return SCENES[game.kind].place(game, id);
}

export function paintAttack(painter, game, { skin, paintDefender }) {
  SCENES[game.kind].paint(painter, game, { skin, paintDefender });
}

export function paintDragon(painter, skin) {
  painter.ellipse(500, DRAGON_FEET - 8, 95, 24, "rgba(0, 0, 0, 0.4)");
  painter.standing(skin.image, 500, DRAGON_FEET, 240);
}

function placeJumper(game, id) {
  const x = TAIL_SPOTS[game.players.indexOf(id)];
  return { x, y: FLOOR - jumpHeight(game, id), ground: FLOOR, size: 84 };
}

function placeHolder(game, id) {
  return { x: game.ends[id], y: FLOOR + 40, size: 84 };
}

function placeBlocker(game, id) {
  return { x: LANES[game.players.indexOf(id)], y: FLOOR + 20, size: 90 };
}

function paintBite(painter, game, { skin, paintDefender }) {
  const gap = easedGap(game);
  const reach = 18 + gap * 165;
  painter.ellipse(BITE_CENTER.x, BITE_CENTER.y, 400, 215, "#3a1020");
  painter.ellipse(BITE_CENTER.x, BITE_CENTER.y + 130, 210, 60, "#b8455c");
  paintDefender(game.players[0]);
  paintJaw(painter, BITE_CENTER.y - reach, -1, skin);
  paintJaw(painter, BITE_CENTER.y + reach, 1, skin);
  if (recentlyBlocked(game)) {
    paintBiteRing(painter, 1, 14, "#7fc8f8");
  } else {
    paintSnapCue(painter, snapCue(game));
  }
}

function paintSnapCue(painter, cue) {
  if (cue === undefined || cue.settled) {
    return;
  }
  if (cue.broken) {
    painter.pen.setLineDash([16, 22]);
    paintBiteRing(painter, 1.8, 6, "#a99bbd");
    painter.pen.setLineDash([]);
    painter.label("FAKE!", BITE_CENTER.x, BITE_CENTER.y - 92, 34, "#a99bbd");
    return;
  }
  paintBiteRing(painter, 1, 5, "#f4e3c1");
  paintBiteRing(painter, 1 + cue.left * 1.6, 11, cue.ready ? "#7ddc8a" : "#f2c14e");
  if (cue.ready) {
    painter.label("NOW!", BITE_CENTER.x, BITE_CENTER.y - 92, 40, "#7ddc8a");
  }
}

function paintBiteRing(painter, scale, width, color) {
  painter.ring(BITE_CENTER.x, BITE_CENTER.y, 85 * scale, 80 * scale, width, color);
}

function easedGap(game) {
  const wanted = recentlyBlocked(game) ? Math.max(0.5, jawGap(game)) : jawGap(game);
  const shown = game.shownGap ?? 1;
  game.shownGap = wanted < shown ? wanted : shown + (wanted - shown) * 0.25;
  return game.shownGap;
}

function recentlyBlocked(game) {
  return game.snaps.some(
    ({ settled, at }) => settled === "parry" && Math.abs(game.time - at) < 0.25,
  );
}

function paintJaw(painter, tips, side, skin) {
  const gum = tips + side * 62;
  for (let index = 0; index < 8; index++) {
    const x = 500 + (index - 3.5) * 84;
    painter.shape(
      [
        [x - 40, gum + side * 8],
        [x, tips],
        [x + 40, gum + side * 8],
      ],
      "#fff6df",
    );
  }
  const back = gum + side * 420;
  painter.shape(
    [
      [90, gum],
      [910, gum],
      [980, gum + side * 90],
      [980, back],
      [20, back],
      [20, gum + side * 90],
    ],
    skin.color,
  );
  if (side < 0) {
    for (const x of [430, 570]) {
      painter.ellipse(x, gum - 34, 17, 11, "#120d19");
    }
  }
}

function paintTail(painter, game, { skin, paintDefender }) {
  const tail = tailPosition(game);
  paintDragon(painter, skin);
  game.players.forEach(paintDefender);
  if (tail === undefined) {
    return;
  }
  if (tail.waiting) {
    painter.label(
      tail.fromLeft ? ">>>" : "<<<",
      tail.fromLeft ? 80 : 920,
      FLOOR - 20,
      52,
      "#ff5a50",
    );
    return;
  }
  const base = [500 + (tail.x < 500 ? -60 : 60), DRAGON_FEET - 25];
  const bend = [tail.x, DRAGON_FEET + 40];
  const tip = [tail.x, FLOOR - 14];
  painter.curve(base, bend, tip, 46, "#120d19");
  painter.curve(base, bend, tip, 36, skin.color);
  painter.shape(
    [
      [tail.x - 30, FLOOR - 24],
      [tail.x, FLOOR - 44],
      [tail.x + 30, FLOOR - 24],
      [tail.x, FLOOR + 14],
    ],
    "#f2c14e",
  );
}

function paintRocks(painter, game, { skin, paintDefender }) {
  paintDragon(painter, skin);
  for (const rock of game.rocks) {
    paintRock(painter, game, rock);
  }
  game.players.forEach(paintDefender);
  const [left, right] = game.players.map((id) => game.ends[id]);
  const sag = FLOOR + 10 + (right - left < 200 ? 45 : 18);
  painter.curve([left, FLOOR - 5], [(left + right) / 2, sag], [right, FLOOR - 5], 20, "#120d19");
  painter.curve([left, FLOOR - 5], [(left + right) / 2, sag], [right, FLOOR - 5], 12, "#d84f7a");
}

function paintRock(painter, game, rock) {
  const fallen = (game.time - rock.at) / ROCK_FALL_SECONDS;
  if (fallen < 0) {
    return;
  }
  if (rock.settled === undefined) {
    painter.ellipse(rock.x, FLOOR + 45, 16 + 26 * fallen, 5 + 8 * fallen, "rgba(0, 0, 0, 0.55)");
    painter.standing("rubble", rock.x, -20 + (FLOOR + 25) * fallen ** 1.4, 62);
    return;
  }
  const after = (game.time - rock.landedAt) / BOUNCE_SECONDS;
  if (rock.settled === "bounced" && after < 1) {
    const x = rock.x + (500 - rock.x) * after;
    painter.standing("rubble", x, FLOOR - 250 * after - Math.sin(after * Math.PI) * 90, 62);
  } else if (rock.settled === "missed" && after < 1) {
    painter.pen.globalAlpha = 1 - after;
    painter.standing("rubble", rock.x, FLOOR + 50, 62);
    painter.pen.globalAlpha = 1;
  }
}

function paintFire(painter, game, { skin, paintDefender }) {
  const burst = currentBurst(game);
  const coming = nextBurst(game);
  paintDragon(painter, skin);
  if (coming !== undefined && coming.at - game.time < FIRE_NOTICE_SECONDS) {
    for (const lane of coming.lanes) {
      paintBeam(painter, lane, 60, "rgba(229, 83, 75, 0.35)");
      painter.label("!", LANES[lane], FLOOR - 90, 44, "#ff5a50");
    }
  }
  for (const lane of burst?.lanes ?? []) {
    paintBeam(painter, lane, 110, "rgba(255, 122, 26, 0.55)");
    paintFlames(painter, lane);
  }
  game.players.forEach((id, index) => {
    paintDefender(id);
    if (game.blocking[id]) {
      painter.ring(LANES[index], FLOOR - 30, 58, 62, 9, "#7fc8f8");
    }
    const low = game.breath[id] < 0.3;
    painter.meter(
      LANES[index] - 45,
      FLOOR + 32,
      90,
      10,
      game.breath[id],
      low ? "#e5534b" : "#7fc8f8",
    );
  });
}

function paintBeam(painter, lane, width, color) {
  const x = LANES[lane];
  painter.pen.beginPath();
  painter.pen.moveTo(MOUTH.x - 8, MOUTH.y);
  painter.pen.lineTo(MOUTH.x + 8, MOUTH.y);
  painter.pen.lineTo(x + width / 2, FLOOR + 10);
  painter.pen.lineTo(x - width / 2, FLOOR + 10);
  painter.pen.closePath();
  painter.pen.fillStyle = color;
  painter.pen.fill();
}

function paintFlames(painter, lane) {
  for (let made = 0; made < 26; made++) {
    const along = Math.random();
    const spread = (Math.random() - 0.5) * 100 * along;
    const x = MOUTH.x + (LANES[lane] - MOUTH.x) * along + spread;
    const y = MOUTH.y + (FLOOR - 40 - MOUTH.y) * along;
    const color = along < 0.5 ? "rgba(255, 226, 120, 0.8)" : "rgba(255, 122, 26, 0.7)";
    painter.ellipse(x, y, 8 + along * 20, 8 + along * 20, color);
  }
}
