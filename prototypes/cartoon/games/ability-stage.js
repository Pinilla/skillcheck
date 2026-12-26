import { NO_EFFECTS } from "../../../src/game/effects.ts";
import { judge } from "../../../src/game/outcome.ts";
import { INTRO_MS, createCurtain } from "../curtain.js";
import { drawHud } from "../hud.js";
import { createPopups, drawResult } from "./popups.js";

const RESULT_AFTER_MS = 1300;
const REPLAY_AFTER_MS = 1800;

export function createAbilityStage({ action, hero, start, createScene, options = {} }) {
  let clockMs = 0;
  let round;

  function newRound() {
    const startMs = clockMs + INTRO_MS;
    const seed = Math.floor(Math.random() * 1e9);
    const game = start(action.minigame.settings, seed, NO_EFFECTS, startMs);
    round = {
      game,
      openedMs: clockMs,
      startMs,
      scene: createScene(game.state().layout, { effects: NO_EFFECTS, ...options }),
      popups: createPopups(),
      curtain: createCurtain({
        title: action.name,
        text: action.instructions,
        hero,
        startWord: action.minigame.kind === "quick-draw" ? "STEADY" : "GO!",
      }),
      endedMs: undefined,
    };
  }

  function canReplay() {
    return round.endedMs !== undefined && clockMs - round.endedMs > REPLAY_AFTER_MS;
  }

  function give(event) {
    if (event.kind === "move" || event.atMs >= round.startMs) {
      round.game.input(event);
    }
  }

  newRound();

  return {
    restart: newRound,
    pointer(kind, position, lateMs) {
      if (kind === "press" && canReplay()) {
        newRound();
      } else if (kind !== "release") {
        give({ kind, atMs: clockMs + lateMs, position });
      }
    },
    key(event, lateMs) {
      if (event.type !== "keydown" || event.repeat) {
        return false;
      }
      if (canReplay() && event.key === "Enter") {
        newRound();
        return true;
      }
      give({ kind: "key", atMs: clockMs + lateMs, key: playedKey(event) });
      return event.key.length === 1 || event.key.startsWith("Arrow");
    },
    advance(passedMs) {
      clockMs += passedMs;
      round.game.advanceTo(clockMs);
      const result = round.game.result();
      if (result !== undefined && round.endedMs === undefined) {
        round.endedMs = clockMs;
        if (judge(result, action.critThreshold).tier === "crit") {
          round.popups.announce("CRIT!", clockMs + 500);
        }
      }
    },
    draw(ctx) {
      const { game, scene, popups, curtain, openedMs, endedMs } = round;
      const state = game.state();
      scene.draw(ctx, state, clockMs);
      drawHud(ctx, { ...scene.hud(state), efficiency: state.efficiency });
      popups.show(state.events, clockMs);
      popups.draw(ctx, clockMs);
      curtain.draw(ctx, clockMs - openedMs);
      if (endedMs !== undefined && clockMs - endedMs > RESULT_AFTER_MS) {
        drawResult(ctx, game.result().summary, "Click or press Enter to play again");
      }
    },
  };
}

function playedKey(event) {
  return /^Numpad(\d)$/.exec(event.code)?.[1] ?? event.key;
}
