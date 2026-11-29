import { Container, Graphics, Text } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import { PALETTE } from "../palette.ts";

export type Hud = {
  view: Container;
  showTimeLeft(fraction: number): void;
  showLeftText(text: string): void;
  showCenterText(text: string): void;
  showEfficiency(efficiency: number): void;
};

const BAR = { x: 24, y: 16, width: ARENA.width - 48, height: 10 };
const LOW_TIME_FRACTION = 0.25;
const FONT_FAMILY = "monospace";

export function createHud(): Hud {
  const view = new Container();
  const bar = new Graphics();
  const leftText = hudText(16);
  const centerText = hudText(40);
  const efficiencyText = hudText(22);
  leftText.position.set(BAR.x, BAR.y + 20);
  centerText.anchor.set(0.5, 0);
  centerText.position.set(ARENA.width / 2, BAR.y + 40);
  efficiencyText.anchor.set(1, 0);
  efficiencyText.position.set(BAR.x + BAR.width, BAR.y + 18);
  view.addChild(bar, leftText, centerText, efficiencyText);
  return {
    view,
    showTimeLeft(fraction) {
      drawTimeBar(bar, fraction);
    },
    showLeftText(text) {
      replaceText(leftText, text);
    },
    showCenterText(text) {
      replaceText(centerText, text);
    },
    showEfficiency(efficiency) {
      replaceText(efficiencyText, `Efficiency ${efficiency}`);
    },
  };
}

function hudText(fontSize: number): Text {
  return new Text({
    text: "",
    style: {
      fontFamily: FONT_FAMILY,
      fontSize,
      fontWeight: "bold",
      fill: PALETTE.hudText,
      stroke: { color: PALETTE.background, width: Math.ceil(fontSize / 6), join: "round" },
    },
  });
}

function replaceText(text: Text, value: string) {
  if (text.text !== value) {
    text.text = value;
  }
}

function drawTimeBar(bar: Graphics, fraction: number) {
  const color = fraction <= LOW_TIME_FRACTION ? PALETTE.timerLow : PALETTE.timerFill;
  bar
    .clear()
    .rect(BAR.x, BAR.y, BAR.width, BAR.height)
    .fill(PALETTE.barTrack)
    .rect(BAR.x, BAR.y, BAR.width * Math.max(0, fraction), BAR.height)
    .fill(color);
}
