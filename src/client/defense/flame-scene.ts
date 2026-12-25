import { Container, Graphics } from "pixi.js";
import { DEFENSE_FLOOR, type DefenseSetup } from "../../game/defenses/defense.ts";
import {
  bracingAt,
  comingBurst,
  currentBurst,
  flameLayout,
  type Bracing,
  type FlameLayout,
} from "../../game/defenses/flame.ts";
import { PALETTE } from "../palette.ts";
import { playSound } from "../sound/effects.ts";
import {
  DRAGON_FEET,
  createDefenders,
  createLabel,
  createWatchingDragon,
  drawCave,
  type Cast,
  type DefenseScene,
} from "./scene-parts.ts";

const BLOCKER_SIZE = 124;
const BLOCKER_FEET = DEFENSE_FLOOR + 30;
const MOUTH = { x: DRAGON_FEET.x + 72, y: DRAGON_FEET.y - 150 };
const NOTICE_MS = 450;
const WARNING_WIDTH = 60;
const FIRE_WIDTH = 116;
const PUFFS = 26;
const LOW_BREATH = 0.3;
const BREATH_BAR = { width: 96, height: 11, top: DEFENSE_FLOOR + 58 };

export function createFlameScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = flameLayout(setup);
  const view = new Container();
  const dragon = createWatchingDragon(setup);
  const fire = new Graphics();
  const shields = new Graphics();
  const defenders = createDefenders(setup, cast, BLOCKER_SIZE);
  const warnings = layout.blockers.map(() => createLabel(52, PALETTE.lossText));
  let burningSinceMs: number | undefined;
  view.addChild(
    drawCave(),
    dragon.view,
    fire,
    defenders.view,
    shields,
    ...warnings.map((warning) => warning.view),
  );
  for (const { id, x } of layout.blockers) {
    defenders.stand(id, { x, y: BLOCKER_FEET });
  }

  function roarAtNewBurst(burstStartMs: number | undefined, clockMs: number) {
    if (burstStartMs !== undefined && burstStartMs !== burningSinceMs) {
      playSound("flame");
      dragon.play("rear", clockMs);
    }
    burningSinceMs = burstStartMs;
  }

  return {
    view,
    placeOf: ({ defenderId }) => defenders.headOf(defenderId),
    hop: (clockMs) => defenders.hop(clockMs),
    react: (verdict, clockMs) => defenders.react(verdict, clockMs),
    render({ nowMs, clockMs, moves }) {
      const burning = currentBurst(layout, nowMs);
      const coming = comingBurst(layout, nowMs, NOTICE_MS);
      roarAtNewBurst(burning?.atMs, clockMs);
      fire.clear();
      shields.clear();
      layout.blockers.forEach(({ x }, lane) => {
        const warned = coming?.lanes.includes(lane) === true;
        showWarning(warnings[lane], warned, x);
        if (warned) {
          drawBeam(fire, x, WARNING_WIDTH, PALETTE.lossText, 0.35);
        }
        if (burning?.lanes.includes(lane) === true) {
          drawBeam(fire, x, FIRE_WIDTH, PALETTE.fireEdge, 0.55);
          drawPuffs(fire, x);
        }
        drawBracing(shields, x, bracingAt(layout, lane, moves, nowMs));
      });
      dragon.animate(clockMs);
      defenders.animate(clockMs);
    },
  };
}

function showWarning(
  warning: ReturnType<typeof createLabel> | undefined,
  warned: boolean,
  x: FlameLayout["blockers"][number]["x"],
) {
  if (warned) {
    warning?.show("!", { x, y: BLOCKER_FEET - BLOCKER_SIZE - 22 });
  } else {
    warning?.hide();
  }
}

function drawBeam(fire: Graphics, x: number, width: number, color: number, alpha: number) {
  fire
    .poly([
      MOUTH.x - 8,
      MOUTH.y,
      MOUTH.x + 8,
      MOUTH.y,
      x + width / 2,
      DEFENSE_FLOOR + 10,
      x - width / 2,
      DEFENSE_FLOOR + 10,
    ])
    .fill({ color, alpha });
}

function drawPuffs(fire: Graphics, x: number) {
  for (let puff = 0; puff < PUFFS; puff++) {
    const along = Math.random();
    const spread = (Math.random() - 0.5) * 105 * along;
    fire
      .circle(
        MOUTH.x + (x - MOUTH.x) * along + spread,
        MOUTH.y + (DEFENSE_FLOOR - 30 - MOUTH.y) * along,
        8 + along * 20,
      )
      .fill({ color: along < 0.5 ? PALETTE.fireCore : PALETTE.fireEdge, alpha: 0.75 });
  }
}

function drawBracing(shields: Graphics, x: number, { breath, blocking }: Bracing) {
  if (blocking) {
    shields
      .ellipse(x, BLOCKER_FEET - BLOCKER_SIZE / 2, BLOCKER_SIZE * 0.52, BLOCKER_SIZE * 0.58)
      .stroke({ width: 10, color: PALETTE.shieldRing });
  }
  shields
    .roundRect(
      x - BREATH_BAR.width / 2 - 2,
      BREATH_BAR.top - 2,
      BREATH_BAR.width + 4,
      BREATH_BAR.height + 4,
      5,
    )
    .fill(PALETTE.background)
    .roundRect(
      x - BREATH_BAR.width / 2,
      BREATH_BAR.top,
      BREATH_BAR.width * breath,
      BREATH_BAR.height,
      4,
    )
    .fill(breath < LOW_BREATH ? PALETTE.timerLow : PALETTE.timerFill);
}
