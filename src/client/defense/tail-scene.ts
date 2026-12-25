import { Container, Graphics } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import { DEFENSE_FLOOR, movesOf, type DefenseSetup } from "../../game/defenses/defense.ts";
import {
  jumpHeight,
  tailLayout,
  tailPosition,
  type TailPosition,
} from "../../game/defenses/tail.ts";
import { PALETTE } from "../palette.ts";
import {
  DRAGON_FEET,
  createDefenders,
  createLabel,
  createWatchingDragon,
  dragonColor,
  drawCave,
  drawThickCurve,
  type Cast,
  type DefenseScene,
} from "./scene-parts.ts";

const JUMPER_SIZE = 118;
const TAIL_WIDTH = 34;

export function createTailScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = tailLayout(setup);
  const view = new Container();
  const dragon = createWatchingDragon(setup);
  const tail = new Graphics();
  const defenders = createDefenders(setup, cast, JUMPER_SIZE);
  const warning = createLabel(56, PALETTE.lossText);
  view.addChild(drawCave(), dragon.view, defenders.view, tail, warning.view);

  function showTail(position: TailPosition | undefined) {
    tail.clear();
    warning.hide();
    if (position?.waiting === true) {
      warning.show(position.fromLeft ? ">>>" : "<<<", {
        x: position.fromLeft ? 80 : ARENA.width - 80,
        y: DEFENSE_FLOOR - 24,
      });
    } else if (position !== undefined) {
      drawTail(tail, position.x, dragonColor(setup));
    }
  }

  return {
    view,
    placeOf: ({ defenderId }) => defenders.headOf(defenderId),
    hop: (clockMs) => defenders.hop(clockMs),
    react: (verdict, clockMs) => defenders.react(verdict, clockMs),
    render({ nowMs, clockMs, moves }) {
      for (const { id, x } of layout.jumpers) {
        const raised = jumpHeight(movesOf(moves, id), nowMs);
        defenders.stand(id, { x, y: DEFENSE_FLOOR }, raised);
      }
      showTail(tailPosition(layout, nowMs));
      dragon.animate(clockMs);
      defenders.animate(clockMs);
    },
  };
}

function drawTail(tail: Graphics, x: number, color: number) {
  const base = { x: DRAGON_FEET.x + (x < DRAGON_FEET.x ? -60 : 60), y: DRAGON_FEET.y - 25 };
  const tip = { x, y: DEFENSE_FLOOR - 16 };
  drawThickCurve(tail, base, { x, y: DRAGON_FEET.y + 40 }, tip, TAIL_WIDTH, color);
  tail
    .poly([x - 32, tip.y - 8, x, tip.y - 32, x + 32, tip.y - 8, x, tip.y + 28])
    .fill(PALETTE.tailTip)
    .stroke({ width: 6, color: PALETTE.ink, join: "round" });
}
