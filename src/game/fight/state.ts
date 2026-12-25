import type { ClassId } from "../abilities.ts";
import { ALL_EFFECTS, type Effect } from "../effects.ts";
import type { Point } from "../geometry.ts";
import type { ScoringTone } from "../minigames/minigame.ts";
import type { Facing } from "./board.ts";
import { creditPrevention, statsOf, type DamageSource, type FighterStats } from "./stats.ts";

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
  guardedBy: string | undefined;
  shield: number;
  shieldFrom: string | undefined;
  hitBack: number;
  mending: Mending | undefined;
  boost: number;
  debuffs: Record<Effect, number>;
  revived: boolean;
};

export type Mending = {
  perTurn: number;
  turnsLeft: number;
  from: string;
};

export type Imp = {
  id: string;
  tile: Point;
  health: number;
  maxHealth: number;
};

export type DragonState = {
  corner: Point;
  facing: Facing;
  health: number;
  maxHealth: number;
  weakening: number;
  weakenedBy: string | undefined;
  flame: Point[];
  staggered: boolean;
  staggeredBy: string | undefined;
  turnsTaken: number;
  enraged: boolean;
};

export type FightOutcome = "won" | "lost";

export type FightState = {
  round: number;
  activeId: string | undefined;
  actionPoints: number;
  abilityUsed: boolean;
  fighters: Fighter[];
  dragon: DragonState;
  imps: Imp[];
  nextImpNumber: number;
  rubble: Point[];
  debris: Point[];
  outcome: FightOutcome | undefined;
  stats: Record<string, FighterStats>;
  enragedAtRound: number | undefined;
};

export type Harm = {
  base: number;
  source: DamageSource;
};

export type FightSound =
  | "step"
  | "stomp"
  | "hit"
  | "hurt"
  | "bite"
  | "whip"
  | "roar"
  | "breath"
  | "flame"
  | "choke"
  | "crack"
  | "debris"
  | "heal"
  | "shield"
  | "cheer"
  | "jeer"
  | "weaken"
  | "imps"
  | "poof"
  | "down"
  | "revive"
  | "fail"
  | "victory"
  | "defeat";

export type FightEvent = {
  text: string;
  tone: ScoringTone;
  tile: Point | undefined;
  popup: string | undefined;
  sound: FightSound | undefined;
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
  sound?: FightSound;
  brief?: boolean;
};

export type Note = (text: string, details?: EventDetails) => void;

const HARM_SOUNDS: Record<DamageSource, FightSound> = {
  bite: "bite",
  tail: "whip",
  flame: "hurt",
  debris: "hurt",
  imps: "hurt",
};

export function dragonCenter(dragon: DragonState): Point {
  return { x: dragon.corner.x + 1, y: dragon.corner.y + 1 };
}

export function livingFighters(state: FightState): Fighter[] {
  return state.fighters.filter((fighter) => !fighter.downed);
}

export function activeDebuffs(fighter: Fighter): Effect[] {
  return ALL_EFFECTS.filter((effect) => fighter.debuffs[effect] > 0);
}

export function noDebuffs(): Record<Effect, number> {
  return { confused: 0, blind: 0 };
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
      sound: details.sound,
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
  fighter.boost = 0;
  fighter.debuffs = noDebuffs();
  fighter.mending = undefined;
  dropProtection(fighter);
  statsOf(draft, fighter.id).timesDowned += 1;
  note(`${fighter.name} is down!`, {
    tone: "loss",
    tile: fighter.tile,
    popup: "DOWN",
    sound: "down",
  });
  if (livingFighters(draft).length === 0) {
    draft.outcome = "lost";
    draft.activeId = undefined;
    note("Everyone is down. The dragon wins.", { tone: "loss", sound: "defeat" });
  }
}

export function hurtFighter(
  draft: FightState,
  fighter: Fighter,
  harm: Harm,
  note: Note,
  describe: (amount: number) => string,
) {
  const weakening = harm.source === "imps" ? 0 : draft.dragon.weakening;
  const afterWeakening = harm.base * (1 - weakening);
  const afterBlock = Math.round(afterWeakening * (1 - fighter.block));
  const absorbed = Math.min(fighter.shield, afterBlock);
  const amount = afterBlock - absorbed;
  fighter.shield -= absorbed;
  creditPrevention(
    draft,
    weakening > 0 ? draft.dragon.weakenedBy : undefined,
    harm.base - afterWeakening,
  );
  creditPrevention(draft, fighter.guardedBy, afterWeakening - afterBlock);
  creditPrevention(draft, fighter.shieldFrom, absorbed);
  fighter.health = Math.max(0, fighter.health - amount);
  statsOf(draft, fighter.id).damageTaken[harm.source] += amount;
  const soaked = absorbed > 0 ? ` The shield soaks up ${absorbed}.` : "";
  note(`${describe(amount)}${soaked}`, {
    tone: "loss",
    tile: fighter.tile,
    popup: `-${amount}`,
    sound: HARM_SOUNDS[harm.source],
  });
  if (fighter.health === 0) {
    knockOut(draft, fighter, note);
  }
}

export function dropProtection(fighter: Fighter) {
  fighter.block = 0;
  fighter.guardedBy = undefined;
  fighter.shield = 0;
  fighter.shieldFrom = undefined;
  fighter.hitBack = 0;
}

export function healFighter(
  draft: FightState,
  healerId: string,
  target: Fighter,
  amount: number,
): number {
  const healed = Math.min(target.maxHealth - target.health, amount);
  target.health += healed;
  const stats = statsOf(draft, healerId);
  stats.healing += healed;
  return healed;
}
