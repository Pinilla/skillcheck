import { Application } from "pixi.js";
import { PALETTE } from "./palette.ts";
import { roomCodeInAddress } from "./page-options.ts";
import { openPractice } from "./practice/practice.ts";
import { openRoom } from "./room/room-screen.ts";
import { mountSoundToggle } from "./sound/sound-toggle.ts";
import { loadSprites } from "./sprites.ts";
import { showTitleScreen } from "./title-screen.ts";

const app = await startApplication();
await loadSprites();
const ui = uiLayer();
mountSoundToggle(document.body);
const linkedRoom = roomCodeInAddress();
if (linkedRoom === undefined) {
  showTitle();
} else {
  openRoom(app, ui, linkedRoom, showTitle);
}

function showTitle() {
  const title = showTitleScreen(app, ui, {
    onCreateRoom: () => {
      title.close();
      openRoom(app, ui, undefined, showTitle);
    },
    onPractice: () => {
      title.close();
      openPractice(app, ui, showTitle);
    },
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
