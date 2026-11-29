import { Container } from "pixi.js";
import type { Ability, AbilityMinigame } from "../game/abilities.ts";
import type { Effects } from "../game/effects.ts";
import { calledShotLayout, createCalledShot } from "../game/minigames/called-shot.ts";
import { createFanTheHammer, fanTheHammerLayout } from "../game/minigames/fan-the-hammer.ts";
import type {
  Minigame,
  MinigameInput,
  MinigameResult,
  MinigameState,
} from "../game/minigames/minigame.ts";
import { createOperation, operationLayout } from "../game/minigames/operation.ts";
import { createQuickDraw, quickDrawLayout } from "../game/minigames/quick-draw.ts";
import { createRhythm, rhythmLayout } from "../game/minigames/rhythm.ts";
import { createTypingBurst, typingBurstLayout } from "../game/minigames/typing-burst.ts";
import { createTypingDefense, typingDefenseLayout } from "../game/minigames/typing-defense.ts";
import { createTypingLine, typingLineLayout } from "../game/minigames/typing-line.ts";
import { judge } from "../game/outcome.ts";
import { startMetronome } from "./metronome.ts";
import { createCalledShotView } from "./minigame-views/called-shot-view.ts";
import { createFanTheHammerView } from "./minigame-views/fan-the-hammer-view.ts";
import { createFloatingText } from "./minigame-views/floating-text.ts";
import { createOperationView } from "./minigame-views/operation-view.ts";
import { createQuickDrawView } from "./minigame-views/quick-draw-view.ts";
import { createRhythmView } from "./minigame-views/rhythm-view.ts";
import { createTypingBurstView } from "./minigame-views/typing-burst-view.ts";
import { createTypingDefenseView } from "./minigame-views/typing-defense-view.ts";
import { createTypingLineView } from "./minigame-views/typing-line-view.ts";

export type MinigameSession = {
  view: Container;
  input(event: MinigameInput): void;
  advanceTo(nowMs: number): void;
  phase(): string;
  result(): MinigameResult | undefined;
  render(nowMs: number): void;
  dispose(): void;
};

type StateView<State> = {
  view: Container;
  render(state: State): void;
};

type Pairing<State extends MinigameState> = {
  game: Minigame<State>;
  stateView: StateView<State>;
  dispose?: () => void;
};

export function createMinigameSession(
  ability: Ability,
  seed: number,
  effects: Effects,
  startMs: number,
): MinigameSession {
  return pair(ability, ability.minigame, seed, effects, startMs);
}

function pair(
  ability: Ability,
  minigame: AbilityMinigame,
  seed: number,
  effects: Effects,
  startMs: number,
): MinigameSession {
  switch (minigame.kind) {
    case "operation":
      return bind(ability, {
        game: createOperation(minigame.settings, seed, effects),
        stateView: createOperationView(operationLayout(minigame.settings, seed), effects),
      });
    case "quick-draw":
      return bind(ability, {
        game: createQuickDraw(minigame.settings, seed, effects, startMs),
        stateView: createQuickDrawView(quickDrawLayout(minigame.settings, seed), effects),
      });
    case "fan-the-hammer":
      return bind(ability, {
        game: createFanTheHammer(minigame.settings, seed, effects, startMs),
        stateView: createFanTheHammerView(fanTheHammerLayout(minigame.settings, seed), effects),
      });
    case "called-shot":
      return bind(ability, {
        game: createCalledShot(minigame.settings, seed, effects, startMs),
        stateView: createCalledShotView(calledShotLayout(minigame.settings, seed), effects),
      });
    case "typing-line":
      return bind(ability, {
        game: createTypingLine(minigame.settings, seed, effects, startMs),
        stateView: createTypingLineView(
          typingLineLayout(minigame.settings, seed, effects),
          effects,
        ),
      });
    case "typing-defense":
      return bind(ability, {
        game: createTypingDefense(minigame.settings, seed, effects, startMs),
        stateView: createTypingDefenseView(
          typingDefenseLayout(minigame.settings, seed, effects),
          effects,
        ),
      });
    case "typing-burst":
      return bind(ability, {
        game: createTypingBurst(minigame.settings, seed, effects, startMs),
        stateView: createTypingBurstView(
          typingBurstLayout(minigame.settings, seed, effects),
          effects,
        ),
      });
    case "rhythm": {
      const layout = rhythmLayout(minigame.settings, seed, effects);
      const metronome = startMetronome(layout.beatTimesMs, startMs);
      return bind(ability, {
        game: createRhythm(minigame.settings, seed, effects, startMs),
        stateView: createRhythmView(layout, effects),
        dispose: () => metronome.stop(),
      });
    }
  }
}

function bind<State extends MinigameState>(
  ability: Ability,
  { game, stateView, dispose }: Pairing<State>,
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
    dispose: () => dispose?.(),
  };
}
