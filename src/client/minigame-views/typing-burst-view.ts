import { Container, Graphics, Text } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import type { Effects } from "../../game/effects.ts";
import type { TypingBurstLayout, TypingBurstState } from "../../game/minigames/typing-burst.ts";
import { PALETTE } from "../palette.ts";
import { drawArenaPanel } from "./arena-shapes.ts";
import { createHud } from "./hud.ts";
import { createTypedText, isTypoFlashing, type TypedText } from "./typed-text.ts";

export type TypingBurstView = {
  view: Container;
  render(state: TypingBurstState): void;
};

const ROW_Y = 270;
const WORD_GAP = 36;
const UPCOMING_COUNT = 2;
const UNDERLINE_OFFSET = 34;
const SMASH_SIGNAL_MS = 700;
const BLIND_ALPHA = 0.12;

export function createTypingBurstView(
  layout: TypingBurstLayout,
  effects: Effects,
): TypingBurstView {
  const view = new Container();
  const hud = createHud();
  const row = new Container();
  const current = createTypedText(48, PALETTE.currentWord);
  const upcoming = upcomingText();
  const underline = new Graphics();
  const blind = effects.has("blind");
  upcoming.alpha = blind ? BLIND_ALPHA : 1;
  row.addChild(underline, current.view, upcoming);
  row.position.set(ARENA.width / 2, ROW_Y);
  view.addChild(drawArenaPanel(), row, hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(state.msLeft / state.durationMs);
      hud.showLeftText("Type the white word first");
      hud.showEfficiency(state.efficiency);
      hud.showCenterText(signalText(state));
      showCurrentWord(current, layout, state, blind);
      replaceText(upcoming, upcomingWords(layout, state.wordIndex));
      layOutRow(row, current, upcoming, underline);
    },
  };
}

function signalText(state: TypingBurstState): string {
  if (state.phase === "ready") {
    return "Ready...";
  }
  const smashingForMs = state.durationMs - state.msLeft;
  return state.phase === "smashing" && smashingForMs < SMASH_SIGNAL_MS ? "SMASH!" : "";
}

function showCurrentWord(
  current: TypedText,
  layout: TypingBurstLayout,
  state: TypingBurstState,
  blind: boolean,
) {
  const shown = layout.shownWords[state.wordIndex] ?? "";
  const actual = layout.words[state.wordIndex] ?? "";
  const restStart = state.typedInWord + (state.phase === "smashing" ? 1 : 0);
  current.show({
    typed: actual.slice(0, state.typedInWord).toUpperCase(),
    next: shown.slice(state.typedInWord, restStart).toUpperCase(),
    rest: shown.slice(restStart).toUpperCase(),
    restAlpha: blind ? BLIND_ALPHA : 1,
    typoFlash: isTypoFlashing(state.msSinceLastTypo),
  });
}

function layOutRow(row: Container, current: TypedText, upcoming: Text, underline: Graphics) {
  const currentWidth = current.width();
  upcoming.x = currentWidth + WORD_GAP;
  underline.clear().rect(0, UNDERLINE_OFFSET, currentWidth, 4).fill(PALETTE.currentWord);
  row.pivot.x = (currentWidth + WORD_GAP + upcoming.width) / 2;
}

function upcomingWords(layout: TypingBurstLayout, wordIndex: number): string {
  const words: string[] = [];
  for (let offset = 1; offset <= UPCOMING_COUNT; offset++) {
    words.push(layout.shownWords[(wordIndex + offset) % layout.shownWords.length] ?? "");
  }
  return words.join("  ").toUpperCase();
}

function upcomingText(): Text {
  const text = new Text({
    text: "",
    style: { fontFamily: "monospace", fontSize: 30, fontWeight: "bold", fill: PALETTE.subtitle },
  });
  text.anchor.set(0, 0.5);
  return text;
}

function replaceText(text: Text, value: string) {
  if (text.text !== value) {
    text.text = value;
  }
}
