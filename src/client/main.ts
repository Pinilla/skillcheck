import { Application } from "pixi.js";
import { PALETTE } from "./palette.ts";
import { openPractice } from "./practice/practice.ts";
import { showTitleScreen } from "./title-screen.ts";

const app = await startApplication();
const ui = uiLayer();
showTitle();

function showTitle() {
  const title = showTitleScreen(app, ui, () => {
    title.close();
    openPractice(app, ui, showTitle);
  });
}

async function startApplication(): Promise<Application> {
  const application = new Application();
  await application.init({
    resizeTo: window,
    background: PALETTE.background,
    antialias: true,
    roundPixels: true,
  });
  document.body.prepend(application.canvas);
  return application;
}

function uiLayer(): HTMLElement {
  const layer = document.getElementById("ui");
  if (layer === null) {
    throw new Error("index.html needs an element with id ui");
  }
  return layer;
}
