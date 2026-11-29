import type { Container } from "pixi.js";
import type { Ability } from "../game/abilities.ts";
import type { Effects } from "../game/effects.ts";
import type { Minigame, MinigameInput, MinigameResult } from "../game/minigames/minigame.ts";
import { createOperation, operationLayout } from "../game/minigames/operation.ts";
import { createQuickDraw, quickDrawLayout } from "../game/minigames/quick-draw.ts";
import { createOperationView } from "./minigame-views/operation-view.ts";
import { createQuickDrawView } from "./minigame-views/quick-draw-view.ts";

export type MinigameSession = {
  view: Container;
  input(event: MinigameInput): void;
  advanceTo(nowMs: number): void;
  phase(): string;
  result(): MinigameResult | undefined;
  render(): void;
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
      createOperation(minigame.settings, seed, effects),
      createOperationView(operationLayout(minigame.settings, seed), effects),
    );
  }
  return bind(
    createQuickDraw(minigame.settings, seed, effects, startMs),
    createQuickDrawView(quickDrawLayout(minigame.settings, seed), effects),
  );
}

function bind<State extends { phase: string }>(
  game: Minigame<State>,
  stateView: StateView<State>,
): MinigameSession {
  return {
    view: stateView.view,
    input: (event) => game.input(event),
    advanceTo: (nowMs) => game.advanceTo(nowMs),
    phase: () => game.state().phase,
    result: () => game.result(),
    render: () => stateView.render(game.state()),
  };
}
