import { Container, Graphics } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import { biteLayout, jawGap, snapCue, type SnapCue } from "../../game/defenses/bite.ts";
import type { DefenseSetup } from "../../game/defenses/defense.ts";
import { PALETTE } from "../palette.ts";
import {
  createDefenders,
  createLabel,
  dragonColor,
  type Cast,
  type DefenseFrame,
  type DefenseScene,
} from "./scene-parts.ts";

const CENTER = { x: ARENA.width / 2, y: 290 };
const DEFENDER_SIZE = 150;
const RING = { x: 88, y: 84 };
const TEETH = 8;
const TOOTH_GAP = 84;
const GUM_DEPTH = 62;
const CLOSED_REACH = 18;
const OPEN_REACH = 165;
const BLOCK_FLASH_MS = 250;
const PROPPED_GAP = 0.5;
const OPENING_EASE = 0.25;
const RING_DASHES = 12;

export function createBiteScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  const layout = biteLayout(setup);
  const view = new Container();
  const jaws = new Graphics();
  const ring = new Graphics();
  const defenders = createDefenders(setup, cast, DEFENDER_SIZE);
  const now = createLabel(44, PALETTE.goodRing);
  const fake = createLabel(38, PALETTE.fakeRing);
  let shownGap = 1;
  defenders.stand(layout.defenderId, { x: CENTER.x, y: CENTER.y + 72 });
  view.addChild(drawMouth(), defenders.view, jaws, ring, now.view, fake.view);

  function easedGap(cue: SnapCue | undefined, blocked: boolean): number {
    const wanted = blocked ? Math.max(PROPPED_GAP, jawGap(cue)) : jawGap(cue);
    shownGap = wanted < shownGap ? wanted : shownGap + (wanted - shownGap) * OPENING_EASE;
    return shownGap;
  }

  function showCue(cue: SnapCue | undefined, settled: boolean, blocked: boolean) {
    ring.clear();
    now.hide();
    fake.hide();
    if (blocked) {
      drawRing(ring, 1, 14, PALETTE.shieldRing);
      return;
    }
    if (cue === undefined || settled) {
      return;
    }
    const above = { x: CENTER.x, y: CENTER.y - 122 };
    if (cue.broken) {
      drawBrokenRing(ring);
      fake.show("FAKE!", above);
      return;
    }
    drawRing(ring, 1, 5, PALETTE.title);
    drawRing(ring, 1 + cue.left * 1.6, 11, cue.ready ? PALETTE.goodRing : PALETTE.closingRing);
    if (cue.ready) {
      now.show("NOW!", above);
    }
  }

  return {
    view,
    placeOf: () => ({ x: CENTER.x, y: CENTER.y - 60 }),
    hop: (clockMs) => defenders.hop(clockMs),
    react: (verdict, clockMs) => defenders.react(verdict, clockMs),
    render(frame) {
      const cue = snapCue(layout, frame.nowMs);
      const blocked = wasJustBlocked(frame);
      const settled = frame.verdicts.some(
        ({ beat, tone }) => beat === cue?.beat && tone !== "slip",
      );
      drawJaws(jaws, easedGap(cue, blocked), dragonColor(setup));
      showCue(cue, settled, blocked);
      defenders.animate(frame.clockMs);
    },
  };
}

function wasJustBlocked({ nowMs, verdicts }: DefenseFrame): boolean {
  return verdicts.some(({ tone, atMs }) => tone === "good" && nowMs - atMs < BLOCK_FLASH_MS);
}

function drawMouth(): Graphics {
  return new Graphics()
    .rect(0, 0, ARENA.width, ARENA.height)
    .fill(PALETTE.mouth)
    .ellipse(CENTER.x, CENTER.y + 130, 240, 70)
    .fill(PALETTE.tongue)
    .stroke({ width: 7, color: PALETTE.ink });
}

function drawJaws(jaws: Graphics, gap: number, color: number) {
  const reach = CLOSED_REACH + gap * OPEN_REACH;
  jaws.clear();
  drawJaw(jaws, CENTER.y - reach, -1, color);
  drawJaw(jaws, CENTER.y + reach, 1, color);
}

function drawJaw(jaws: Graphics, tipsY: number, side: number, color: number) {
  const gum = tipsY + side * GUM_DEPTH;
  const outline = { width: 7, color: PALETTE.ink, join: "round" } as const;
  for (let tooth = 0; tooth < TEETH; tooth++) {
    const x = CENTER.x + (tooth - (TEETH - 1) / 2) * TOOTH_GAP;
    jaws
      .poly([x - 40, gum + side * 8, x, tipsY, x + 40, gum + side * 8])
      .fill(PALETTE.tooth)
      .stroke(outline);
  }
  const back = gum + side * 460;
  jaws
    .poly([70, gum, 890, gum, 1000, gum + side * 90, 1000, back, -40, back, -40, gum + side * 90])
    .fill(color)
    .stroke(outline);
  if (side < 0) {
    for (const x of [CENTER.x - 70, CENTER.x + 70]) {
      jaws.ellipse(x, gum - 34, 17, 11).fill(PALETTE.ink);
    }
  }
}

function drawRing(ring: Graphics, scale: number, width: number, color: number) {
  ring.ellipse(CENTER.x, CENTER.y, RING.x * scale, RING.y * scale).stroke({ width, color });
}

function drawBrokenRing(ring: Graphics) {
  const radius = RING.x * 1.7;
  for (let dash = 0; dash < RING_DASHES; dash++) {
    const from = (dash / RING_DASHES) * Math.PI * 2;
    const to = from + Math.PI / RING_DASHES;
    ring
      .moveTo(CENTER.x + Math.cos(from) * radius, CENTER.y + Math.sin(from) * radius)
      .arc(CENTER.x, CENTER.y, radius, from, to)
      .stroke({ width: 7, color: PALETTE.fakeRing });
  }
}
