import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { MinigameStep } from "../../src/game/minigames/minigame.ts";
import { createReplay } from "../../src/client/replay.ts";

function recordingTarget() {
  const calls: string[] = [];
  return {
    calls,
    target: {
      input: (event: { kind: string; atMs: number }) => calls.push(`${event.kind}@${event.atMs}`),
      advanceTo: (nowMs: number) => calls.push(`advance@${nowMs}`),
    },
  };
}

const STEPS: MinigameStep[] = [
  { kind: "advance", atMs: 10 },
  { kind: "press", atMs: 12, position: { x: 1, y: 2 } },
  { kind: "key", atMs: 11, key: "a" },
  { kind: "advance", atMs: 20 },
];

describe("replay", () => {
  test("steps play in the order they were recorded, up to the given time", () => {
    const { calls, target } = recordingTarget();
    const replay = createReplay(target);
    replay.receive(STEPS);
    replay.playUntil(15);
    assert.deepEqual(calls, ["advance@10", "press@12", "key@11"]);
    assert.equal(replay.isDrained(), false);
  });

  test("a step waits until its time comes", () => {
    const { calls, target } = recordingTarget();
    const replay = createReplay(target);
    replay.receive(STEPS);
    replay.playUntil(5);
    assert.deepEqual(calls, []);
  });

  test("after the last step the replay is drained", () => {
    const { calls, target } = recordingTarget();
    const replay = createReplay(target);
    replay.receive(STEPS);
    replay.playUntil(25);
    assert.equal(calls.length, 4);
    assert.equal(replay.isDrained(), true);
  });
});
