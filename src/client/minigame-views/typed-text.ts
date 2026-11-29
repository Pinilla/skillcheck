import { Container, Text } from "pixi.js";
import { PALETTE } from "../palette.ts";

export type TypedText = {
  view: Container;
  show(parts: TypedTextParts): void;
};

export type TypedTextParts = {
  typed: string;
  next: string;
  rest: string;
  restAlpha: number;
  typoFlash: boolean;
};

const FONT_FAMILY = "monospace";
export const TYPO_FLASH_MS = 220;

export function createTypedText(fontSize: number): TypedText {
  const view = new Container();
  const typed = letters(fontSize, PALETTE.typedText);
  const next = letters(fontSize, PALETTE.nextLetter);
  const rest = letters(fontSize, PALETTE.untypedText);
  view.addChild(typed, next, rest);
  return {
    view,
    show(parts) {
      replaceText(typed, parts.typed);
      replaceText(next, parts.next.replaceAll(" ", "_"));
      replaceText(rest, parts.rest);
      next.style.fill = parts.typoFlash ? PALETTE.typoFlash : PALETTE.nextLetter;
      rest.alpha = parts.restAlpha;
      next.x = typed.width;
      rest.x = typed.width + next.width;
      view.pivot.x = (typed.width + next.width + rest.width) / 2;
    },
  };
}

export function isTypoFlashing(msSinceLastTypo: number | undefined): boolean {
  return msSinceLastTypo !== undefined && msSinceLastTypo < TYPO_FLASH_MS;
}

function letters(fontSize: number, fill: number): Text {
  const text = new Text({
    text: "",
    style: {
      fontFamily: FONT_FAMILY,
      fontSize,
      fontWeight: "bold",
      fill,
      stroke: { color: PALETTE.background, width: Math.ceil(fontSize / 8), join: "round" },
    },
  });
  text.anchor.set(0, 0.5);
  return text;
}

function replaceText(text: Text, value: string) {
  if (text.text !== value) {
    text.text = value;
  }
}
