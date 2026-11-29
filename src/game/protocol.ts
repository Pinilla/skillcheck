import type { ClassId } from "./abilities.ts";
import type { Effect } from "./effects.ts";
import type { MinigameResult, MinigameStep } from "./minigames/minigame.ts";

export type PlayerSummary = {
  id: string;
  name: string;
  classId: ClassId;
  connected: boolean;
};

export type RoomSummary = {
  code: string;
  players: PlayerSummary[];
  busy: boolean;
};

export type MinigamePlay = {
  actionId: string;
  seed: number;
  effects: Effect[];
  leadTaps?: number[];
};

export type ReviveRoles = {
  reviverId: string;
  downedId: string;
};

export type Turn = {
  turnId: number;
  playerId: string;
  play: MinigamePlay;
  revive?: ReviveRoles;
};

export type ClientMessage =
  | { type: "create-room" }
  | { type: "hello"; room: string; playerId?: string }
  | { type: "join"; name: string; classId: ClassId }
  | { type: "play"; actionId: string; effects: Effect[]; seed?: number }
  | { type: "revive"; downedId: string; effects: Effect[]; seed?: number }
  | { type: "begin"; turnId: number; startMs: number }
  | { type: "steps"; turnId: number; steps: MinigameStep[] }
  | { type: "finish"; turnId: number; result: MinigameResult; leadTaps?: number[] }
  | { type: "leave" };

export type ServerMessage =
  | { type: "room"; room: RoomSummary }
  | { type: "no-room"; code: string }
  | { type: "joined"; playerId: string }
  | { type: "turn"; turn: Turn }
  | { type: "begin"; turnId: number; startMs: number }
  | { type: "steps"; turnId: number; steps: MinigameStep[] }
  | { type: "finish"; turnId: number; result: MinigameResult; final: boolean }
  | { type: "cancelled"; turnId: number; reason: string }
  | { type: "error"; message: string };

export const MAX_PLAYERS = 4;
export const MAX_NAME_LENGTH = 16;
export const ROOM_CODE_PATTERN = /^[A-Z2-9]{4}$/;
