import { Container, Graphics, type Sprite } from "pixi.js";
import type { ClassId } from "../../game/abilities.ts";
import {
  BOARD_SIZE,
  DRAGON_SIZE,
  biteReach,
  tailZone,
  type Facing,
} from "../../game/fight/board.ts";
import { flameCover, flameExposure, type FlameExposure } from "../../game/fight/hazards.ts";
import type { DragonState, Fighter, FightState, Imp } from "../../game/fight/state.ts";
import type { Point } from "../../game/geometry.ts";
import type { ScoringEvent, ScoringTone } from "../../game/minigames/minigame.ts";
import { createFloatingText } from "../minigame-views/floating-text.ts";
import { PALETTE } from "../palette.ts";
import { spriteOf } from "../sprites.ts";
import {
  BOARD_ORIGIN,
  BOARD_PIXELS,
  TILE,
  tileAt,
  tileCenter,
  tileCorner,
} from "./board-geometry.ts";

export type BoardHighlights = {
  walkable: ReadonlyMap<string, number>;
};

export type FightBoard = {
  view: Container;
  render(fight: FightState, highlights: BoardHighlights): void;
  tileAt(point: Point): Point | undefined;
  popup(text: string, tile: Point, tone: ScoringTone, nowMs: number): void;
  animate(nowMs: number): void;
};

const ZONE_ALPHA = 0.28;
const FLAME_ALPHA = 0.55;
const COVER_ALPHA = 0.6;
const WALKABLE_ALPHA = 0.4;
const GRID_ALPHA = 0.18;
const IMP_SIZE = 30;
const RUBBLE_SIZE = 38;
const FIGHTER_SIZE = 42;
const FIGHTER_RADIUS = 14;
const FEET_OFFSET = 14;
const BASE_OFFSET = 10;
const BASE_WIDTH = 15;
const BASE_HEIGHT = 6;
const DOWNED_ALPHA = 0.6;

const CLASS_COLORS: Record<ClassId, number> = {
  troll: PALETTE.troll,
  carnie: PALETTE.carnie,
  surgeon: PALETTE.surgeon,
  gunslinger: PALETTE.gunslinger,
  bard: PALETTE.bard,
};

export function createFightBoard(): FightBoard {
  const view = new Container();
  const pieces = new Container();
  const floatingText = createFloatingText();
  const popups: ScoringEvent[] = [];
  view.addChild(drawFloor(), pieces, floatingText.view);
  return {
    view,
    render(fight, highlights) {
      for (const child of pieces.removeChildren()) {
        child.destroy({ children: true });
      }
      pieces.addChild(
        drawZones(fight.dragon),
        drawWalkable(highlights.walkable),
        drawHazards(fight),
        drawRubble(fight.rubble),
        drawDragon(fight.dragon),
        ...fight.imps.map(drawImp),
        ...fight.fighters.map((fighter) =>
          drawFighter(fighter, fighter.id === fight.activeId, flameExposure(fight, fighter)),
        ),
      );
    },
    tileAt,
    popup(text, tile, tone, nowMs) {
      popups.push({ atMs: nowMs, text, tone, at: tileCenter(tile) });
      floatingText.showNewEvents(popups, nowMs);
    },
    animate: (nowMs) => floatingText.animate(nowMs),
  };
}

function drawFloor(): Container {
  const stone = spriteOf("floor", BOARD_PIXELS, BOARD_PIXELS);
  stone.position.set(BOARD_ORIGIN.x, BOARD_ORIGIN.y);
  return new Container({ children: [stone, drawGrid()] });
}

function drawGrid(): Graphics {
  const grid = new Graphics();
  for (let line = 1; line < BOARD_SIZE; line++) {
    const offset = line * TILE;
    grid
      .moveTo(BOARD_ORIGIN.x + offset, BOARD_ORIGIN.y)
      .lineTo(BOARD_ORIGIN.x + offset, BOARD_ORIGIN.y + BOARD_PIXELS)
      .moveTo(BOARD_ORIGIN.x, BOARD_ORIGIN.y + offset)
      .lineTo(BOARD_ORIGIN.x + BOARD_PIXELS, BOARD_ORIGIN.y + offset);
  }
  return grid
    .stroke({ width: 1, color: PALETTE.title, alpha: GRID_ALPHA })
    .rect(BOARD_ORIGIN.x, BOARD_ORIGIN.y, BOARD_PIXELS, BOARD_PIXELS)
    .stroke({ width: 4, color: PALETTE.panelEdge });
}

function centeredSprite(sprite: Sprite, center: Point): Sprite {
  sprite.anchor.set(0.5);
  sprite.position.set(center.x, center.y);
  return sprite;
}

function drawZones(dragon: DragonState): Graphics {
  const zones = new Graphics();
  fillTiles(zones, biteReach(dragon.corner, dragon.facing), PALETTE.biteZone, ZONE_ALPHA);
  fillTiles(zones, tailZone(dragon.corner, dragon.facing), PALETTE.tailZone, ZONE_ALPHA);
  return zones;
}

function drawHazards(fight: FightState): Graphics {
  const { burning, covered } = flameCover(fight);
  const hazards = fillTiles(new Graphics(), burning, PALETTE.flameMark, FLAME_ALPHA);
  for (const tile of burning) {
    const corner = tileCorner(tile);
    hazards
      .rect(corner.x + 3, corner.y + 3, TILE - 6, TILE - 6)
      .stroke({ width: 2, color: PALETTE.flameMark });
  }
  fillTiles(hazards, covered, PALETTE.coverShadow, COVER_ALPHA);
  for (const tile of covered) {
    const corner = tileCorner(tile);
    hazards
      .rect(corner.x + 3, corner.y + 3, TILE - 6, TILE - 6)
      .stroke({ width: 2, color: PALETTE.coverEdge, alpha: 0.7 });
  }
  for (const tile of fight.debris) {
    const corner = tileCorner(tile);
    hazards
      .rect(corner.x + 2, corner.y + 2, TILE - 4, TILE - 4)
      .stroke({ width: 3, color: PALETTE.debrisMark })
      .moveTo(corner.x + 6, corner.y + 8)
      .lineTo(corner.x + 18, corner.y + 20)
      .lineTo(corner.x + 12, corner.y + 26)
      .lineTo(corner.x + 30, corner.y + 34)
      .moveTo(corner.x + 18, corner.y + 20)
      .lineTo(corner.x + 32, corner.y + 10)
      .stroke({ width: 3, color: PALETTE.debrisMark });
  }
  return hazards;
}

function drawRubble(rubble: readonly Point[]): Container {
  return new Container({
    children: rubble.map((tile) =>
      centeredSprite(spriteOf("rubble", RUBBLE_SIZE, RUBBLE_SIZE), tileCenter(tile)),
    ),
  });
}

function drawImp(imp: Imp): Container {
  const center = tileCenter(imp.tile);
  const body = centeredSprite(spriteOf("imp", IMP_SIZE, IMP_SIZE), {
    x: center.x,
    y: center.y - 3,
  });
  const width = TILE - 12;
  const top = center.y + IMP_SIZE / 2;
  const health = new Graphics()
    .rect(center.x - width / 2, top, width, 3)
    .fill(PALETTE.healthBack)
    .rect(center.x - width / 2, top, (width * imp.health) / imp.maxHealth, 3)
    .fill(PALETTE.imp);
  return new Container({ children: [body, health] });
}

function drawWalkable(walkable: ReadonlyMap<string, number>): Graphics {
  const tiles = [...walkable.entries()]
    .filter(([, cost]) => cost > 0)
    .map(([key]) => {
      const [x, y] = key.split(",").map(Number);
      return { x: x ?? 0, y: y ?? 0 };
    });
  return fillTiles(new Graphics(), tiles, PALETTE.walkable, WALKABLE_ALPHA);
}

function fillTiles(graphics: Graphics, tiles: readonly Point[], color: number, alpha: number) {
  for (const tile of tiles) {
    const corner = tileCorner(tile);
    graphics.rect(corner.x + 1, corner.y + 1, TILE - 2, TILE - 2).fill({ color, alpha });
  }
  return graphics;
}

function drawDragon(dragon: DragonState): Container {
  const corner = tileCorner(dragon.corner);
  const size = DRAGON_SIZE * TILE;
  const body = spriteOf(dragon.enraged ? "enraged-dragon" : "dragon", size, size);
  body.position.set(corner.x, corner.y);
  const facing = drawFacingArrow(corner, size, dragon.facing);
  return new Container({ children: [body, facing] });
}

function drawFacingArrow(corner: Point, size: number, facing: Facing): Graphics {
  const center = { x: corner.x + size / 2, y: corner.y + size / 2 };
  const reach = size / 2 + 8;
  const direction = facingVector(facing);
  const tip = { x: center.x + direction.x * reach, y: center.y + direction.y * reach };
  const across = { x: -direction.y * 10, y: direction.x * 10 };
  const base = {
    x: center.x + direction.x * (reach - 12),
    y: center.y + direction.y * (reach - 12),
  };
  return new Graphics()
    .poly([
      tip.x,
      tip.y,
      base.x + across.x,
      base.y + across.y,
      base.x - across.x,
      base.y - across.y,
    ])
    .fill(PALETTE.biteZone)
    .stroke({ width: 3, color: PALETTE.dragonHideEdge });
}

function facingVector(facing: Facing): Point {
  switch (facing) {
    case "north":
      return { x: 0, y: -1 };
    case "south":
      return { x: 0, y: 1 };
    case "east":
      return { x: 1, y: 0 };
    case "west":
      return { x: -1, y: 0 };
  }
}

function drawFighter(fighter: Fighter, active: boolean, flame: FlameExposure): Container {
  const center = tileCenter(fighter.tile);
  const base = drawBase(fighter, active, center);
  const badges = new Graphics();
  if (fighter.shield > 0) {
    badges
      .circle(center.x, center.y - 3, FIGHTER_RADIUS + 3)
      .stroke({ width: 3, color: PALETTE.shieldRing, alpha: 0.85 });
  }
  if (fighter.mending !== undefined) {
    drawMendCross(badges, { x: center.x + FIGHTER_RADIUS - 1, y: center.y - FIGHTER_RADIUS + 1 });
  }
  if (flame !== "clear") {
    drawFlameBadge(
      badges,
      { x: center.x - FIGHTER_RADIUS + 1, y: center.y - FIGHTER_RADIUS + 1 },
      flame,
    );
  }
  const figure = fighter.downed ? downedFigure(fighter, center) : standingFigure(fighter, center);
  return new Container({ children: [base, figure, badges, healthBar(fighter, center)] });
}

function drawBase(fighter: Fighter, active: boolean, center: Point): Graphics {
  const feet = { x: center.x, y: center.y + BASE_OFFSET };
  const base = new Graphics()
    .ellipse(feet.x, feet.y, BASE_WIDTH, BASE_HEIGHT)
    .fill(fighter.downed ? PALETTE.downed : CLASS_COLORS[fighter.classId])
    .stroke({ width: 2, color: PALETTE.background });
  if (active) {
    base
      .ellipse(feet.x, feet.y, BASE_WIDTH + 4, BASE_HEIGHT + 3)
      .stroke({ width: 3, color: PALETTE.activeRing });
  }
  return base;
}

function standingFigure(fighter: Fighter, center: Point): Sprite {
  const figure = spriteOf(fighter.classId, FIGHTER_SIZE, FIGHTER_SIZE);
  figure.anchor.set(0.5, 1);
  figure.position.set(center.x, center.y + FEET_OFFSET);
  return figure;
}

function downedFigure(fighter: Fighter, center: Point): Sprite {
  const figure = centeredSprite(spriteOf(fighter.classId, FIGHTER_SIZE, FIGHTER_SIZE), center);
  figure.rotation = Math.PI / 2;
  figure.tint = PALETTE.downed;
  figure.alpha = DOWNED_ALPHA;
  return figure;
}

function drawMendCross(graphics: Graphics, at: Point) {
  graphics
    .circle(at.x, at.y, 6)
    .fill(PALETTE.background)
    .rect(at.x - 1.5, at.y - 4, 3, 8)
    .rect(at.x - 4, at.y - 1.5, 8, 3)
    .fill(PALETTE.mendCross);
}

function drawFlameBadge(graphics: Graphics, at: Point, flame: FlameExposure) {
  const color = flame === "burning" ? PALETTE.flameMark : PALETTE.coverEdge;
  graphics.circle(at.x, at.y, 6).fill(PALETTE.background).stroke({ width: 2, color });
  if (flame === "burning") {
    graphics
      .rect(at.x - 1, at.y - 4, 2, 5)
      .rect(at.x - 1, at.y + 2, 2, 2)
      .fill(color);
    return;
  }
  graphics
    .moveTo(at.x - 3, at.y)
    .lineTo(at.x - 1, at.y + 3)
    .lineTo(at.x + 3, at.y - 3)
    .stroke({ width: 2, color });
}

function healthBar(fighter: Fighter, center: Point): Graphics {
  const width = TILE - 8;
  const left = center.x - width / 2;
  const top = center.y + FIGHTER_RADIUS + 1;
  const fraction = fighter.health / fighter.maxHealth;
  return new Graphics()
    .rect(left, top, width, 4)
    .fill(PALETTE.healthBack)
    .rect(left, top, width * fraction, 4)
    .fill(fraction > 0.3 ? PALETTE.healthFill : PALETTE.timerLow);
}
