import type { ScoringTone } from "./minigame.ts";

export type Judgement = "perfect" | "great" | "good" | "miss";

export type JudgementRule = {
  judgement: Judgement;
  value: number;
  tone: ScoringTone;
  text: string;
};

export type TimingWindow = { windowMs: number; value: number };

export type TimingWindows = Record<Exclude<Judgement, "miss">, TimingWindow>;

export type JudgedBeats = {
  isInReach(index: number, nowMs: number): boolean;
  judge(index: number, nowMs: number): JudgementRule;
  missPassed(nowMs: number): number[];
  isDone(): boolean;
  totalValue(valueOfOpenBeat: number): number;
  judgements(): (Judgement | undefined)[];
};

export const MISS: JudgementRule = { judgement: "miss", value: 0, tone: "loss", text: "Miss" };

export function widestWindowMs({ good }: TimingWindows): number {
  return good.windowMs;
}

export function createJudgedBeats(beatsMs: readonly number[], windows: TimingWindows): JudgedBeats {
  const judged: (JudgementRule | undefined)[] = beatsMs.map(() => undefined);
  const reachMs = widestWindowMs(windows);

  function offsetFrom(index: number, nowMs: number): number {
    return Math.abs((beatsMs[index] ?? Infinity) - nowMs);
  }

  return {
    isInReach: (index, nowMs) => judged[index] === undefined && offsetFrom(index, nowMs) <= reachMs,
    judge(index, nowMs) {
      const rule = ruleFor(offsetFrom(index, nowMs), windows);
      judged[index] = rule;
      return rule;
    },
    missPassed(nowMs) {
      const passed = [...beatsMs.keys()].filter(
        (index) => judged[index] === undefined && nowMs > (beatsMs[index] ?? Infinity) + reachMs,
      );
      for (const index of passed) {
        judged[index] = MISS;
      }
      return passed;
    },
    isDone: () => judged.every((rule) => rule !== undefined),
    totalValue: (valueOfOpenBeat) =>
      judged.reduce((total, rule) => total + (rule?.value ?? valueOfOpenBeat), 0),
    judgements: () => judged.map((rule) => rule?.judgement),
  };
}

function ruleFor(offsetMs: number, { perfect, great, good }: TimingWindows): JudgementRule {
  if (offsetMs <= perfect.windowMs) {
    return { judgement: "perfect", value: perfect.value, tone: "gain", text: "Perfect" };
  }
  if (offsetMs <= great.windowMs) {
    return { judgement: "great", value: great.value, tone: "gain", text: "Great" };
  }
  if (offsetMs <= good.windowMs) {
    return { judgement: "good", value: good.value, tone: "neutral", text: "Good" };
  }
  return MISS;
}
