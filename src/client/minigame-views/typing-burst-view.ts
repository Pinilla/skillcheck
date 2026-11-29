import { Container, Text } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import type { Effects } from "../../game/effects.ts";
import type { TypingBurstLayout, TypingBurstState } from "../../game/minigames/typing-burst.ts";
import { PALETTE } from "../palette.ts";
import { drawArenaPanel } from "./arena-shapes.ts";
import { createHud } from "./hud.ts";
import { createTypedText, isTypoFlashing } from "./typed-text.ts";

export type TypingBurstView = {
  view: Container;
  render(state: TypingBurstState): void;
};

const WORD_Y = 250;
const UPCOMING_Y = 320;
const UPCOMING_COUNT = 3;
const BLIND_ALPHA = 0.12;

export function createTypingBurstView(
  layout: TypingBurstLayout,
  effects: Effects,
): TypingBurstView {
  const view = new Container();
  const hud = createHud();
  const word = createTypedText(56);
  const upcoming = upcomingText();
  const blind = effects.has("blind");
  word.view.position.set(ARENA.width / 2, WORD_Y);
  upcoming.position.set(ARENA.width / 2, UPCOMING_Y);
  upcoming.alpha = blind ? BLIND_ALPHA : 1;
  view.addChild(drawArenaPanel(), word.view, upcoming, hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(state.msLeft / state.durationMs);
      hud.showLeftText("Type the words");
      hud.showEfficiency(state.efficiency);
      hud.showCenterText(state.phase === "ready" ? "Ready..." : "");
      const shown = layout.shownWords[state.wordIndex] ?? "";
      const actual = layout.words[state.wordIndex] ?? "";
      word.show({
        typed: actual.slice(0, state.typedInWord).toUpperCase(),
        next: shown.slice(state.typedInWord, state.typedInWord + 1).toUpperCase(),
        rest: shown.slice(state.typedInWord + 1).toUpperCase(),
        restAlpha: blind ? BLIND_ALPHA : 1,
        typoFlash: isTypoFlashing(state.msSinceLastTypo),
      });
      word.view.visible = state.phase !== "ready";
      const next = upcomingWords(layout, state.wordIndex);
      if (upcoming.text !== next) {
        upcoming.text = next;
      }
    },
  };
}

function upcomingWords(layout: TypingBurstLayout, wordIndex: number): string {
  const words: string[] = [];
  for (let offset = 1; offset <= UPCOMING_COUNT; offset++) {
    words.push(layout.shownWords[(wordIndex + offset) % layout.shownWords.length] ?? "");
  }
  return words.join("  ");
}

function upcomingText(): Text {
  const text = new Text({
    text: "",
    style: { fontFamily: "monospace", fontSize: 22, fill: PALETTE.subtitle },
  });
  text.anchor.set(0.5);
  return text;
}
