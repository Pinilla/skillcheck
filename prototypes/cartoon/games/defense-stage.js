import {
  ATTACKS,
  damageFrom,
  isPerfect,
  startDefense,
} from "../../../src/game/defenses/attacks.ts";
import { DEFENSE_INTRO_MS } from "../../../src/game/defenses/defense.ts";
import {
  blanketAt,
  rocksLayout,
  startingX,
  walkWithBlanket,
} from "../../../src/game/defenses/rocks.ts";
import { movesOfSkill } from "../../../test/support/defense-players.ts";
import { INK, at } from "../brush.js";
import { drawHud } from "../hud.js";
import { CREAM, GOLD, drawWords, wrappedLines } from "../words.js";
import { createPopups, drawResult } from "./popups.js";

const ME = "you";
const PALS = [
  { id: "pal", name: "Bard", classId: "bard" },
  { id: "chum", name: "Surgeon", classId: "surgeon" },
];
const PAL_SKILL = 0.92;
const TONES = { hit: "loss", good: "gain", slip: "neutral" };
const BUTTON_KEYS = ["Space", "Enter", "KeyW", "ArrowUp"];
const LEFT_KEYS = ["KeyA", "ArrowLeft"];
const RIGHT_KEYS = ["KeyD", "ArrowRight"];
const POINTER_REACH = 8;
const PAL_HALF_WIDTH = 100;
const RESULT_AFTER_MS = 1300;
const REPLAY_AFTER_MS = 1800;
const COUNT_MS = 600;

export function createDefenseStage({ attack, createScene, hero }) {
  const classes = new Map([[ME, hero], ...PALS.map(({ id, classId }) => [id, classId])]);
  const cast = {
    myId: ME,
    classOf: (id) => classes.get(id),
    nameOf: (id) => PALS.find((pal) => pal.id === id)?.name ?? "You",
  };
  let clockMs = 0;
  let round;

  function newRound() {
    const seed = Math.floor(Math.random() * 1e9);
    const defenderIds = [ME, ...PALS.map(({ id }) => id)].slice(0, ATTACKS[attack].people);
    const setup = { attack, seed, defenderIds, eases: {}, fierce: false };
    const pals = attack === "rocks" ? {} : movesOfSkill(setup, PAL_SKILL, seed + 1);
    round = {
      setup,
      openedMs: clockMs,
      startMs: clockMs + DEFENSE_INTRO_MS,
      running: startDefense(setup),
      moves: Object.fromEntries(defenderIds.map((id) => [id, id === ME ? [] : (pals[id] ?? [])])),
      scene: createScene(setup, cast),
      popups: createPopups(),
      events: [],
      announced: new Set(),
      held: new Set(),
      count: undefined,
      perfect: false,
    };
    round.walkers = attack === "rocks" ? createWalkers(round) : undefined;
  }

  function sinceEnd() {
    return clockMs - round.startMs - round.running.durationMs;
  }

  function record(move) {
    if (move.atMs >= 0 && sinceEnd() < 0) {
      round.moves[ME].push(move);
    }
  }

  function hold(source, down, atMs, place) {
    if (down) {
      round.held.add(source);
      record({ kind: "press", atMs, at: place });
    } else if (round.held.delete(source) && round.held.size === 0 && attack !== "imps") {
      record({ kind: "release", atMs });
    }
  }

  function announce(verdict) {
    const { defenderId, beat, tone, atMs, text } = verdict;
    const key = tone === "slip" ? `${defenderId} slip ${atMs}` : `${defenderId} ${beat}`;
    if (!round.announced.has(key)) {
      round.announced.add(key);
      round.scene.react(verdict, clockMs);
      round.events.push({ text, tone: TONES[tone], at: round.scene.placeOf(verdict) });
    }
  }

  function drawIntro(ctx) {
    const leftMs = round.startMs - clockMs;
    if (leftMs <= -COUNT_MS) {
      return;
    }
    const count = Math.max(0, Math.ceil(leftMs / COUNT_MS));
    if (count <= 3 && count !== round.count) {
      round.count = count;
      round.scene.hop(clockMs);
    }
    ctx.globalAlpha = leftMs < 0 ? 1 + leftMs / COUNT_MS : 1;
    drawTitleCard(ctx, ATTACKS[attack]);
    if (count <= 3) {
      drawWords(ctx, count === 0 ? "GO!" : `${count}`, at(800, 300), { size: 110, color: GOLD });
    }
    ctx.globalAlpha = 1;
  }

  newRound();

  return {
    restart: newRound,
    pointer(kind, place, lateMs) {
      if (kind === "press" && sinceEnd() > REPLAY_AFTER_MS) {
        newRound();
        return;
      }
      round.walkers?.point(kind, place);
      if (kind !== "move" && attack !== "rocks") {
        hold("pointer", kind === "press", clockMs + lateMs - round.startMs, place);
      }
    },
    key(event, lateMs) {
      const down = event.type === "keydown";
      if (event.repeat) {
        return BUTTON_KEYS.includes(event.code);
      }
      if (down && event.code === "Enter" && sinceEnd() > REPLAY_AFTER_MS) {
        newRound();
        return true;
      }
      if (attack === "rocks") {
        return round.walkers.key(event.code, down);
      }
      if (attack === "imps" || !BUTTON_KEYS.includes(event.code)) {
        return false;
      }
      hold(event.code, down, clockMs + lateMs - round.startMs, at(0, 0));
      return true;
    },
    advance(passedMs) {
      clockMs += passedMs;
      const nowMs = clockMs - round.startMs;
      if (nowMs > 0 && sinceEnd() < 0) {
        round.walkers?.walk(nowMs, passedMs);
      }
      if (
        sinceEnd() >= 0 &&
        !round.perfect &&
        isPerfect(round.running.judge(round.moves, Infinity))
      ) {
        round.perfect = true;
        round.popups.announce("PERFECT!", clockMs);
        round.scene.hop(clockMs);
      }
    },
    draw(ctx) {
      const { running, moves, scene, popups, events } = round;
      const nowMs = Math.max(0, clockMs - round.startMs);
      const verdicts = running.judge(moves, nowMs);
      scene.draw(ctx, { nowMs, clockMs, moves, verdicts });
      verdicts.forEach(announce);
      drawHud(ctx, { timeLeft: 1 - nowMs / running.durationMs });
      popups.show(events, clockMs);
      popups.draw(ctx, clockMs);
      drawIntro(ctx);
      if (sinceEnd() > RESULT_AFTER_MS) {
        const mine = running.judge(moves, Infinity).filter(({ defenderId }) => defenderId === ME);
        const summary = `You took ${damageFrom(attack, mine)} damage.`;
        drawResult(ctx, summary, "Click or press Enter to play again");
      }
    },
  };
}

function drawTitleCard(ctx, { title, instructions, controls }) {
  const lines = wrappedLines(ctx, instructions, 22, 660);
  ctx.fillStyle = "#33234c";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(110, 40, 740, 112 + lines.length * 30, 26);
  ctx.fill();
  ctx.stroke();
  drawWords(ctx, title, at(480, 82), { size: 46, color: GOLD });
  lines.forEach((line, index) => {
    drawWords(ctx, line, at(480, 126 + index * 30), { size: 22, color: CREAM });
  });
  drawWords(ctx, `Use ${controls}.`, at(480, 128 + lines.length * 30), {
    size: 16,
    color: "#cbb8dc",
  });
}

function createWalkers({ setup, moves }) {
  const layout = rocksLayout(setup);
  const held = new Set();
  const spots = new Map(setup.defenderIds.map((id) => [id, startingX(layout, id)]));
  const [, palId] = setup.defenderIds;
  let pointerX;

  function myDirection() {
    const x = spots.get(ME);
    if (pointerX !== undefined) {
      return Math.abs(pointerX - x) < POINTER_REACH ? 0 : Math.sign(pointerX - x);
    }
    const isHeld = (codes) => (codes.some((code) => held.has(code)) ? 1 : 0);
    return isHeld(RIGHT_KEYS) - isHeld(LEFT_KEYS);
  }

  function palDirection(nowMs) {
    const next = layout.rocks.filter(({ atMs }) => atMs + layout.fallMs > nowMs).slice(0, 2);
    const together =
      next.length === 2 && next[1].atMs - next[0].atMs < 200 ? next : next.slice(0, 1);
    if (together.length === 0) {
      return 0;
    }
    const middle = together.reduce((sum, { x }) => sum + x, 0) / together.length;
    const wanted = middle + PAL_HALF_WIDTH - spots.get(palId);
    return Math.abs(wanted) < 10 ? 0 : Math.sign(wanted);
  }

  function step(id, partnerX, direction, nowMs, passedMs) {
    const x = walkWithBlanket(spots.get(id), partnerX, direction, passedMs);
    spots.set(id, x);
    moves[id].push({ kind: "steer", atMs: nowMs, x });
  }

  return {
    key(code, down) {
      if (![...LEFT_KEYS, ...RIGHT_KEYS].includes(code)) {
        return false;
      }
      if (down) {
        held.add(code);
      } else {
        held.delete(code);
      }
      return true;
    },
    point(kind, place) {
      if (kind === "press") {
        pointerX = place.x;
      } else if (kind === "release") {
        pointerX = undefined;
      } else if (pointerX !== undefined) {
        pointerX = place.x;
      }
    },
    walk(nowMs, passedMs) {
      const { left, right } = blanketAt(layout, moves, nowMs);
      step(ME, right, myDirection(), nowMs, passedMs);
      step(palId, left, palDirection(nowMs), nowMs, passedMs);
    },
  };
}
