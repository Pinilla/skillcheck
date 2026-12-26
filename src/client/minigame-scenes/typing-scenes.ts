import type { Effects } from "../../game/effects.ts";
import type { TypingBurstLayout, TypingBurstState } from "../../game/minigames/typing-burst.ts";
import type { TypingLineLayout, TypingLineState } from "../../game/minigames/typing-line.ts";
import {
  ALLY_POSITION,
  type IncomingWord,
  type IncomingWordState,
  type IncomingWordStatus,
  type TypingDefenseLayout,
  type TypingDefenseState,
} from "../../game/minigames/typing-defense.ts";
import { createActor } from "../art/actor.ts";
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
import { DRAGON_CLIPS, createDragon } from "../art/dragon.ts";
import { createEffects } from "../art/effects.ts";
import { createHero } from "../art/heroes.ts";
import { TROLL_CLIPS } from "../art/troll.ts";
import { drawPlainWords, drawTyped, widthOf, wrappedLines } from "../art/words.ts";
import type { MinigameScene } from "./minigame-scene.ts";

const TYPO_MS = 220;
const PAPER = "#fff4dc";
const ON_PAPER = { typed: "#2f9e4f", next: "#e0651a", rest: INK };
const ON_FIRE = { typed: "#2f8a3f", next: "#c2261f", rest: INK };
const BLIND_LINE = { afterMs: 1200, ahead: 3, faded: 0.06 };
const BLIND_BURST_FADED = 0.12;
const BLIND_WORDS_BELOW_X = 520;
const SPEECH = { size: 34, widest: 700, lineHeight: 48, y: 96 };
const TALK_MS = 110;
const POUND_SHAKE = 9;
const SIGNAL_MS = 700;
const SPIT_FADE = 0.95;

function isTypo({ msSinceLastTypo }: { msSinceLastTypo: number | undefined }): boolean {
  return msSinceLastTypo !== undefined && msSinceLastTypo < TYPO_MS;
}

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
  brush.fused([bubble, pointer], PAPER);
  const ahead = fading ? BLIND_LINE.ahead : 1;
  let before = 0;
  lines.forEach((line, index) => {
    const typedHere = clampTo(line.length, state.typedCount - before);
    const nextHere = clampTo(line.length, state.typedCount + ahead - before);
    drawTyped(
      ctx,
      {
        typed: layout.text.slice(before, before + typedHere),
        next: line.slice(typedHere, nextHere),
        rest: line.slice(nextHere),
        typo: isTypo(state),
      },
      at(left + 38, top + 20 + SPEECH.lineHeight * (index + 0.5)),
      { size: SPEECH.size, colors: ON_PAPER, faded: fading ? BLIND_LINE.faded : 1 },
    );
    before += line.length;
  });
}

function clampTo(most: number, value: number): number {
  return Math.min(most, Math.max(0, value));
}

export function createGuardScene(
  layout: TypingDefenseLayout,
  effects: Effects,
): MinigameScene<TypingDefenseState> {
  const blind = effects.has("blind");
  const particles = createEffects();
  const troll = createHero("troll", { place: at(66, 468), scale: 1.25 });
  const ally = createHero("surgeon", { place: at(ALLY_POSITION.x + 44, 500), scale: 0.86 });
  let spitting = 0;
  const dragon = createActor({
    character: createDragon(),
    place: at(1000, 500),
    scale: 0.94,
    posture: () => {
      spitting *= SPIT_FADE;
      return { jaw: spitting * 0.6, headX: -spitting * 30, headY: 24, brow: 1 };
    },
  });
  const seen: IncomingWordStatus[] = layout.words.map(() => "waiting");

  function react(state: TypingDefenseState, clockMs: number) {
    state.words.forEach(({ status, position }, index) => {
      if (status === seen[index]) {
        return;
      }
      seen[index] = status;
      if (status === "flying") {
        spitting = 1;
      } else if (status === "blocked") {
        particles.impact(position, clockMs, 58);
        particles.dust(position, clockMs);
        troll.play(TROLL_CLIPS.swat(), clockMs);
      } else if (status === "through") {
        particles.impact(ally.pointAt(0, -90), clockMs, 70);
        ally.hurt(clockMs);
      }
    });
  }

  return {
    hud: (state) => ({
      timeLeft:
        1 -
        state.words.filter(({ status }) => /blocked|through/.test(status)).length /
          state.words.length,
      hint: blind ? "Blind: words show up late" : "Type the words before they land",
    }),
    draw(ctx, state, clockMs) {
      react(state, clockMs);
      sharedCave().drawBehind(ctx, clockMs);
      for (const actor of [dragon, troll, ally]) {
        actor.draw(ctx, clockMs);
      }
      layout.words.forEach((incoming, index) => {
        const word = state.words[index];
        if (word?.status === "flying" && (!blind || word.position.x < BLIND_WORDS_BELOW_X)) {
          drawFireball(ctx, incoming, word, clockMs + index * 70, {
            locked: state.lockedIndex === index,
            typo: isTypo(state),
          });
        }
      });
      particles.draw(ctx, clockMs);
    },
  };
}

function drawFireball(
  ctx: Canvas,
  { text, shownText }: IncomingWord,
  { position, typed }: IncomingWordState,
  clockMs: number,
  { locked, typo }: { locked: boolean; typo: boolean },
) {
  const size = 27;
  const width = widthOf(ctx, shownText, size);
  const half = width / 2 + 22;
  const brush = createBrush(ctx);
  const lick = (shift: number) => Math.sin(clockMs / 70 + shift) * 7;
  ctx.save();
  ctx.translate(position.x, position.y);
  const flame = svg(
    `M${-half} 0 Q${-half} -29 ${-half + 30} -29 H${half - 6} Q${half + 24} ${-30 + lick(0)} ${half + 52} ${-24 + lick(1)} Q${half + 32} -10 ${half + 74} ${lick(2)} Q${half + 32} 10 ${half + 50} ${25 + lick(3)} Q${half + 20} ${30 + lick(4)} ${half - 6} 29 H${-half + 30} Q${-half} 29 ${-half} 0 z`,
  );
  brush.solid(flame, "#f2702a");
  const core = new Path2D();
  core.roundRect(-half + 7, -20, half * 2 - 8, 40, 20);
  brush.flat(core, "#ffd65c");
  if (locked) {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4;
    ctx.stroke(core);
  }
  drawTyped(
    ctx,
    {
      typed: text.slice(0, typed),
      next: locked ? shownText.slice(typed, typed + 1) : "",
      rest: shownText.slice(locked ? typed + 1 : typed),
      typo: locked && typo,
    },
    at(-width / 2, 0),
    { size, colors: ON_FIRE },
  );
  ctx.restore();
}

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
    brush.solid(oval(x, y, 5), "#aab4c8");
  }
  const width = widthOf(ctx, shown, 50);
  const next = state.typedInWord + (state.phase === "smashing" ? 1 : 0);
  drawTyped(
    ctx,
    {
      typed: actual.slice(0, state.typedInWord),
      next: shown.slice(state.typedInWord, next),
      rest: shown.slice(next),
      typo: isTypo(state),
    },
    at(480 - width / 2, 160),
    {
      size: 50,
      colors: { typed: "#1f6b33", next: "#fff4c9", rest: INK },
      faded: blind ? BLIND_BURST_FADED : 1,
    },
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
  drawPlainWords(ctx, text, at(480, 240), { size: 22, color: "#cbb8dc" });
  ctx.globalAlpha = 1;
}
