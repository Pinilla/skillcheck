import { Container, Text } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import type { Point } from "../../game/geometry.ts";
import type { ScoringEvent, ScoringTone } from "../../game/minigames/minigame.ts";
import { PALETTE } from "../palette.ts";

export type FloatingText = {
  view: Container;
  showNewEvents(events: readonly ScoringEvent[], nowMs: number): void;
  announce(text: string, nowMs: number): void;
  animate(nowMs: number): void;
};

type Floater = {
  text: Text;
  bornMs: number;
  startY: number;
};

const LIFETIME_MS = 1300;
const FADE_MS = 500;
const RISE = 40;
const STAGGER_MS = 260;
const STACK_GAP = 44;
const DEFAULT_POSITION: Point = { x: ARENA.width / 2, y: ARENA.height / 2 };
const EDGE_MARGIN = 16;
const FONT_FAMILY = "monospace";

const TONE_COLORS: Record<ScoringTone, number> = {
  gain: PALETTE.gainText,
  loss: PALETTE.lossText,
  neutral: PALETTE.hudText,
};

export function createFloatingText(): FloatingText {
  const view = new Container();
  const floaters: Floater[] = [];
  let shownCount = 0;
  let lastBatchEndsMs = 0;

  function spawn(text: Text, at: Point, bornMs: number, stackIndex: number) {
    text.anchor.set(0.5);
    text.position.set(keepInsideArena(at.x, text.width), at.y - stackIndex * STACK_GAP);
    text.visible = false;
    view.addChild(text);
    floaters.push({ text, bornMs, startY: text.y });
  }

  return {
    view,
    showNewEvents(events, nowMs) {
      events.slice(shownCount).forEach((event, index) => {
        const bornMs = nowMs + index * STAGGER_MS;
        spawn(scoringText(event), event.at ?? DEFAULT_POSITION, bornMs, index);
        lastBatchEndsMs = bornMs;
      });
      shownCount = events.length;
    },
    announce(text, nowMs) {
      spawn(bigText(text), DEFAULT_POSITION, Math.max(nowMs, lastBatchEndsMs + STAGGER_MS), 0);
    },
    animate(nowMs) {
      for (const floater of [...floaters]) {
        const ageMs = nowMs - floater.bornMs;
        if (ageMs > LIFETIME_MS) {
          floaters.splice(floaters.indexOf(floater), 1);
          floater.text.destroy();
          continue;
        }
        placeFloater(floater, ageMs);
      }
    },
  };
}

function placeFloater(floater: Floater, ageMs: number) {
  floater.text.visible = ageMs >= 0;
  if (ageMs < 0) {
    return;
  }
  const progress = ageMs / LIFETIME_MS;
  floater.text.y = floater.startY - RISE * progress;
  floater.text.alpha = Math.min(1, (LIFETIME_MS - ageMs) / FADE_MS);
}

function scoringText(event: ScoringEvent): Text {
  return outlinedText(event.text, 26, TONE_COLORS[event.tone]);
}

function bigText(text: string): Text {
  return outlinedText(text, 64, PALETTE.critText);
}

function outlinedText(text: string, fontSize: number, fill: number): Text {
  return new Text({
    text,
    style: {
      fontFamily: FONT_FAMILY,
      fontSize,
      fontWeight: "bold",
      fill,
      stroke: { color: PALETTE.background, width: Math.ceil(fontSize / 6), join: "round" },
    },
  });
}

function keepInsideArena(x: number, textWidth: number): number {
  const halfWidth = textWidth / 2 + EDGE_MARGIN;
  return Math.min(ARENA.width - halfWidth, Math.max(halfWidth, x));
}
