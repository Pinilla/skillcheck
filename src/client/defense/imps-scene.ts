import { Container, Graphics, type Sprite } from "pixi.js";
import {
  DEFENSE_FLOOR,
  type DefenseSetup,
  type MovesByDefender,
} from "../../game/defenses/defense.ts";
import {
  impFate,
  impPosition,
  impsLayout,
  type FlyingImp,
  type ImpFate,
  type ImpsLayout,
} from "../../game/defenses/imps.ts";
import { PALETTE } from "../palette.ts";
import { spriteOf } from "../sprites.ts";
import {
  createDefenders,
  createWatchingDragon,
  drawCave,
  type Cast,
  type DefenseScene,
} from "./scene-parts.ts";

const SWATTER_SIZE = 118;
const SWATTER_FEET = DEFENSE_FLOOR + 40;
const IMP_SIZE = 82;
const SPLAT_MS = 380;
const SWAT_MARK_MS = 220;
const FLAP_MS = 260;

export function createImpsScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = impsLayout(setup);
  const view = new Container();
  const dragon = createWatchingDragon(setup);
  const swats = new Graphics();
  const defenders = createDefenders(setup, cast, SWATTER_SIZE);
  const imps = layout.imps.map(() => impSprite());
  view.addChild(drawCave(), dragon.view, defenders.view, new Container({ children: imps }), swats);
  for (const { id, x } of layout.swatters) {
    defenders.stand(id, { x, y: SWATTER_FEET });
  }

  return {
    view,
    placeOf({ defenderId, tone, beat, atMs }) {
      const imp = layout.imps[beat];
      return tone === "good" && imp !== undefined
        ? impPosition(layout, imp, atMs)
        : defenders.headOf(defenderId);
    },
    hop: (clockMs) => defenders.hop(clockMs),
    react: (verdict, clockMs) => defenders.react(verdict, clockMs),
    render({ nowMs, clockMs, moves, verdicts }) {
      layout.imps.forEach((imp, beat) => {
        const sprite = imps[beat];
        if (sprite !== undefined) {
          placeImp(sprite, layout, imp, impFate(verdicts, beat), nowMs);
        }
      });
      drawSwats(swats, moves, nowMs);
      dragon.animate(clockMs);
      defenders.animate(clockMs);
    },
  };
}

function impSprite(): Sprite {
  const sprite = spriteOf("imp", IMP_SIZE, IMP_SIZE);
  sprite.anchor.set(0.5);
  sprite.visible = false;
  return sprite;
}

function placeImp(
  sprite: Sprite,
  layout: ImpsLayout,
  imp: FlyingImp,
  fate: ImpFate,
  nowMs: number,
) {
  sprite.visible = nowMs >= imp.atMs && (fate === undefined || "swattedAtMs" in fate);
  if (!sprite.visible) {
    return;
  }
  if (fate !== undefined && "swattedAtMs" in fate) {
    const share = (nowMs - fate.swattedAtMs) / SPLAT_MS;
    const at = impPosition(layout, imp, fate.swattedAtMs);
    sprite.visible = share < 1;
    sprite.position.set(at.x, at.y + share * share * 160);
    sprite.rotation = share * 7;
    sprite.alpha = 1 - share;
    return;
  }
  const at = impPosition(layout, imp, Math.min(nowMs, imp.atMs + imp.flightMs));
  sprite.position.set(at.x, at.y);
  sprite.alpha = 1;
  sprite.rotation = Math.sin((nowMs / FLAP_MS) * Math.PI) * 0.2;
}

function drawSwats(swats: Graphics, moves: MovesByDefender, nowMs: number) {
  swats.clear();
  for (const move of Object.values(moves).flat()) {
    const share = (nowMs - move.atMs) / SWAT_MARK_MS;
    if (move.kind === "press" && share >= 0 && share < 1) {
      swats
        .circle(move.at.x, move.at.y, 16 + 34 * share)
        .stroke({ width: 7, color: PALETTE.title, alpha: 1 - share });
    }
  }
}
