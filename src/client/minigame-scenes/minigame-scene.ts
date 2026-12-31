import type { Canvas } from "../art/brush.ts";
import type { HudReadout } from "../art/hud.ts";

export type MinigameScene<State> = {
  hud(state: State): HudReadout;
  draw(ctx: Canvas, state: State, clockMs: number): void;
};
