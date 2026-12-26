import { clampToUnit } from "../geometry.ts";
import { speedScore } from "./minigame.ts";

export type SurgeonWork = {
  elapsedMs: number;
  parTimeMs: number;
  timeLimitMs: number;
  mistakes: number;
  mistakePenalty: number;
};

const BASE_SCORE_FOR_FINISHING = 0.4;

export function surgeonScore(work: SurgeonWork): number {
  const speed = speedScore(work.elapsedMs, work.parTimeMs, work.timeLimitMs);
  return clampToUnit(
    BASE_SCORE_FOR_FINISHING +
      (1 - BASE_SCORE_FOR_FINISHING) * speed -
      work.mistakePenalty * work.mistakes,
  );
}
