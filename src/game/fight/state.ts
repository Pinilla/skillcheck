import type { ClassId } from "../abilities.ts";
import type { AttackKind, DefenseSetup } from "../defenses/defense.ts";
import { ALL_EFFECTS, type Effect } from "../effects.ts";
import type { ScoringTone } from "../minigames/minigame.ts";
import { listText } from "../wording.ts";
import { creditPrevention, statsOf, type FighterStats } from "./stats.ts";

export const DRAGON_ID = "dragon";

export type Fighter = {
  id: string;
  name: string;
  classId: ClassId;
  health: number;
  maxHealth: number;
  downed: boolean;
  away: boolean;
  block: number;
  guardedBy: string | undefined;
  shield: number;
  shieldFrom: string | undefined;
  hitBack: number;
  mending: Mending | undefined;
  boost: number;
  debuffs: Record<Effect, number>;
  revived: boolean;
  threat: number;
  defendedThisTurn: boolean;
  satOutLastTurn: boolean;
};

export type Mending = {
  perTurn: number;
  turnsLeft: number;
  from: string;
};

export type DragonState = {
  health: number;
  maxHealth: number;
  weakening: number;
  weakenedBy: string | undefined;
  staggered: boolean;
  staggeredBy: string | undefined;
  turnsTaken: number;
  attacksLeft: AttackKind[];
  enraged: boolean;
};

export type PendingDefense = DefenseSetup & { id: number };

export type FightOutcome = "won" | "lost";

export type FightState = {
  seed: number;
  round: number;
  activeId: string | undefined;
  fighters: Fighter[];
  dragon: DragonState;
  defense: PendingDefense | undefined;
  defensesStarted: number;
  outcome: FightOutcome | undefined;
  stats: Record<string, FighterStats>;
  enragedAtRound: number | undefined;
};

export type Harm = {
  base: number;
  source: AttackKind;
};

export type FightSound =
  | "stomp"
  | "hit"
  | "hurt"
  | "bite"
  | "whip"
  | "roar"
  | "choke"
  | "debris"
  | "heal"
  | "shield"
  | "cheer"
  | "jeer"
  | "weaken"
  | "down"
  | "revive"
  | "fail"
  | "crit"
  | "victory"
  | "defeat";

export type Motion = {
  who: string;
  how: "lunge" | "help" | "flinch" | "hop" | "rear";
};

export type FightEvent = {
  text: string;
  tone: ScoringTone;
  at: string | undefined;
  popup: string | undefined;
  sound: FightSound | undefined;
  motions: Motion[];
  after: FightState;
};

export type FightUpdate = {
  state: FightState;
  events: FightEvent[];
};

export type FightRefusal = { refused: string };

export type EventDetails = {
  tone?: ScoringTone;
  at?: string;
  popup?: string;
  sound?: FightSound;
  motions?: Motion[];
};

export type Note = (text: string, details?: EventDetails) => void;

const HARM_SOUNDS: Record<AttackKind, FightSound> = {
  bite: "bite",
  tail: "whip",
  flame: "hurt",
  rocks: "debris",
  imps: "hurt",
};

export function livingFighters(state: FightState): Fighter[] {
  return state.fighters.filter((fighter) => !fighter.downed);
}

export function namesOf(fighters: readonly Fighter[]): string {
  return listText(fighters.map(({ name }) => name));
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
      at: details.at,
      popup: details.popup,
      sound: details.sound,
      motions: details.motions ?? [],
      after: structuredClone(draft),
    });
  });
  return { state: draft, events };
}

export function knockOut(draft: FightState, fighter: Fighter, note: Note) {
  fighter.health = 0;
  fighter.downed = true;
  fighter.boost = 0;
  fighter.debuffs = noDebuffs();
  fighter.mending = undefined;
  dropProtection(fighter);
  statsOf(draft, fighter.id).timesDowned += 1;
  note(`${fighter.name} is down!`, {
    tone: "loss",
    at: fighter.id,
    popup: "DOWN",
    sound: "down",
  });
  if (livingFighters(draft).length === 0) {
    draft.outcome = "lost";
    draft.activeId = undefined;
    draft.defense = undefined;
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
  const weakening = draft.dragon.weakening;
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
    at: fighter.id,
    popup: amount === 0 ? "Blocked!" : `-${amount}`,
    sound: HARM_SOUNDS[harm.source],
    motions: [{ who: fighter.id, how: "flinch" }],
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
