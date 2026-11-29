import { Container, Graphics, Text } from "pixi.js";
import type { Effects } from "../../game/effects.ts";
import {
  ALLY_POSITION,
  type TypingDefenseLayout,
  type TypingDefenseState,
} from "../../game/minigames/typing-defense.ts";
import { PALETTE } from "../palette.ts";
import { drawArenaPanel } from "./arena-shapes.ts";
import { createHud } from "./hud.ts";
import { centerTypedText, createTypedText, isTypoFlashing, type TypedText } from "./typed-text.ts";

export type TypingDefenseView = {
  view: Container;
  render(state: TypingDefenseState): void;
};

const BLIND_VISIBLE_BELOW_X = 520;
const ALLY_RADIUS = 30;

export function createTypingDefenseView(
  layout: TypingDefenseLayout,
  effects: Effects,
): TypingDefenseView {
  const view = new Container();
  const hud = createHud();
  const words = layout.words.map(() => createTypedText(26));
  const blind = effects.has("blind");
  view.addChild(drawArenaPanel(), drawAlly(), ...words.map((word) => word.view), hud.view);
  return {
    view,
    render(state) {
      const resolved = state.words.filter(
        (word) => word.status === "blocked" || word.status === "through",
      );
      hud.showTimeLeft(1 - resolved.length / state.words.length);
      hud.showLeftText(blind ? "Blind: words show up late" : "Type the words before they land");
      hud.showEfficiency(state.efficiency);
      hud.showCenterText("");
      words.forEach((word, index) => showWord(word, index, layout, state, blind));
    },
  };
}

function showWord(
  word: TypedText,
  index: number,
  layout: TypingDefenseLayout,
  state: TypingDefenseState,
  blind: boolean,
) {
  const wordState = state.words[index];
  const incoming = layout.words[index];
  if (wordState === undefined || incoming === undefined) {
    return;
  }
  const flying = wordState.status === "flying";
  word.view.visible = flying && (!blind || wordState.position.x < BLIND_VISIBLE_BELOW_X);
  if (!word.view.visible) {
    return;
  }
  const locked = state.lockedIndex === index;
  word.view.position.set(wordState.position.x, wordState.position.y);
  word.show({
    typed: incoming.text.slice(0, wordState.typed),
    next: locked ? incoming.shownText.slice(wordState.typed, wordState.typed + 1) : "",
    rest: incoming.shownText.slice(locked ? wordState.typed + 1 : wordState.typed),
    restAlpha: 1,
    typoFlash: locked && isTypoFlashing(state.msSinceLastTypo),
  });
  centerTypedText(word);
}

function drawAlly(): Container {
  const ally = new Container();
  const body = new Graphics()
    .circle(ALLY_POSITION.x, ALLY_POSITION.y, ALLY_RADIUS)
    .fill(PALETTE.ally)
    .stroke({ width: 3, color: PALETTE.background });
  const label = new Text({
    text: "ALLY",
    style: { fontFamily: "monospace", fontSize: 14, fontWeight: "bold", fill: PALETTE.hudText },
  });
  label.anchor.set(0.5, 0);
  label.position.set(ALLY_POSITION.x, ALLY_POSITION.y + ALLY_RADIUS + 6);
  ally.addChild(body, label);
  return ally;
}
