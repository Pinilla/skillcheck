import { Container, Graphics, type Sprite } from "pixi.js";
import { DEFENSE_FLOOR, type DefenseSetup, type Verdict } from "../../game/defenses/defense.ts";
import {
  blanketAt,
  rocksLayout,
  type Blanket,
  type FallingRock,
  type RocksLayout,
} from "../../game/defenses/rocks.ts";
import { PALETTE } from "../palette.ts";
import { spriteOf } from "../sprites.ts";
import {
  DRAGON_FEET,
  createDefenders,
  createWatchingDragon,
  drawCave,
  drawThickCurve,
  type Cast,
  type DefenseScene,
} from "./scene-parts.ts";

const HOLDER_SIZE = 118;
const HOLDER_FEET = DEFENSE_FLOOR + 36;
const ROCK_SIZE = 74;
const BLANKET_Y = DEFENSE_FLOOR - 16;
const BLANKET_WIDTH = 14;
const AFTER_LANDING_MS = 500;
const HIGHEST = -50;

export function createRocksScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = rocksLayout(setup);
  const view = new Container();
  const dragon = createWatchingDragon(setup);
  const shadows = new Graphics();
  const blanket = new Graphics();
  const defenders = createDefenders(setup, cast, HOLDER_SIZE);
  const rocks = layout.rocks.map(() => rockSprite());
  view.addChild(
    drawCave(),
    dragon.view,
    shadows,
    new Container({ children: rocks }),
    defenders.view,
    blanket,
  );

  return {
    view,
    placeOf: ({ defenderId }) => defenders.headOf(defenderId),
    hop: (clockMs) => defenders.hop(clockMs),
    react: (verdict, clockMs) => defenders.react(verdict, clockMs),
    render({ nowMs, clockMs, moves, verdicts }) {
      const held = blanketAt(layout, moves, nowMs);
      standHolders(layout, held, (id, x) => defenders.stand(id, { x, y: HOLDER_FEET }));
      drawBlanket(blanket, held);
      shadows.clear();
      layout.rocks.forEach((rock, beat) => {
        const sprite = rocks[beat];
        if (sprite !== undefined) {
          const verdict = verdicts.find((candidate) => candidate.beat === beat);
          placeRock(sprite, shadows, layout, rock, verdict, nowMs);
        }
      });
      dragon.animate(clockMs);
      defenders.animate(clockMs);
    },
  };
}

function standHolders(
  { holderIds }: RocksLayout,
  held: Blanket,
  stand: (id: string, x: number) => void,
) {
  const [leftId, rightId] = holderIds;
  if (leftId !== undefined) {
    stand(leftId, rightId === undefined ? (held.left + held.right) / 2 : held.left);
  }
  if (rightId !== undefined) {
    stand(rightId, held.right);
  }
}

function drawBlanket(blanket: Graphics, { left, right }: Blanket) {
  const sag = right - left < 200 ? 52 : 26;
  blanket.clear();
  drawThickCurve(
    blanket,
    { x: left, y: BLANKET_Y },
    { x: (left + right) / 2, y: BLANKET_Y + sag },
    { x: right, y: BLANKET_Y },
    BLANKET_WIDTH,
    PALETTE.blanket,
  );
}

function rockSprite(): Sprite {
  const sprite = spriteOf("rubble", ROCK_SIZE, ROCK_SIZE);
  sprite.anchor.set(0.5);
  sprite.visible = false;
  return sprite;
}

function placeRock(
  sprite: Sprite,
  shadows: Graphics,
  layout: RocksLayout,
  rock: FallingRock,
  verdict: Verdict | undefined,
  nowMs: number,
) {
  const fallen = (nowMs - rock.atMs) / layout.fallMs;
  const after = (nowMs - rock.atMs - layout.fallMs) / AFTER_LANDING_MS;
  sprite.visible = fallen >= 0 && after < 1;
  sprite.alpha = 1;
  if (!sprite.visible) {
    return;
  }
  if (after < 0 || verdict === undefined) {
    const share = Math.min(1, fallen);
    shadows
      .ellipse(rock.x, HOLDER_FEET, 18 + 28 * share, 6 + 8 * share)
      .fill({ color: PALETTE.darkness, alpha: 0.25 + 0.35 * share });
    sprite.position.set(rock.x, HIGHEST + (BLANKET_Y - 20 - HIGHEST) * share ** 1.4);
    sprite.rotation = share * 2.5;
    return;
  }
  if (verdict.tone === "good") {
    sprite.position.set(
      rock.x + (DRAGON_FEET.x - rock.x) * after,
      BLANKET_Y - 20 - 210 * after - Math.sin(after * Math.PI) * 90,
    );
    sprite.rotation = 2.5 + after * 6;
    return;
  }
  sprite.position.set(rock.x, HOLDER_FEET - 26);
  sprite.alpha = 1 - after;
}
