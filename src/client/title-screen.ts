import { Container, Graphics, Text, type Application, type Ticker } from "pixi.js";
import { button, element, showScene } from "./dom.ts";
import { PALETTE } from "./palette.ts";
import { createSkillCheckBar } from "./skill-check-bar.ts";
import { spriteOf } from "./sprites.ts";

export type TitleScreen = { close(): void };

export type TitleChoices = {
  onCreateRoom(): void;
  onPractice(): void;
};

const FONT_FAMILY = "monospace";
const SCENE_WIDTH = 1344;
const SCENE_HEIGHT = 768;
const TITLE_TOP = 50;
const FOOTER_HEIGHT = 170;
const FOOTER_ALPHA = 0.72;
const BAR_TOP = 30;
const SUBTITLE_TOP = 72;

export function showTitleScreen(
  app: Application,
  ui: HTMLElement,
  choices: TitleChoices,
): TitleScreen {
  const screen = new Container();
  const scene = spriteOf("title", SCENE_WIDTH, SCENE_HEIGHT);
  const title = createTitle();
  const footerShade = new Graphics();
  const footer = new Container();
  const bar = createSkillCheckBar();
  const subtitle = createSubtitle();
  bar.view.y = BAR_TOP;
  subtitle.y = SUBTITLE_TOP;
  footer.addChild(bar.view, subtitle);
  screen.addChild(scene, footerShade, title, footer);
  app.stage.addChild(screen);

  function layOut() {
    const { width, height } = app.screen;
    const middle = Math.round(width / 2);
    const footerTop = height - FOOTER_HEIGHT;
    coverScreen(scene, width, height);
    footerShade
      .clear()
      .rect(0, footerTop, width, FOOTER_HEIGHT)
      .fill({ color: PALETTE.background, alpha: FOOTER_ALPHA });
    title.position.set(middle, TITLE_TOP);
    footer.position.set(middle, footerTop);
  }

  const animate = (ticker: Ticker) => bar.advance(ticker.deltaMS);
  layOut();
  app.renderer.on("resize", layOut);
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
      app.renderer.off("resize", layOut);
      app.stage.removeChild(screen);
      screen.destroy({ children: true });
      ui.replaceChildren();
    },
  };
}

function coverScreen(scene: Container, width: number, height: number) {
  const scale = Math.max(width / SCENE_WIDTH, height / SCENE_HEIGHT);
  scene.setSize(SCENE_WIDTH * scale, SCENE_HEIGHT * scale);
  scene.position.set((width - SCENE_WIDTH * scale) / 2, (height - SCENE_HEIGHT * scale) / 2);
}

function createTitle(): Text {
  const title = new Text({
    text: "SKILL CHECK",
    style: {
      fontFamily: FONT_FAMILY,
      fontSize: 60,
      fontWeight: "bold",
      fill: PALETTE.title,
      stroke: { color: PALETTE.background, width: 10 },
    },
  });
  title.anchor.set(0.5);
  return title;
}

function createSubtitle(): Text {
  const subtitle = new Text({
    text: "Make a room and send the link to your friends, or practice alone.",
    style: { fontFamily: FONT_FAMILY, fontSize: 16, fill: PALETTE.title },
  });
  subtitle.anchor.set(0.5);
  return subtitle;
}
