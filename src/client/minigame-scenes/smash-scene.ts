import type { Effects } from "../../game/effects.ts";
import type { TypingBurstLayout, TypingBurstState } from "../../game/minigames/typing-burst.ts";
import {
  INK,
  at,
  blob,
  createBrush,
  oval,
  polygon,
  svg,
  tube,
  type Brush,
  type Canvas,
  type Corner,
} from "../art/brush.ts";
import { sharedCave } from "../art/cave.ts";
import { LILAC, STEEL } from "../art/colors.ts";
import { createEffects } from "../art/effects.ts";
import { createHero } from "../art/heroes.ts";
import { TROLL_CLIPS } from "../art/troll.ts";
import { drawPlainWords, drawTyped, widthOf } from "../art/words.ts";
import type { MinigameScene } from "./minigame-scene.ts";

const ON_WOOD = { typed: "#1f6b33", next: "#fff4c9", rest: INK };
const BLIND_WORD_FADED = 0.12;
const POUND_SHAKE = 9;
const SIGNAL_MS = 700;

export function createSmashScene(
  layout: TypingBurstLayout,
  effects: Effects,
): MinigameScene<TypingBurstState> {
  const blind = effects.has("blind");
  const particles = createEffects();
  const troll = createHero("troll", { place: at(236, 512), scale: 1.42 });
  let wordsSeen = 0;
  let poundedAtMs = -Infinity;

  function pound(clockMs: number) {
    const land = (nowMs: number) => {
      poundedAtMs = nowMs;
      particles.impact(at(492, 400), nowMs, 88);
      particles.dust(at(470, 512), nowMs);
      particles.shake(nowMs, POUND_SHAKE);
    };
    troll.play(TROLL_CLIPS.pound([{ at: 150, run: land }]), clockMs);
  }

  return {
    hud: (state) => ({
      timeLeft: state.msLeft / state.durationMs,
      hint: "Type the word on the plank",
      signal: smashSignal(state),
    }),
    draw(ctx, state, clockMs) {
      if (state.wordIndex > wordsSeen) {
        wordsSeen = state.wordIndex;
        pound(clockMs);
      }
      const shake = particles.shakeOffset(clockMs);
      ctx.save();
      ctx.translate(shake.x, shake.y);
      sharedCave().drawBehind(ctx, clockMs);
      drawDragonFoot(ctx, Math.max(0, 1 - (clockMs - poundedAtMs) / 260), wordsSeen, clockMs);
      troll.draw(ctx, clockMs);
      particles.draw(ctx, clockMs);
      ctx.restore();
      drawWordPlank(ctx, layout, state, blind);
    },
  };
}

function smashSignal({ phase, durationMs, msLeft }: TypingBurstState): string {
  if (phase === "ready") {
    return "Ready...";
  }
  return phase === "smashing" && durationMs - msLeft < SIGNAL_MS ? "SMASH!" : "";
}

const SCALES: readonly Corner[] = [
  [800, 90],
  [860, 130],
  [920, 80],
  [840, 210],
  [910, 230],
  [800, 300],
  [870, 330],
  [740, 380],
  [820, 410],
  [900, 440],
];

function drawDragonFoot(ctx: Canvas, squash: number, pounds: number, clockMs: number) {
  const brush = createBrush(ctx);
  const hide = "#58a846";
  const flat = squash * 26;
  ctx.fillStyle = "rgba(12, 4, 20, 0.4)";
  ctx.fill(oval(700, 516, 270, 20));
  const leg = tube(at(900, -30), at(960, 220), at(770, 420), 330, 220);
  const foot = blob([
    [452 - flat * 0.6, 440 + flat],
    [560, 380 + flat * 0.7],
    [720, 340],
    [900, 380],
    [930, 520],
    [700, 526],
    [440 - flat * 0.6, 524],
  ]);
  drawBump(brush, pounds, flat, clockMs);
  brush.fused([leg, foot], hide);
  for (const [x, y] of SCALES) {
    brush.outline(svg(`M${x - 15} ${y} q15 17 30 0`), 4);
  }
  brush.outline(svg(`M560 ${470 + flat * 0.3} Q600 440 660 446 M640 ${490} Q690 456 750 462`), 5);
  for (const x of [470, 560, 660]) {
    brush.solid(
      svg(
        `M${x - 26} ${496 + flat * 0.3} Q${x - 62} 500 ${x - 68 - flat * 0.4} 530 Q${x - 20} 534 ${x + 14} 520 z`,
      ),
      "#f7ead0",
    );
  }
}

function drawBump(brush: Brush, pounds: number, flat: number, clockMs: number) {
  if (pounds === 0) {
    return;
  }
  const throb = 1 + Math.sin(clockMs / 110) * 0.05;
  const radius = Math.min(62, 22 + pounds * 3) * throb;
  const top = 412 + flat - radius * 0.45;
  brush.solid(oval(530, top, radius, radius * 0.9), "#e8504a");
  brush.flat(oval(512, top - radius * 0.45, radius * 0.22, radius * 0.14), "#ffb3a6");
}

function drawWordPlank(
  ctx: Canvas,
  layout: TypingBurstLayout,
  state: TypingBurstState,
  blind: boolean,
) {
  const brush = createBrush(ctx);
  const shown = (layout.shownWords[state.wordIndex] ?? "").toUpperCase();
  const actual = (layout.words[state.wordIndex] ?? "").toUpperCase();
  const plank = polygon([
    [196, 122],
    [768, 114],
    [776, 206],
    [204, 214],
  ]);
  brush.solid(plank, "#c98a4b");
  brush.outline(svg("M214 144 H300 M640 196 H752 M230 196 H280"), 2.5);
  for (const [x, y] of [
    [216, 134],
    [752, 128],
    [220, 202],
    [758, 194],
  ] as const) {
    brush.solid(oval(x, y, 5), STEEL);
  }
  const width = widthOf(ctx, shown, 50);
  const next = state.typedInWord + (state.phase === "smashing" ? 1 : 0);
  drawTyped(
    ctx,
    {
      typed: actual.slice(0, state.typedInWord),
      next: shown.slice(state.typedInWord, next),
      rest: shown.slice(next),
      msSinceTypo: state.msSinceLastTypo,
    },
    at(480 - width / 2, 160),
    { size: 50, colors: ON_WOOD, faded: blind ? BLIND_WORD_FADED : 1 },
  );
  if (!blind) {
    const upcoming = [1, 2].map(
      (offset) => layout.shownWords[(state.wordIndex + offset) % layout.shownWords.length],
    );
    drawUpcoming(ctx, upcoming.join("   ").toUpperCase());
  }
}

function drawUpcoming(ctx: Canvas, text: string) {
  ctx.globalAlpha = 0.9;
  const width = widthOf(ctx, text, 22) + 40;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(480 - width / 2, 222, width, 34, 17);
  ctx.fill();
  drawPlainWords(ctx, text, at(480, 240), { size: 22, color: LILAC });
  ctx.globalAlpha = 1;
}
