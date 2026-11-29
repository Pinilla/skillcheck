import { Container } from "pixi.js";
import type { Ability } from "../game/abilities.ts";
import type { Effects } from "../game/effects.ts";
import type {
  Minigame,
  MinigameInput,
  MinigameResult,
  MinigameState,
} from "../game/minigames/minigame.ts";
import { createOperation, operationLayout } from "../game/minigames/operation.ts";
import { createQuickDraw, quickDrawLayout } from "../game/minigames/quick-draw.ts";
import { judge } from "../game/outcome.ts";
import { createFloatingText } from "./minigame-views/floating-text.ts";
import { createOperationView } from "./minigame-views/operation-view.ts";
import { createQuickDrawView } from "./minigame-views/quick-draw-view.ts";

export type MinigameSession = {
  view: Container;
  input(event: MinigameInput): void;
  advanceTo(nowMs: number): void;
  phase(): string;
  result(): MinigameResult | undefined;
  render(nowMs: number): void;
};

type StateView<State> = {
  view: Container;
  render(state: State): void;
};

export function createMinigameSession(
  ability: Ability,
  seed: number,
  effects: Effects,
  startMs: number,
): MinigameSession {
  const minigame = ability.minigame;
  if (minigame.kind === "operation") {
    return bind(
      ability,
      createOperation(minigame.settings, seed, effects),
      createOperationView(operationLayout(minigame.settings, seed), effects),
    );
  }
  return bind(
    ability,
    createQuickDraw(minigame.settings, seed, effects, startMs),
    createQuickDrawView(quickDrawLayout(minigame.settings, seed), effects),
  );
}

function bind<State extends MinigameState>(
  ability: Ability,
  game: Minigame<State>,
  stateView: StateView<State>,
): MinigameSession {
  const view = new Container();
  const floatingText = createFloatingText();
  let critAnnounced = false;
  view.addChild(stateView.view, floatingText.view);

  function announceCrit(nowMs: number) {
    const result = game.result();
    if (critAnnounced || result === undefined) {
      return;
    }
    critAnnounced = true;
    if (judge(result, ability.critThreshold).tier === "crit") {
      floatingText.announce("CRIT!", nowMs);
    }
  }

  return {
    view,
    input: (event) => game.input(event),
    advanceTo: (nowMs) => game.advanceTo(nowMs),
    phase: () => game.state().phase,
    result: () => game.result(),
    render(nowMs) {
      const state = game.state();
      stateView.render(state);
      floatingText.showNewEvents(state.events, nowMs);
      announceCrit(nowMs);
      floatingText.animate(nowMs);
    },
  };
}
