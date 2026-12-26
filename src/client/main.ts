import { roomCodeInAddress } from "./page-options.ts";
import { openPractice } from "./practice/practice.ts";
import { openRoom } from "./room/room-screen.ts";
import { openScreen } from "./screen.ts";
import { mountSoundToggle } from "./sound/sound-toggle.ts";
import { showTitleScreen } from "./title-screen.ts";

const screen = openScreen(document.body);
const ui = uiLayer();
mountSoundToggle(document.body);
const linkedRoom = roomCodeInAddress();
if (linkedRoom === undefined) {
  showTitle();
} else {
  openRoom(screen, ui, linkedRoom, showTitle);
}

function showTitle() {
  const title = showTitleScreen(screen, ui, {
    onCreateRoom: () => {
      title.close();
      openRoom(screen, ui, undefined, showTitle);
    },
    onPractice: () => {
      title.close();
      openPractice(screen, ui, showTitle);
    },
  });
}

function uiLayer(): HTMLElement {
  const layer = document.getElementById("ui");
  if (layer === null) {
    throw new Error("index.html needs an element with id ui");
  }
  return layer;
}
