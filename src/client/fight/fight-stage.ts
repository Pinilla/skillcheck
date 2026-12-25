import { Container, Graphics, Text } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import {
  DRAGON_ID,
  type Fighter,
  type FightEvent,
  type FightState,
} from "../../game/fight/state.ts";
import type { Point } from "../../game/geometry.ts";
import type { ScoringEvent } from "../../game/minigames/minigame.ts";
import { createFloatingText } from "../minigame-views/floating-text.ts";
import { PALETTE } from "../palette.ts";
import { createPuppet, type Puppet } from "../puppet.ts";
import { spriteOf } from "../sprites.ts";

export type FightStage = {
  view: Container;
  render(fight: FightState): void;
  react(event: FightEvent, nowMs: number): void;
  animate(nowMs: number): void;
};

type FighterFigure = {
  view: Container;
  puppet: Puppet;
  at: Point;
  render(fighter: Fighter, active: boolean): void;
};

const DRAGON_PLACE = { x: 700, y: 478 };
const DRAGON_SIZE = 400;
const FIGHTER_SIZE = 126;
const FIGHTER_PLACES: readonly Point[] = [
  { x: 385, y: 300 },
  { x: 215, y: 300 },
  { x: 290, y: 488 },
  { x: 105, y: 488 },
];
const BAR = { width: 96, height: 9, gap: 7 };
const POPUP_LIFT = 0.8;
const MARKER_BOB_MS = 700;

export function createFightStage(): FightStage {
  const view = new Container();
  const actors = new Container();
  const dragon = createPuppet("dragon", DRAGON_SIZE);
  const marker = drawTurnMarker();
  const floatingText = createFloatingText();
  const popups: ScoringEvent[] = [];
  const figures = new Map<string, FighterFigure>();
  let activeId: string | undefined;

  dragon.faceLeft();
  dragon.standAt(DRAGON_PLACE);
  marker.visible = false;
  actors.addChild(dragon.view);
  view.addChild(
    spriteOf("cave", ARENA.width, ARENA.height),
    drawFrame(),
    actors,
    marker,
    floatingText.view,
  );

  function figureOf(fighter: Fighter): FighterFigure {
    const existing = figures.get(fighter.id);
    if (existing !== undefined) {
      return existing;
    }
    const at = FIGHTER_PLACES[figures.size % FIGHTER_PLACES.length] ?? { x: 0, y: 0 };
    const created = createFighterFigure(fighter, at);
    figures.set(fighter.id, created);
    actors.addChild(created.view);
    actors.children.sort((one, other) => one.y - other.y);
    return created;
  }

  function puppetOf(id: string): Puppet | undefined {
    return id === DRAGON_ID ? dragon : figures.get(id)?.puppet;
  }

  function popupPoint(id: string): Point {
    const at = id === DRAGON_ID ? DRAGON_PLACE : figures.get(id)?.at;
    const size = id === DRAGON_ID ? DRAGON_SIZE : FIGHTER_SIZE;
    return { x: at?.x ?? ARENA.width / 2, y: (at?.y ?? ARENA.height / 2) - size * POPUP_LIFT };
  }

  return {
    view,
    render(fight) {
      activeId = fight.activeId;
      dragon.dressAs(fight.dragon.enraged ? "enraged-dragon" : "dragon");
      dragon.setRestless(fight.dragon.enraged && fight.outcome === undefined);
      dragon.setFallen(fight.outcome === "won");
      for (const fighter of fight.fighters) {
        figureOf(fighter).render(fighter, fighter.id === activeId);
      }
    },
    react(event, nowMs) {
      for (const { who, how } of event.motions) {
        puppetOf(who)?.play(how, nowMs);
      }
      if (event.popup !== undefined && event.at !== undefined) {
        popups.push({
          atMs: nowMs,
          text: event.popup,
          tone: event.tone,
          at: popupPoint(event.at),
        });
        floatingText.showNewEvents(popups, nowMs);
      }
    },
    animate(nowMs) {
      dragon.animate(nowMs);
      for (const { puppet } of figures.values()) {
        puppet.animate(nowMs);
      }
      const active = activeId === undefined ? undefined : figures.get(activeId);
      marker.visible = active !== undefined;
      if (active !== undefined) {
        const bob = Math.sin((nowMs / MARKER_BOB_MS) * Math.PI * 2) * 5;
        marker.position.set(active.at.x, active.at.y - FIGHTER_SIZE - 16 + bob);
      }
      floatingText.animate(nowMs);
    },
  };
}

function createFighterFigure(fighter: Fighter, at: Point): FighterFigure {
  const view = new Container();
  const puppet = createPuppet(fighter.classId, FIGHTER_SIZE);
  const badges = new Graphics();
  const name = nameTag(fighter.name);
  view.position.set(at.x, at.y);
  name.position.set(0, BAR.gap + BAR.height + 2);
  view.addChild(puppet.view, badges, name);
  return {
    view,
    puppet,
    at,
    render(current, active) {
      puppet.setFallen(current.downed);
      name.style.fill = active ? PALETTE.activeRing : PALETTE.hudText;
      badges.clear();
      drawHealth(badges, current);
      drawShield(badges, current);
    },
  };
}

function drawHealth(badges: Graphics, fighter: Fighter) {
  const share = fighter.health / fighter.maxHealth;
  badges
    .roundRect(-BAR.width / 2 - 2, BAR.gap - 2, BAR.width + 4, BAR.height + 4, 5)
    .fill(PALETTE.background)
    .roundRect(-BAR.width / 2, BAR.gap, BAR.width * share, BAR.height, 4)
    .fill(share > 0.3 ? PALETTE.healthFill : PALETTE.timerLow);
}

function drawShield(badges: Graphics, fighter: Fighter) {
  if (fighter.shield === 0 && fighter.block === 0) {
    return;
  }
  badges
    .ellipse(0, -FIGHTER_SIZE / 2, FIGHTER_SIZE * 0.5, FIGHTER_SIZE * 0.56)
    .stroke({ width: 5, color: PALETTE.shieldRing, alpha: 0.85 });
}

function nameTag(text: string): Text {
  const tag = new Text({
    text,
    style: {
      fontFamily: "monospace",
      fontSize: 15,
      fontWeight: "bold",
      fill: PALETTE.hudText,
      stroke: { color: PALETTE.background, width: 4, join: "round" },
    },
  });
  tag.anchor.set(0.5, 0);
  return tag;
}

function drawTurnMarker(): Graphics {
  return new Graphics()
    .poly([-14, -20, 14, -20, 0, 0])
    .fill(PALETTE.activeRing)
    .stroke({ width: 4, color: PALETTE.background, join: "round" });
}

function drawFrame(): Graphics {
  return new Graphics()
    .rect(0, 0, ARENA.width, ARENA.height)
    .stroke({ width: 4, color: PALETTE.panelEdge });
}
