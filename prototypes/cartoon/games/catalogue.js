import { REVIVE, abilityById } from "../../../src/game/abilities.ts";
import { createCalledShot } from "../../../src/game/minigames/called-shot.ts";
import { createFanTheHammer } from "../../../src/game/minigames/fan-the-hammer.ts";
import { createHeartbeatLead } from "../../../src/game/minigames/heartbeat.ts";
import { createOperation } from "../../../src/game/minigames/operation.ts";
import { createQuickDraw } from "../../../src/game/minigames/quick-draw.ts";
import { createRhythm } from "../../../src/game/minigames/rhythm.ts";
import { createTypingBurst } from "../../../src/game/minigames/typing-burst.ts";
import { createTypingDefense } from "../../../src/game/minigames/typing-defense.ts";
import { createTypingLine } from "../../../src/game/minigames/typing-line.ts";
import { createWhack } from "../../../src/game/minigames/whack.ts";
import { createAbilityStage } from "./ability-stage.js";
import { createReviveScene, createSongScene } from "./beat-scenes.js";
import {
  createBiteScene,
  createFlameScene,
  createImpsScene,
  createRocksScene,
  createTailScene,
} from "./defense-scenes.js";
import { createDefenseStage } from "./defense-stage.js";
import { createOperationScene } from "./operation-scene.js";
import {
  createCalledShotScene,
  createFanTheHammerScene,
  createQuickDrawScene,
} from "./shooting-scenes.js";
import { createGuardScene, createSmashScene, createTrashTalkScene } from "./typing-scenes.js";
import { createWhackScene } from "./whack-scene.js";

function ability(id, start, createScene, options) {
  const action = id === REVIVE.id ? REVIVE : abilityById(id);
  const hero = action.classId ?? "surgeon";
  return {
    id,
    name: action.name,
    group: hero,
    open: () => createAbilityStage({ action, hero, start, createScene, options }),
  };
}

function attack(kind, name, createScene, hero) {
  return {
    id: kind,
    name,
    group: "dragon",
    open: () => createDefenseStage({ attack: kind, createScene, hero }),
  };
}

export const GAMES = [
  ability("trash-talk", createTypingLine, createTrashTalkScene),
  ability("guard", createTypingDefense, createGuardScene),
  ability("smash", createTypingBurst, createSmashScene),
  ability("step-right-up", createWhack, createWhackScene),
  ability("bumper-car", createWhack, createWhackScene),
  ability("high-striker", createWhack, createWhackScene),
  ability("stitch", createOperation, createOperationScene, { patient: "troll" }),
  ability("transplant", createOperation, createOperationScene, { patient: "person" }),
  ability("extract", createOperation, createOperationScene, { patient: "person" }),
  ability("malpractice", createOperation, createOperationScene, { patient: "dragon" }),
  ability("revive", createHeartbeatLead, createReviveScene),
  ability("quick-draw", createQuickDraw, createQuickDrawScene),
  ability("fan-the-hammer", createFanTheHammer, createFanTheHammerScene),
  ability("called-shot", createCalledShot, createCalledShotScene),
  ability("anthem", createRhythm, createSongScene),
  ability("dirge", createRhythm, createSongScene),
  ability("cleansing-chord", createRhythm, createSongScene),
  attack("bite", "Bite", createBiteScene, "troll"),
  attack("tail", "Tail sweep", createTailScene, "gunslinger"),
  attack("rocks", "Falling rocks", createRocksScene, "carnie"),
  attack("imps", "Imps", createImpsScene, "gunslinger"),
  attack("flame", "Fire breath", createFlameScene, "troll"),
];
