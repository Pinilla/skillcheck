import type { Application, Container } from "pixi.js";
import { fitArena } from "./arena-layout.ts";

export type MountedArena = { unmount(): void };

export function mountArena(app: Application, view: Container): MountedArena {
  function fitToScreen() {
    const fit = fitArena(app.screen.width, app.screen.height);
    view.position.set(fit.x, fit.y);
    view.scale.set(fit.scale);
  }
  app.stage.addChild(view);
  fitToScreen();
  app.renderer.on("resize", fitToScreen);
  return {
    unmount() {
      app.renderer.off("resize", fitToScreen);
      app.stage.removeChild(view);
      view.destroy({ children: true });
    },
  };
}
