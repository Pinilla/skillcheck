import { Application } from "pixi.js";
import { PALETTE } from "./palette.ts";
import { showTitleScreen } from "./title-screen.ts";

const app = await startApplication();
showTitleScreen(app);

async function startApplication(): Promise<Application> {
  const application = new Application();
  await application.init({
    resizeTo: window,
    background: PALETTE.background,
    antialias: false,
    roundPixels: true,
  });
  document.body.appendChild(application.canvas);
  return application;
}
