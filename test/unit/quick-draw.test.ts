import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { abilityById } from "../../src/game/abilities.ts";
import { mirroredVertically } from "../../src/game/arena.ts";
import { NO_EFFECTS, type Effects } from "../../src/game/effects.ts";
import {
  DRAW_AREA,
  createQuickDraw,
  quickDrawLayout,
  quickDrawRadius,
  type QuickDrawSettings,
} from "../../src/game/minigames/quick-draw.ts";

const SEED = 99;
const START_MS = 10_000;
const SETTINGS = quickDrawSettings();
const LAYOUT = quickDrawLayout(SETTINGS, SEED);
const DRAW_AT_MS = START_MS + LAYOUT.drawDelayMs;

function quickDrawSettings(): QuickDrawSettings {
  const minigame = abilityById("quick-draw")?.minigame;
  assert.equal(minigame?.kind, "quick-draw");
  return minigame.settings;
}

function texts(game: ReturnType<typeof startQuickDraw>): string[] {
  return game.state().events.map((event) => event.text);
}

function offTarget(radiusFraction: number) {
  const radius = quickDrawRadius(LAYOUT, SETTINGS.bestReactionMs);
  return { x: LAYOUT.target.x + radius * radiusFraction, y: LAYOUT.target.y };
}

function startQuickDraw(effects: Effects = NO_EFFECTS) {
  return createQuickDraw(SETTINGS, SEED, effects, START_MS);
}

describe("quick draw", () => {
  test("the same seed always gives the same delay and target", () => {
    assert.deepEqual(quickDrawLayout(SETTINGS, 5), quickDrawLayout(SETTINGS, 5));
  });

  test("the target always appears inside the central draw area", () => {
    for (let seed = 0; seed < 50; seed++) {
      const { target } = quickDrawLayout(SETTINGS, seed);
      assert.ok(target.x >= DRAW_AREA.left && target.x <= DRAW_AREA.right);
      assert.ok(target.y >= DRAW_AREA.top && target.y <= DRAW_AREA.bottom);
    }
  });

  test("the signal comes within the ability's delay range", () => {
    for (let seed = 0; seed < 50; seed++) {
      const delay = quickDrawLayout(SETTINGS, seed).drawDelayMs;
      assert.ok(delay >= SETTINGS.minDelayMs && delay <= SETTINGS.maxDelayMs);
    }
  });

  test("the phase turns to draw when the signal comes", () => {
    const game = startQuickDraw();
    game.advanceTo(DRAW_AT_MS - 1);
    assert.equal(game.state().phase, "steady");
    game.advanceTo(DRAW_AT_MS);
    assert.equal(game.state().phase, "draw");
  });

  test("shooting before the signal is a misfire", () => {
    const game = startQuickDraw();
    game.input({ kind: "press", atMs: DRAW_AT_MS - 1, position: LAYOUT.target });
    assert.equal(game.result()?.summary, "Drew before the signal.");
  });

  test("a bullseye at the best reaction time scores 1", () => {
    const game = startQuickDraw();
    game.input({
      kind: "press",
      atMs: DRAW_AT_MS + SETTINGS.bestReactionMs,
      position: LAYOUT.target,
    });
    assert.deepEqual(game.result(), { failed: false, score: 1, summary: "Bullseye in 450 ms." });
  });

  test("a fast hit on the middle ring scores 0.85", () => {
    const game = startQuickDraw();
    game.input({
      kind: "press",
      atMs: DRAW_AT_MS + SETTINGS.bestReactionMs,
      position: offTarget(0.5),
    });
    assert.deepEqual(game.result(), {
      failed: false,
      score: 0.85,
      summary: "Middle ring in 450 ms.",
    });
  });

  test("a fast hit on the outer ring scores 0.7", () => {
    const game = startQuickDraw();
    game.input({
      kind: "press",
      atMs: DRAW_AT_MS + SETTINGS.bestReactionMs,
      position: offTarget(0.9),
    });
    assert.equal(game.result()?.score, 0.7);
  });

  test("a hit halfway between the best and worst reaction scores 0.5", () => {
    const game = startQuickDraw();
    const halfway = (SETTINGS.bestReactionMs + SETTINGS.worstReactionMs) / 2;
    game.input({ kind: "press", atMs: DRAW_AT_MS + halfway, position: LAYOUT.target });
    assert.equal(game.result()?.score, 0.5);
  });

  test("the target rushes up after the signal and then falls away", () => {
    const radiusAfter = (share: number) =>
      quickDrawRadius(LAYOUT, SETTINGS.worstReactionMs * share);
    assert.ok(radiusAfter(0) < radiusAfter(0.5));
    assert.ok(radiusAfter(0.5) > radiusAfter(1));
  });

  test("a shot outside the target misses", () => {
    const game = startQuickDraw();
    const wide = { x: LAYOUT.target.x + SETTINGS.targetRadius + 1, y: LAYOUT.target.y };
    game.input({ kind: "press", atMs: DRAW_AT_MS + 500, position: wide });
    assert.equal(game.result()?.summary, "Missed the target.");
  });

  test("waiting past the worst reaction time fails", () => {
    const game = startQuickDraw();
    game.advanceTo(DRAW_AT_MS + SETTINGS.worstReactionMs + 1);
    assert.equal(game.result()?.summary, "Too slow. The target got away.");
  });

  test("a bullseye logs the speed, the ring and the efficiency", () => {
    const game = startQuickDraw();
    game.input({
      kind: "press",
      atMs: DRAW_AT_MS + SETTINGS.bestReactionMs,
      position: LAYOUT.target,
    });
    assert.deepEqual(texts(game), ["Speed 100", "Bullseye ×1", "Efficiency 100"]);
  });

  test("a middle ring hit logs its multiplier and the reduced efficiency", () => {
    const game = startQuickDraw();
    game.input({
      kind: "press",
      atMs: DRAW_AT_MS + SETTINGS.bestReactionMs,
      position: offTarget(0.5),
    });
    assert.deepEqual(texts(game), ["Speed 100", "Middle ring ×0.85", "Efficiency 85"]);
    assert.equal(game.state().efficiency, 85);
  });

  test("a misfire is logged as a loss", () => {
    const game = startQuickDraw();
    game.input({ kind: "press", atMs: DRAW_AT_MS - 1, position: LAYOUT.target });
    assert.deepEqual(texts(game), ["Misfire!"]);
    assert.equal(game.state().events[0]?.tone, "loss");
  });

  test("efficiency drains through the reaction window after the signal", () => {
    const game = startQuickDraw();
    game.advanceTo(DRAW_AT_MS - 1);
    assert.equal(game.state().efficiency, 100);
    game.advanceTo(DRAW_AT_MS + (SETTINGS.bestReactionMs + SETTINGS.worstReactionMs) / 2);
    assert.equal(game.state().efficiency, 50);
  });

  test("confused flips the aim top to bottom", () => {
    const game = startQuickDraw(new Set(["confused"]));
    game.input({
      kind: "press",
      atMs: DRAW_AT_MS + 600,
      position: mirroredVertically(LAYOUT.target),
    });
    assert.equal(game.result()?.failed, false);
  });
});
