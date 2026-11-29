import { Container, Text, type Application, type Ticker } from "pixi.js";
import { button, element, showScene } from "./dom.ts";
import { PALETTE } from "./palette.ts";
import { createSkillCheckBar } from "./skill-check-bar.ts";

export type TitleScreen = { close(): void };

export type TitleChoices = {
  onCreateRoom(): void;
  onPractice(): void;
};

const FONT_FAMILY = "monospace";

export function showTitleScreen(
  app: Application,
  ui: HTMLElement,
  choices: TitleChoices,
): TitleScreen {
  const screen = new Container();
  const bar = createSkillCheckBar();
  const title = createTitle();
  const subtitle = createSubtitle();
  title.y = -70;
  subtitle.y = 60;
  screen.addChild(title, bar.view, subtitle);
  app.stage.addChild(screen);

  const center = () => centerOnScreen(app, screen);
  const animate = (ticker: Ticker) => bar.advance(ticker.deltaMS);
  center();
  app.renderer.on("resize", center);
  app.ticker.add(animate);
  ui.replaceChildren(
    element("div", { className: "title-actions" }, [
      button("Create a room", choices.onCreateRoom),
      button("Practice", choices.onPractice, "button secondary"),
    ]),
  );
  showScene("title");

  return {
    close() {
      app.ticker.remove(animate);
      app.renderer.off("resize", center);
      app.stage.removeChild(screen);
      screen.destroy({ children: true });
      ui.replaceChildren();
    },
  };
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
    text: "Make a room and send the link to your friends, or practice alone.",
    style: { fontFamily: FONT_FAMILY, fontSize: 16, fill: PALETTE.subtitle },
  });
  subtitle.anchor.set(0.5);
  return subtitle;
}

function centerOnScreen(app: Application, screen: Container) {
  screen.position.set(Math.round(app.screen.width / 2), Math.round(app.screen.height / 2));
}
