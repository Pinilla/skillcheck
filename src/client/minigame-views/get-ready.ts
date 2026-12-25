import { Container, Graphics, Text } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import { clampToUnit, type Point } from "../../game/geometry.ts";
import { PALETTE } from "../palette.ts";
import { createPuppet, type Puppet } from "../puppet.ts";
import { playSound } from "../sound/effects.ts";
import type { SpriteName } from "../sprites.ts";

export type GetReady = {
  view: Container;
  render(sinceOpenedMs: number): void;
};

export type GetReadyOptions = {
  title: string;
  text: string;
  introMs: number;
  startWord: string;
  onCount?(): void;
};

type Backdrop = {
  view: Container;
  open(share: number): void;
};

const COUNTS = 3;
const COUNT_MS = 600;
const OPENING_MS = 550;
const DROP_IN_MS = 450;
const DROP_HEIGHT = 160;
const FOLDS = 7;
const HERO_SIZE = 190;
const HERO_FEET = { x: ARENA.width / 2 - 130, y: 485 };
const COUNT_BESIDE_HERO = { x: ARENA.width / 2 + 130, y: 390 };
const COUNT_ALONE = { x: ARENA.width / 2, y: 300 };
const COUNT_BESIDE_SCENE = { x: ARENA.width - 170, y: 300 };

export function createCurtainIntro(
  options: GetReadyOptions,
  hero: SpriteName | undefined,
): GetReady {
  const puppet = hero === undefined ? undefined : createPuppet(hero, HERO_SIZE);
  puppet?.standAt(HERO_FEET);
  const countAt = puppet === undefined ? COUNT_ALONE : COUNT_BESIDE_HERO;
  return createIntro(options, createCurtains(), countAt, puppet);
}

export function createSceneIntro(options: GetReadyOptions): GetReady {
  return createIntro(options, createTitleCard(), COUNT_BESIDE_SCENE, undefined);
}

function createIntro(
  options: GetReadyOptions,
  backdrop: Backdrop,
  countAt: Point,
  puppet: Puppet | undefined,
): GetReady {
  const view = new Container();
  const front = new Container();
  const words = new Container({
    children: [
      outlinedText(options.title, 46, PALETTE.critText, 90),
      outlinedText(options.text, 21, PALETTE.hudText, 165),
    ],
  });
  const number = outlinedText("", 120, PALETTE.title, 0);
  let shownCount: number | undefined;
  number.position.set(countAt.x, countAt.y);
  front.addChild(words, ...(puppet === undefined ? [] : [puppet.view]), number);
  view.addChild(backdrop.view, front);

  function announce(count: number, sinceOpenedMs: number) {
    if (count === shownCount) {
      return;
    }
    shownCount = count;
    number.text = count === 0 ? options.startWord : `${count}`;
    playSound(count === 0 ? "go" : "tick");
    puppet?.play(count === 0 ? "lunge" : "hop", sinceOpenedMs);
    options.onCount?.();
  }

  return {
    view,
    render(sinceOpenedMs) {
      const leftMs = options.introMs - sinceOpenedMs;
      const opening = clampToUnit(-leftMs / OPENING_MS);
      view.visible = opening < 1;
      if (!view.visible) {
        return;
      }
      if (leftMs <= COUNTS * COUNT_MS) {
        announce(Math.max(0, Math.ceil(leftMs / COUNT_MS)), sinceOpenedMs);
      }
      words.y = -DROP_HEIGHT * (1 - easeOut(clampToUnit(sinceOpenedMs / DROP_IN_MS)));
      number.scale.set(pulseOf(leftMs));
      front.alpha = 1 - opening;
      backdrop.open(easeOut(opening));
      puppet?.animate(sinceOpenedMs);
    },
  };
}

function createCurtains(): Backdrop {
  const left = drawCurtain();
  const right = drawCurtain();
  right.x = ARENA.width;
  const view = new Container({ children: [left, right] });
  return {
    view,
    open(share) {
      left.scale.x = 1 - share;
      right.scale.x = share - 1;
    },
  };
}

function createTitleCard(): Backdrop {
  const view = new Graphics()
    .roundRect(70, 46, ARENA.width - 140, 170, 18)
    .fill({ color: PALETTE.background, alpha: 0.82 })
    .stroke({ width: 5, color: PALETTE.ink });
  return {
    view,
    open(share) {
      view.alpha = 1 - share;
    },
  };
}

function drawCurtain(): Graphics {
  const width = ARENA.width / 2;
  const fold = width / FOLDS;
  const curtain = new Graphics().rect(0, 0, width, ARENA.height).fill(PALETTE.curtain);
  for (let index = 0; index < FOLDS; index++) {
    curtain.rect(index * fold, 0, fold * 0.4, ARENA.height).fill(PALETTE.curtainFold);
  }
  return curtain
    .rect(0, ARENA.height - 26, width, 12)
    .fill(PALETTE.critText)
    .rect(width - 3, 0, 3, ARENA.height)
    .fill(PALETTE.ink);
}

function outlinedText(text: string, fontSize: number, fill: number, y: number): Text {
  const view = new Text({
    text,
    style: {
      fontFamily: "monospace",
      fontSize,
      fontWeight: "bold",
      fill,
      align: "center",
      wordWrap: true,
      wordWrapWidth: ARENA.width - 200,
      stroke: { color: PALETTE.background, width: Math.ceil(fontSize / 6), join: "round" },
    },
  });
  view.anchor.set(0.5);
  view.position.set(ARENA.width / 2, y);
  return view;
}

function pulseOf(leftMs: number): number {
  const intoCount =
    leftMs > 0 ? 1 - (leftMs % COUNT_MS) / COUNT_MS : clampToUnit(-leftMs / COUNT_MS);
  return 1.35 - 0.35 * easeOut(intoCount);
}

function easeOut(share: number): number {
  return 1 - (1 - share) ** 3;
}
