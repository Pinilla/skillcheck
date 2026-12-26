import type { Effects } from "../../game/effects.ts";
import {
  ALLY_POSITION,
  type IncomingWord,
  type IncomingWordState,
  type IncomingWordStatus,
  type TypingDefenseLayout,
  type TypingDefenseState,
} from "../../game/minigames/typing-defense.ts";
import { createActor } from "../art/actor.ts";
import { INK, at, createBrush, svg, type Canvas } from "../art/brush.ts";
import { sharedCave } from "../art/cave.ts";
import { createDragon } from "../art/dragon.ts";
import { createEffects } from "../art/effects.ts";
import { createHero } from "../art/heroes.ts";
import { TROLL_CLIPS } from "../art/troll.ts";
import { drawTyped, widthOf } from "../art/words.ts";
import type { MinigameScene } from "./minigame-scene.ts";

const ON_FIRE = { typed: "#2f8a3f", next: "#c2261f", rest: INK };
const BLIND_WORDS_BELOW_X = 520;
const SPIT_FADE = 0.95;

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
            msSinceTypo: state.msSinceLastTypo,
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
  { locked, msSinceTypo }: { locked: boolean; msSinceTypo: number | undefined },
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
      msSinceTypo: locked ? msSinceTypo : undefined,
    },
    at(-width / 2, 0),
    { size, colors: ON_FIRE },
  );
  ctx.restore();
}
