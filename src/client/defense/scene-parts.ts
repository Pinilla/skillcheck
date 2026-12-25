import { Container, Graphics, Text } from "pixi.js";
import type { ClassId } from "../../game/abilities.ts";
import { ARENA } from "../../game/arena.ts";
import type { DefenseSetup, MovesByDefender, Verdict } from "../../game/defenses/defense.ts";
import type { Point } from "../../game/geometry.ts";
import { PALETTE } from "../palette.ts";
import { createPuppet, type Puppet } from "../puppet.ts";
import { spriteOf } from "../sprites.ts";

export type Cast = {
  myId: string | undefined;
  classOf(defenderId: string): ClassId;
  nameOf(defenderId: string): string;
};

export type DefenseFrame = {
  nowMs: number;
  clockMs: number;
  moves: MovesByDefender;
  verdicts: readonly Verdict[];
};

export type DefenseScene = {
  view: Container;
  render(frame: DefenseFrame): void;
  placeOf(verdict: Verdict): Point;
  hop(clockMs: number): void;
  react(verdict: Verdict, clockMs: number): void;
};

export type Defenders = {
  view: Container;
  stand(defenderId: string, at: Point, raised?: number): void;
  headOf(defenderId: string): Point;
  hop(clockMs: number): void;
  react(verdict: Verdict, clockMs: number): void;
  animate(clockMs: number): void;
};

export type Label = {
  view: Text;
  show(text: string, at: Point): void;
  hide(): void;
};

type Defender = { view: Container; puppet: Puppet; tag: Text };

export const DRAGON_FEET = { x: ARENA.width / 2, y: 272 };

const DRAGON_SIZE = 250;

export function dragonColor(setup: DefenseSetup): number {
  return setup.fierce ? PALETTE.enragedHide : PALETTE.dragonSkin;
}

export function drawCave(): Container {
  return spriteOf("cave", ARENA.width, ARENA.height);
}

export function createWatchingDragon(setup: DefenseSetup): Puppet {
  const dragon = createPuppet(setup.fierce ? "enraged-dragon" : "dragon", DRAGON_SIZE);
  dragon.standAt(DRAGON_FEET);
  dragon.setRestless(setup.fierce);
  return dragon;
}

export function createDefenders(setup: DefenseSetup, cast: Cast, size: number): Defenders {
  const view = new Container();
  const defenders = new Map<string, Defender>(
    setup.defenderIds.map((id) => [id, createDefender(id, cast, size)]),
  );
  for (const defender of defenders.values()) {
    view.addChild(defender.view);
  }
  return {
    view,
    stand(id, at, raised = 0) {
      const defender = defenders.get(id);
      defender?.view.position.set(at.x, at.y);
      defender?.puppet.floatAbove(raised);
    },
    headOf(id) {
      const at = defenders.get(id)?.view.position;
      return { x: at?.x ?? ARENA.width / 2, y: (at?.y ?? ARENA.height / 2) - size };
    },
    hop(clockMs) {
      for (const { puppet } of defenders.values()) {
        puppet.play("hop", clockMs);
      }
    },
    react(verdict, clockMs) {
      if (verdict.tone === "hit") {
        defenders.get(verdict.defenderId)?.puppet.play("flinch", clockMs);
      }
    },
    animate(clockMs) {
      for (const { puppet } of defenders.values()) {
        puppet.animate(clockMs);
      }
    },
  };
}

export function createLabel(fontSize: number, color: number): Label {
  const view = new Text({
    text: "",
    style: {
      fontFamily: "monospace",
      fontSize,
      fontWeight: "bold",
      fill: color,
      stroke: { color: PALETTE.background, width: Math.ceil(fontSize / 5), join: "round" },
    },
  });
  view.anchor.set(0.5);
  view.visible = false;
  return {
    view,
    show(text, at) {
      view.visible = true;
      view.position.set(at.x, at.y);
      if (view.text !== text) {
        view.text = text;
      }
    },
    hide() {
      view.visible = false;
    },
  };
}

export function drawThickCurve(
  graphics: Graphics,
  start: Point,
  bend: Point,
  end: Point,
  width: number,
  color: number,
) {
  for (const stroke of [
    { width: width + 10, color: PALETTE.ink },
    { width, color },
  ]) {
    graphics
      .moveTo(start.x, start.y)
      .quadraticCurveTo(bend.x, bend.y, end.x, end.y)
      .stroke({ ...stroke, cap: "round", join: "round" });
  }
}

function createDefender(id: string, cast: Cast, size: number): Defender {
  const view = new Container();
  const puppet = createPuppet(cast.classOf(id), size);
  const mine = id === cast.myId;
  const tag = nameTag(mine ? "You" : cast.nameOf(id), mine);
  view.addChild(puppet.view, tag);
  return { view, puppet, tag };
}

function nameTag(text: string, mine: boolean): Text {
  const tag = new Text({
    text,
    style: {
      fontFamily: "monospace",
      fontSize: 16,
      fontWeight: "bold",
      fill: mine ? PALETTE.activeRing : PALETTE.hudText,
      stroke: { color: PALETTE.background, width: 4, join: "round" },
    },
  });
  tag.anchor.set(0.5, 0);
  tag.y = 4;
  return tag;
}
