import type { Effects } from "../../game/effects.ts";
import { clamp } from "../../game/geometry.ts";
import type { TypingLineLayout, TypingLineState } from "../../game/minigames/typing-line.ts";
import { createActor } from "../art/actor.ts";
import { INK, at, createBrush, svg, type Canvas } from "../art/brush.ts";
import { sharedCave } from "../art/cave.ts";
import { CREAM } from "../art/colors.ts";
import { DRAGON_CLIPS, createDragon } from "../art/dragon.ts";
import { createHero } from "../art/heroes.ts";
import { drawTyped, widthOf, wrappedLines } from "../art/words.ts";
import type { MinigameScene } from "./minigame-scene.ts";

const ON_PAPER = { typed: "#2f9e4f", next: "#e0651a", rest: INK };
const BLIND_LINE = { afterMs: 1200, ahead: 3, faded: 0.06 };
const SPEECH = { size: 34, widest: 700, lineHeight: 48, y: 96 };
const TALK_MS = 110;

export function createTrashTalkScene(
  layout: TypingLineLayout,
  effects: Effects,
): MinigameScene<TypingLineState> {
  const blind = effects.has("blind");
  let typedSeen = 0;
  let typedAtMs = -Infinity;
  let clock = 0;
  let anger = 0;
  let finished = false;
  const troll = createHero("troll", {
    place: at(170, 520),
    scale: 1.32,
    posture: () => {
      const talking = Math.max(0, 1 - (clock - typedAtMs) / TALK_MS);
      return { jaw: talking * 0.4, handRy: -talking * 26, lean: talking * 0.05 };
    },
  });
  const dragon = createActor({
    character: createDragon(),
    place: at(745, 532),
    scale: 0.84,
    posture: () => ({
      brow: anger,
      headY: 50 - anger * 12,
      jaw: anger * 0.25,
      headX: Math.sin(clock / 28) * anger * 4,
    }),
  });

  function react(state: TypingLineState) {
    if (state.typedCount > typedSeen) {
      typedSeen = state.typedCount;
      typedAtMs = clock;
    }
    anger = state.typedCount / layout.text.length;
    if (state.phase === "finished" && !finished) {
      finished = true;
      const insulted = anger === 1;
      dragon.play(insulted ? DRAGON_CLIPS.hurt(1.4) : DRAGON_CLIPS.roar([]), clock);
      if (insulted) {
        troll.cheer(clock);
      }
    }
  }

  return {
    hud: (state) => ({
      timeLeft: 1 - state.elapsedMs / layout.timeLimitMs,
      hint: state.phase === "reading" ? "Start typing when you're ready" : `Typos ${state.typos}`,
    }),
    draw(ctx, state, clockMs) {
      clock = clockMs;
      react(state);
      sharedCave().drawBehind(ctx, clockMs);
      for (const actor of [dragon, troll]) {
        actor.draw(ctx, clockMs);
      }
      const fading = blind && state.msSinceStart > BLIND_LINE.afterMs;
      drawSpeech(ctx, layout, state, fading);
    },
  };
}

function drawSpeech(
  ctx: Canvas,
  layout: TypingLineLayout,
  state: TypingLineState,
  fading: boolean,
) {
  const lines = wrappedLines(ctx, layout.shownText, SPEECH.size, SPEECH.widest);
  const width = Math.max(...lines.map((line) => widthOf(ctx, line, SPEECH.size))) + 76;
  const height = lines.length * SPEECH.lineHeight + 40;
  const left = 480 - width / 2;
  const top = SPEECH.y - 30;
  const brush = createBrush(ctx);
  const bubble = new Path2D();
  bubble.roundRect(left, top, width, height, 34);
  const pointer = svg(
    `M262 ${top + height - 16} L236 ${top + height + 52} L322 ${top + height - 16} z`,
  );
  brush.fused([bubble, pointer], CREAM);
  const ahead = fading ? BLIND_LINE.ahead : 1;
  let before = 0;
  lines.forEach((line, index) => {
    const typedHere = clamp(state.typedCount - before, 0, line.length);
    const nextHere = clamp(state.typedCount + ahead - before, 0, line.length);
    drawTyped(
      ctx,
      {
        typed: layout.text.slice(before, before + typedHere),
        next: line.slice(typedHere, nextHere),
        rest: line.slice(nextHere),
        msSinceTypo: state.msSinceLastTypo,
      },
      at(left + 38, top + 20 + SPEECH.lineHeight * (index + 0.5)),
      { size: SPEECH.size, colors: ON_PAPER, faded: fading ? BLIND_LINE.faded : 1 },
    );
    before += line.length;
  });
}
