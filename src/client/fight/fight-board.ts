import { Container, Graphics, Text } from "pixi.js";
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

export const TILE = 40;
export const BOARD_ORIGIN = { x: 10, y: 10 };
export const BOARD_EXTENT = BOARD_ORIGIN.x * 2 + BOARD_SIZE * TILE;

const ZONE_ALPHA = 0.28;
const FLAME_ALPHA = 0.55;
const COVER_ALPHA = 0.6;
const IMP_RADIUS = 10;
const WALKABLE_ALPHA = 0.4;
const FIGHTER_RADIUS = 14;
const FONT_FAMILY = "monospace";

const CLASS_COLORS: Record<ClassId, number> = {
  troll: PALETTE.troll,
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
    tileAt(point) {
      const tile = {
        x: Math.floor((point.x - BOARD_ORIGIN.x) / TILE),
        y: Math.floor((point.y - BOARD_ORIGIN.y) / TILE),
      };
      const inside = tile.x >= 0 && tile.y >= 0 && tile.x < BOARD_SIZE && tile.y < BOARD_SIZE;
      return inside ? tile : undefined;
    },
    popup(text, tile, tone, nowMs) {
      popups.push({ atMs: nowMs, text, tone, at: tileCenter(tile) });
      floatingText.showNewEvents(popups, nowMs);
    },
    animate: (nowMs) => floatingText.animate(nowMs),
  };
}

export function tileCenter(tile: Point): Point {
  return {
    x: BOARD_ORIGIN.x + tile.x * TILE + TILE / 2,
    y: BOARD_ORIGIN.y + tile.y * TILE + TILE / 2,
  };
}

function tileCorner(tile: Point): Point {
  return { x: BOARD_ORIGIN.x + tile.x * TILE, y: BOARD_ORIGIN.y + tile.y * TILE };
}

function drawFloor(): Graphics {
  const floor = new Graphics();
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      const corner = tileCorner({ x, y });
      const shade = (x + y) % 2 === 0 ? PALETTE.floorLight : PALETTE.floorDark;
      floor.rect(corner.x, corner.y, TILE, TILE).fill(shade);
    }
  }
  const size = BOARD_SIZE * TILE;
  return floor
    .rect(BOARD_ORIGIN.x, BOARD_ORIGIN.y, size, size)
    .stroke({ width: 4, color: PALETTE.panelEdge });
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

function drawRubble(rubble: readonly Point[]): Graphics {
  const rocks = new Graphics();
  for (const tile of rubble) {
    const corner = tileCorner(tile);
    rocks
      .roundRect(corner.x + 3, corner.y + 8, TILE - 6, TILE - 11, 6)
      .fill(PALETTE.rubble)
      .stroke({ width: 2, color: PALETTE.rubbleEdge })
      .roundRect(corner.x + 9, corner.y + 3, TILE - 20, TILE - 22, 5)
      .fill(PALETTE.rubble)
      .stroke({ width: 2, color: PALETTE.rubbleEdge });
  }
  return rocks;
}

function drawImp(imp: Imp): Container {
  const center = tileCenter(imp.tile);
  const body = new Graphics()
    .poly([center.x - 9, center.y - 6, center.x - 5, center.y - 15, center.x - 2, center.y - 8])
    .fill(PALETTE.imp)
    .poly([center.x + 9, center.y - 6, center.x + 5, center.y - 15, center.x + 2, center.y - 8])
    .fill(PALETTE.imp)
    .circle(center.x, center.y, IMP_RADIUS)
    .fill(PALETTE.imp)
    .stroke({ width: 2, color: PALETTE.impEdge });
  const width = TILE - 12;
  const top = center.y + IMP_RADIUS + 3;
  body
    .rect(center.x - width / 2, top, width, 3)
    .fill(PALETTE.healthBack)
    .rect(center.x - width / 2, top, (width * imp.health) / imp.maxHealth, 3)
    .fill(PALETTE.imp);
  return new Container({ children: [body] });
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
  const body = new Graphics()
    .roundRect(corner.x + 4, corner.y + 4, size - 8, size - 8, 14)
    .fill(PALETTE.dragonHide)
    .stroke({ width: 4, color: PALETTE.dragonHideEdge });
  const head = drawHead(corner, size, dragon.facing);
  return new Container({ children: [body, head] });
}

function drawHead(corner: Point, size: number, facing: Facing): Graphics {
  const center = { x: corner.x + size / 2, y: corner.y + size / 2 };
  const reach = size / 2 - 6;
  const direction = facingVector(facing);
  const tip = { x: center.x + direction.x * reach, y: center.y + direction.y * reach };
  const across = { x: -direction.y * 18, y: direction.x * 18 };
  const base = {
    x: center.x + direction.x * (reach - 26),
    y: center.y + direction.y * (reach - 26),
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
  const token = new Graphics();
  if (active) {
    token
      .circle(center.x, center.y, FIGHTER_RADIUS + 5)
      .stroke({ width: 3, color: PALETTE.activeRing });
  }
  if (fighter.shield > 0) {
    token
      .circle(center.x, center.y, FIGHTER_RADIUS + 2)
      .stroke({ width: 3, color: PALETTE.shieldRing });
  }
  token
    .circle(center.x, center.y, FIGHTER_RADIUS)
    .fill(fighter.downed ? PALETTE.downed : CLASS_COLORS[fighter.classId])
    .stroke({ width: 2, color: PALETTE.background });
  if (fighter.mending !== undefined) {
    drawMendCross(token, { x: center.x + FIGHTER_RADIUS - 1, y: center.y - FIGHTER_RADIUS + 1 });
  }
  if (flame !== "clear") {
    drawFlameBadge(
      token,
      { x: center.x - FIGHTER_RADIUS + 1, y: center.y - FIGHTER_RADIUS + 1 },
      flame,
    );
  }
  const letter = label(fighter.downed ? "X" : fighter.name.slice(0, 1).toUpperCase(), 16);
  letter.position.set(center.x, center.y);
  return new Container({ children: [token, letter, healthBar(fighter, center)] });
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

function label(text: string, fontSize: number): Text {
  const created = new Text({
    text,
    style: { fontFamily: FONT_FAMILY, fontSize, fontWeight: "bold", fill: PALETTE.background },
  });
  created.anchor.set(0.5);
  return created;
}
