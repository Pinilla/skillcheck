import { Container } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import type { Effects } from "../../game/effects.ts";
import type { TypingLineLayout, TypingLineState } from "../../game/minigames/typing-line.ts";
import { drawArenaPanel } from "./arena-shapes.ts";
import { createHud } from "./hud.ts";
import { centerTypedText, createTypedText, isTypoFlashing } from "./typed-text.ts";

export type TypingLineView = {
  view: Container;
  render(state: TypingLineState): void;
};

const LINE_Y = 260;
const BLIND_FADE_AFTER_MS = 1200;
const BLIND_LETTERS_AHEAD = 3;
const FADED_ALPHA = 0.06;

export function createTypingLineView(layout: TypingLineLayout, effects: Effects): TypingLineView {
  const view = new Container();
  const hud = createHud();
  const line = createTypedText(30);
  const blind = effects.has("blind");
  line.view.position.set(ARENA.width / 2, LINE_Y);
  view.addChild(drawArenaPanel(), line.view, hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(1 - state.elapsedMs / layout.timeLimitMs);
      hud.showLeftText(`Typos ${state.typos}`);
      hud.showEfficiency(state.efficiency);
      hud.showCenterText(state.phase === "reading" ? "Start typing when ready" : "");
      const aheadCount =
        blind && state.msSinceStart > BLIND_FADE_AFTER_MS ? BLIND_LETTERS_AHEAD : 1;
      line.show({
        typed: layout.text.slice(0, state.typedCount),
        next: layout.shownText.slice(state.typedCount, state.typedCount + aheadCount),
        rest: layout.shownText.slice(state.typedCount + aheadCount),
        restAlpha: aheadCount > 1 ? FADED_ALPHA : 1,
        typoFlash: isTypoFlashing(state.msSinceLastTypo),
      });
      centerTypedText(line);
    },
  };
}
