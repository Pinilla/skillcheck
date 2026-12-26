import { CLASS_NAMES, type ClassId } from "../game/abilities.ts";
import type { DefenseMove } from "../game/defenses/defense.ts";
import { ALL_EFFECTS, type Effect } from "../game/effects.ts";
import type { MinigameResult, MinigameStep } from "../game/minigames/minigame.ts";
import type { ClientMessage } from "../game/protocol.ts";

type Fields = Record<string, unknown>;

const MAX_LEAD_TAPS = 64;
const MAX_ITEMS_PER_MESSAGE = 2000;

export function parseClientMessage(text: string): ClientMessage | undefined {
  const fields = parseObject(text);
  if (fields === undefined) {
    return undefined;
  }
  switch (fields.type) {
    case "create-room":
    case "leave":
    case "skip-turn":
      return { type: fields.type };
    case "start-fight":
      return { type: "start-fight", seed: seedIn(fields.seed) };
    case "defense-ready":
    case "defense-done":
      return isFiniteNumber(fields.defenseId)
        ? { type: fields.type, defenseId: fields.defenseId }
        : undefined;
    case "defense-moves":
      return defenseMovesMessage(fields);
    case "fight-ability":
      return fightAbilityMessage(fields);
    case "fight-revive":
      return fightReviveMessage(fields);
    case "hello":
      return helloMessage(fields);
    case "join":
      return joinMessage(fields);
    case "play":
      return playMessage(fields);
    case "revive":
      return reviveMessage(fields);
    case "begin":
      return beginMessage(fields);
    case "steps":
      return stepsMessage(fields);
    case "finish":
      return finishMessage(fields);
    default:
      return undefined;
  }
}

function parseObject(text: string): Fields | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return isObject(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function helloMessage(fields: Fields): ClientMessage | undefined {
  if (typeof fields.room !== "string") {
    return undefined;
  }
  return { type: "hello", room: fields.room.toUpperCase(), playerId: textIn(fields.playerId) };
}

function joinMessage(fields: Fields): ClientMessage | undefined {
  if (typeof fields.name !== "string" || !isClassId(fields.classId)) {
    return undefined;
  }
  return { type: "join", name: fields.name, classId: fields.classId };
}

function playMessage(fields: Fields): ClientMessage | undefined {
  if (typeof fields.actionId !== "string") {
    return undefined;
  }
  return {
    type: "play",
    actionId: fields.actionId,
    effects: effectsIn(fields.effects),
    seed: seedIn(fields.seed),
  };
}

function reviveMessage(fields: Fields): ClientMessage | undefined {
  if (typeof fields.downedId !== "string") {
    return undefined;
  }
  return {
    type: "revive",
    downedId: fields.downedId,
    effects: effectsIn(fields.effects),
    seed: seedIn(fields.seed),
  };
}

function beginMessage(fields: Fields): ClientMessage | undefined {
  if (!isFiniteNumber(fields.turnId) || !isFiniteNumber(fields.startMs)) {
    return undefined;
  }
  return { type: "begin", turnId: fields.turnId, startMs: fields.startMs };
}

function stepsMessage(fields: Fields): ClientMessage | undefined {
  const steps = listIn(fields.steps, isStep);
  if (!isFiniteNumber(fields.turnId) || steps === undefined) {
    return undefined;
  }
  return { type: "steps", turnId: fields.turnId, steps };
}

function finishMessage(fields: Fields): ClientMessage | undefined {
  if (!isFiniteNumber(fields.turnId) || !isResult(fields.result)) {
    return undefined;
  }
  const { failed, score, summary } = fields.result;
  return {
    type: "finish",
    turnId: fields.turnId,
    result: { failed, score, summary },
    leadTaps: leadTapsIn(fields.leadTaps),
  };
}

function defenseMovesMessage(fields: Fields): ClientMessage | undefined {
  const moves = listIn(fields.moves, isDefenseMove);
  if (!isFiniteNumber(fields.defenseId) || moves === undefined) {
    return undefined;
  }
  return { type: "defense-moves", defenseId: fields.defenseId, moves };
}

function isDefenseMove(value: unknown): value is DefenseMove {
  if (!isObject(value) || !isFiniteNumber(value.atMs)) {
    return false;
  }
  switch (value.kind) {
    case "release":
      return true;
    case "press":
    case "aim":
      return isPoint(value.at);
    case "steer":
      return isFiniteNumber(value.x);
    case "throw":
      return typeof value.toId === "string";
    default:
      return false;
  }
}

function fightAbilityMessage(fields: Fields): ClientMessage | undefined {
  if (typeof fields.abilityId !== "string") {
    return undefined;
  }
  return {
    type: "fight-ability",
    abilityId: fields.abilityId,
    targetId: textIn(fields.targetId),
    seed: seedIn(fields.seed),
  };
}

function fightReviveMessage(fields: Fields): ClientMessage | undefined {
  if (typeof fields.downedId !== "string") {
    return undefined;
  }
  return { type: "fight-revive", downedId: fields.downedId, seed: seedIn(fields.seed) };
}

function isStep(value: unknown): value is MinigameStep {
  if (!isObject(value) || !isFiniteNumber(value.atMs)) {
    return false;
  }
  switch (value.kind) {
    case "advance":
      return true;
    case "key":
      return typeof value.key === "string";
    case "move":
    case "press":
      return isPoint(value.position);
    default:
      return false;
  }
}

function isPoint(value: unknown): boolean {
  return isObject(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y);
}

function isResult(value: unknown): value is MinigameResult {
  return (
    isObject(value) &&
    typeof value.failed === "boolean" &&
    isFiniteNumber(value.score) &&
    typeof value.summary === "string"
  );
}

function textIn(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function listIn<Item>(value: unknown, isItem: (item: unknown) => item is Item): Item[] | undefined {
  const fits = Array.isArray(value) && value.length <= MAX_ITEMS_PER_MESSAGE;
  return fits && value.every(isItem) ? value : undefined;
}

function effectsIn(value: unknown): Effect[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return ALL_EFFECTS.filter((effect) => value.includes(effect));
}

function seedIn(value: unknown): number | undefined {
  return isFiniteNumber(value) ? value >>> 0 : undefined;
}

function leadTapsIn(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  return value.filter(isFiniteNumber).slice(0, MAX_LEAD_TAPS);
}

function isClassId(value: unknown): value is ClassId {
  return typeof value === "string" && Object.hasOwn(CLASS_NAMES, value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isObject(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
