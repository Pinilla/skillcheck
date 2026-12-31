import type { MinigameStep } from "../game/minigames/minigame.ts";
import type { MinigameSession } from "./minigame-session.ts";

export function recordSteps(
  session: MinigameSession,
  onSteps: (steps: MinigameStep[]) => void,
): MinigameSession {
  let pending: MinigameStep[] = [];
  return {
    ...session,
    input(event) {
      pending.push(event);
      session.input(event);
    },
    advanceTo(nowMs) {
      pending.push({ kind: "advance", atMs: nowMs });
      session.advanceTo(nowMs);
      onSteps(pending);
      pending = [];
    },
  };
}
