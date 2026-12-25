import { Container, Graphics, Text, type Sprite } from "pixi.js";
import type { Effects } from "../../game/effects.ts";
import {
  holeCenter,
  type HoleKey,
  type PopKind,
  type PopState,
  type WhackLayout,
  type WhackState,
} from "../../game/minigames/whack.ts";
import { PALETTE } from "../palette.ts";
import { spriteOf, type SpriteName } from "../sprites.ts";
import { drawArenaPanel } from "./arena-shapes.ts";
import { createHud } from "./hud.ts";

export type WhackView = {
  view: Container;
  render(state: WhackState): void;
};

type Hole = {
  view: Container;
  show(pop: PopState | undefined, kind: PopKind | undefined, msSinceWhack?: number): void;
};

const BOOTH = { x: 190, y: 92, width: 580, height: 432 };
const STRIPE_WIDTH = 29;
const AWNING_HEIGHT = 18;
const HOLE_WIDTH = 62;
const HOLE_HEIGHT = 20;
const POP_SIZE = 92;
const FEET_Y = HOLE_HEIGHT + 8;
const RISE_MS = 90;
const SQUASH_MS = 160;
const SQUASHED_HEIGHT = 0.35;
const WHACK_FLASH_MS = 120;
const BLIND_VISIBLE_MS = 350;

const POP_SPRITES: Record<PopKind, SpriteName> = {
  mole: "mole",
  helmet: "helmet-mole",
  bomb: "bomb",
  bunny: "bunny",
};
const POP_KINDS = Object.keys(POP_SPRITES) as PopKind[];

export function createWhackView(layout: WhackLayout, effects: Effects): WhackView {
  const view = new Container();
  const hud = createHud();
  const blind = effects.has("blind");
  const hint = whackHint(effects.has("confused"), blind);
  const holes = layout.holeKeys.map((key, hole) => createHole(hole, key));
  view.addChild(drawArenaPanel(), drawBooth(), ...holes.map((hole) => hole.view), hud.view);
  return {
    view,
    render(state) {
      hud.showTimeLeft(1 - state.msSinceStart / layout.endMs);
      hud.showLeftText(hint);
      hud.showEfficiency(state.efficiency);
      holes.forEach((hole, index) => {
        const popIndex = visiblePopIn(index, state, blind);
        const pop = popIndex === undefined ? undefined : layout.pops[popIndex];
        const popState = popIndex === undefined ? undefined : state.pops[popIndex];
        hole.show(popState, pop?.kind, state.msSinceWhackByHole[index]);
      });
    },
  };
}

function whackHint(confused: boolean, blind: boolean): string {
  if (confused) {
    return "Confused: upside down";
  }
  return blind ? "Blind: they duck into the dark" : "Numpad or QWE ASD ZXC";
}

function visiblePopIn(hole: number, state: WhackState, blind: boolean): number | undefined {
  const index = state.layout.pops.findIndex((pop, popIndex) => {
    const popState = state.pops[popIndex];
    return pop.hole === hole && popState !== undefined && isVisible(popState, blind);
  });
  return index < 0 ? undefined : index;
}

function isVisible(pop: PopState, blind: boolean): boolean {
  switch (pop.status) {
    case "up":
      return !blind || pop.msSinceRise < BLIND_VISIBLE_MS;
    case "whacked":
      return (pop.msSinceEnd ?? Infinity) < SQUASH_MS;
    case "waiting":
    case "gone":
      return false;
  }
}

function createHole(hole: number, key: HoleKey): Hole {
  const center = holeCenter(hole);
  const view = new Container();
  const flash = drawFlash();
  const sprites = new Map(POP_KINDS.map((kind) => [kind, popSprite(kind)]));
  view.position.set(center.x, center.y);
  const opening = drawOpening();
  const risen = new Container({ children: [...sprites.values()] });
  risen.mask = opening;
  view.addChild(drawHole(), flash, opening, risen, keyLabel(key));
  return {
    view,
    show(pop, kind, msSinceWhack) {
      flash.visible = msSinceWhack !== undefined && msSinceWhack < WHACK_FLASH_MS;
      const shownKind = pop?.helmetOff ? "mole" : kind;
      for (const [spriteKind, sprite] of sprites) {
        sprite.visible = pop !== undefined && spriteKind === shownKind;
      }
      const shown = shownKind === undefined ? undefined : sprites.get(shownKind);
      if (pop !== undefined && shown !== undefined) {
        shown.height = POP_SIZE * (pop.status === "whacked" ? SQUASHED_HEIGHT : 1);
        shown.y = FEET_Y + POP_SIZE * (1 - risenShare(pop));
      }
    },
  };
}

function risenShare(pop: PopState): number {
  return Math.min(1, pop.msSinceRise / RISE_MS);
}

function drawOpening(): Graphics {
  return new Graphics()
    .rect(-HOLE_WIDTH, -POP_SIZE, HOLE_WIDTH * 2, POP_SIZE)
    .ellipse(0, 0, HOLE_WIDTH - 2, HOLE_HEIGHT - 2)
    .fill(PALETTE.moleHole);
}

function popSprite(kind: PopKind): Sprite {
  const sprite = spriteOf(POP_SPRITES[kind], POP_SIZE, POP_SIZE);
  sprite.anchor.set(0.5, 1);
  sprite.position.set(0, FEET_Y);
  sprite.visible = false;
  return sprite;
}

function drawHole(): Graphics {
  return new Graphics()
    .ellipse(0, 0, HOLE_WIDTH, HOLE_HEIGHT)
    .fill(PALETTE.moleHole)
    .stroke({ width: 4, color: PALETTE.moleHoleEdge });
}

function drawFlash(): Graphics {
  const flash = new Graphics()
    .ellipse(0, 0, HOLE_WIDTH + 6, HOLE_HEIGHT + 5)
    .stroke({ width: 5, color: PALETTE.hitLine });
  flash.visible = false;
  return flash;
}

function keyLabel(key: HoleKey): Text {
  const label = new Text({
    text: `${key.digit} ${key.letter.toUpperCase()}`,
    style: { fontFamily: "monospace", fontSize: 18, fontWeight: "bold", fill: PALETTE.hudText },
  });
  label.anchor.set(0.5, 0);
  label.position.set(0, HOLE_HEIGHT + 6);
  return label;
}

function drawBooth(): Graphics {
  const booth = new Graphics()
    .rect(BOOTH.x, BOOTH.y, BOOTH.width, BOOTH.height)
    .fill(PALETTE.boothWood)
    .stroke({ width: 4, color: PALETTE.boothEdge });
  for (let stripe = 0; stripe * STRIPE_WIDTH < BOOTH.width; stripe++) {
    booth
      .rect(BOOTH.x + stripe * STRIPE_WIDTH, BOOTH.y - AWNING_HEIGHT, STRIPE_WIDTH, AWNING_HEIGHT)
      .fill(stripe % 2 === 0 ? PALETTE.awningRed : PALETTE.awningWhite);
  }
  return booth;
}
