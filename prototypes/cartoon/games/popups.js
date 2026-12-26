import { INK, at } from "../brush.js";
import { createEffects } from "../effects.js";
import { CREAM, GOLD, GREEN, RED, drawWords, widthOf } from "../words.js";

const TONES = { gain: GREEN, loss: RED, neutral: CREAM };
const STACK_GAP = 34;
const MARGIN = 90;
const DEFAULT_PLACE = at(480, 270);
const RESULT_TOP = 418;

export function createPopups() {
  const effects = createEffects();
  const announcements = [];
  let shown = 0;
  return {
    show(events, nowMs) {
      events.slice(shown).forEach(({ text, tone, at: place = DEFAULT_PLACE }, index) => {
        const x = Math.min(960 - MARGIN, Math.max(MARGIN, place.x));
        effects.say(at(x, place.y - index * STACK_GAP), nowMs, text, TONES[tone], 27);
      });
      shown = events.length;
    },
    announce(text, atMs) {
      announcements.push({ text, atMs });
    },
    draw(ctx, nowMs) {
      while (announcements.length > 0 && nowMs >= announcements[0].atMs) {
        effects.say(DEFAULT_PLACE, nowMs, announcements.shift().text, GOLD, 90);
      }
      effects.draw(ctx, nowMs);
    },
  };
}

export function drawResult(ctx, summary, hint) {
  const width = Math.max(widthOf(ctx, summary, 28), widthOf(ctx, hint, 18)) + 80;
  ctx.fillStyle = "#33234c";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(480 - width / 2, RESULT_TOP, width, 104, 24);
  ctx.fill();
  ctx.stroke();
  drawWords(ctx, summary, at(480, RESULT_TOP + 36), { size: 28 });
  drawWords(ctx, hint, at(480, RESULT_TOP + 76), { size: 18, color: GOLD });
}
