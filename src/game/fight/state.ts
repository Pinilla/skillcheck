import type { ClassId } from "../abilities.ts";
import type { Point } from "../geometry.ts";
import type { ScoringTone } from "../minigames/minigame.ts";
import type { Facing } from "./board.ts";

export type Fighter = {
  id: string;
  name: string;
  classId: ClassId;
  tile: Point;
  health: number;
  maxHealth: number;
  downed: boolean;
  taunting: number;
  block: number;
  boost: number;
};

export type DragonState = {
  corner: Point;
  facing: Facing;
  health: number;
  maxHealth: number;
  weakening: number;
};

export type FightOutcome = "won" | "lost";

export type FightState = {
  round: number;
  activeId: string | undefined;
  actionPoints: number;
  abilityUsed: boolean;
  fighters: Fighter[];
  dragon: DragonState;
  outcome: FightOutcome | undefined;
};

export type FightEvent = {
  text: string;
  tone: ScoringTone;
  tile: Point | undefined;
  popup: string | undefined;
  brief: boolean;
  after: FightState;
};

export type FightUpdate = {
  state: FightState;
  events: FightEvent[];
};

export type FightRefusal = { refused: string };

export type EventDetails = {
  tone?: ScoringTone;
  tile?: Point;
  popup?: string;
  brief?: boolean;
};

export type Note = (text: string, details?: EventDetails) => void;

export function dragonCenter(dragon: DragonState): Point {
  return { x: dragon.corner.x + 1, y: dragon.corner.y + 1 };
}

export function livingFighters(state: FightState): Fighter[] {
  return state.fighters.filter((fighter) => !fighter.downed);
}

export function fighterById(state: FightState, id: string | undefined): Fighter | undefined {
  return state.fighters.find((fighter) => fighter.id === id);
}

export function recordChanges(
  state: FightState,
  work: (draft: FightState, note: Note) => void,
): FightUpdate {
  const draft = structuredClone(state);
  const events: FightEvent[] = [];
  work(draft, (text, details = {}) => {
    events.push({
      text,
      tone: details.tone ?? "neutral",
      tile: details.tile,
      popup: details.popup,
      brief: details.brief ?? false,
      after: structuredClone(draft),
    });
  });
  return { state: draft, events };
}

export function knockOut(draft: FightState, fighter: Fighter, note: Note) {
  fighter.health = 0;
  fighter.downed = true;
  fighter.taunting = 0;
  fighter.block = 0;
  fighter.boost = 0;
  note(`${fighter.name} is down!`, { tone: "loss", tile: fighter.tile, popup: "DOWN" });
  if (livingFighters(draft).length === 0) {
    draft.outcome = "lost";
    draft.activeId = undefined;
    note("Everyone is down. The dragon wins.", { tone: "loss" });
  }
}
