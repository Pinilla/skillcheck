import { Container, Text, type Application } from "pixi.js";
import { PALETTE } from "./palette.ts";
import { createSkillCheckBar } from "./skill-check-bar.ts";

const FONT_FAMILY = "monospace";

export function showTitleScreen(app: Application) {
  const screen = new Container();
  const bar = createSkillCheckBar();
  const title = createTitle();
  const subtitle = createSubtitle();
  title.y = -70;
  subtitle.y = 60;
  screen.addChild(title, bar.view, subtitle);
  app.stage.addChild(screen);
  centerOnScreen(app, screen);
  app.renderer.on("resize", () => centerOnScreen(app, screen));
  app.ticker.add((ticker) => bar.advance(ticker.deltaMS));
  document.body.dataset.scene = "title";
}

function createTitle(): Text {
  const title = new Text({
    text: "SKILL CHECK",
    style: { fontFamily: FONT_FAMILY, fontSize: 56, fontWeight: "bold", fill: PALETTE.title },
  });
  title.anchor.set(0.5);
  return title;
}

function createSubtitle(): Text {
  const subtitle = new Text({
    text: "Under construction. The first minigames are coming soon.",
    style: { fontFamily: FONT_FAMILY, fontSize: 16, fill: PALETTE.subtitle },
  });
  subtitle.anchor.set(0.5);
  return subtitle;
}

function centerOnScreen(app: Application, screen: Container) {
  screen.position.set(Math.round(app.screen.width / 2), Math.round(app.screen.height / 2));
}
