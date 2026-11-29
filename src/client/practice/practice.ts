import type { Application } from "pixi.js";
import type { Ability } from "../../game/abilities.ts";
import type { Effect } from "../../game/effects.ts";
import type { MinigameResult } from "../../game/minigames/minigame.ts";
import { judge } from "../../game/outcome.ts";
import { randomSeed } from "../../game/random.ts";
import { showScene } from "../dom.ts";
import { runMinigame, type RunningMinigame } from "../minigame-runner.ts";
import { createMinigameSession } from "../minigame-session.ts";
import { renderPracticeMenu } from "./practice-menu.ts";
import { renderResultPanel } from "./result-panel.ts";

export function openPractice(app: Application, ui: HTMLElement, onExit: () => void) {
  const effects = new Set<Effect>();
  let onEscape = exit;
  let running: RunningMinigame | undefined;

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      onEscape();
    }
  }

  function showMenu() {
    showScene("practice-menu");
    onEscape = exit;
    renderPracticeMenu(ui, {
      effects,
      onToggleEffect: toggleEffect,
      onPick: play,
      onBack: exit,
    });
  }

  function toggleEffect(effect: Effect, on: boolean) {
    if (on) {
      effects.add(effect);
    } else {
      effects.delete(effect);
    }
  }

  function play(ability: Ability) {
    ui.replaceChildren();
    showScene("minigame");
    onEscape = abandonMinigame;
    const session = createMinigameSession(
      ability,
      seedForRun(),
      new Set(effects),
      performance.now(),
    );
    running = runMinigame(app, session, (result) => showResult(ability, result));
  }

  function abandonMinigame() {
    running?.stop();
    running = undefined;
    showMenu();
  }

  function showResult(ability: Ability, result: MinigameResult) {
    running = undefined;
    showScene("result");
    onEscape = showMenu;
    renderResultPanel(ui, {
      ability,
      result,
      outcome: judge(result, ability.critThreshold),
      onAgain: () => play(ability),
      onBack: showMenu,
    });
  }

  function exit() {
    document.removeEventListener("keydown", onKeyDown);
    ui.replaceChildren();
    onExit();
  }

  document.addEventListener("keydown", onKeyDown);
  showMenu();
}

function seedForRun(): number {
  const fixedSeed = new URLSearchParams(window.location.search).get("seed");
  return fixedSeed === null ? randomSeed() : Number(fixedSeed);
}
