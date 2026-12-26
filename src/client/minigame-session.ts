import { abilityById, type Action } from "../game/abilities.ts";
import { boostedMinigame } from "../game/boost.ts";
import type { Effects } from "../game/effects.ts";
import { calledShotLayout, createCalledShot } from "../game/minigames/called-shot.ts";
import { createFanTheHammer, fanTheHammerLayout } from "../game/minigames/fan-the-hammer.ts";
import {
  createHeartbeatFollow,
  createHeartbeatLead,
  heartbeatFollowLayout,
  heartbeatLeadLayout,
  type HeartbeatSettings,
} from "../game/minigames/heartbeat.ts";
import type {
  Minigame,
  MinigameInput,
  MinigameResult,
  MinigameState,
} from "../game/minigames/minigame.ts";
import { createOperation, operationLayout } from "../game/minigames/operation.ts";
import { createQuickDraw, quickDrawLayout } from "../game/minigames/quick-draw.ts";
import { createRhythm, rhythmLayout } from "../game/minigames/rhythm.ts";
import { stitchingLayout } from "../game/minigames/stitching-layout.ts";
import { createStitching } from "../game/minigames/stitching.ts";
import { createTypingBurst, typingBurstLayout } from "../game/minigames/typing-burst.ts";
import { createTypingDefense, typingDefenseLayout } from "../game/minigames/typing-defense.ts";
import { createTypingLine, typingLineLayout } from "../game/minigames/typing-line.ts";
import { createWhack, whackLayout } from "../game/minigames/whack.ts";
import { judge } from "../game/outcome.ts";
import type { MinigamePlay } from "../game/protocol.ts";
import type { Canvas } from "./art/brush.ts";
import { createCurtain } from "./art/curtain.ts";
import { drawHud } from "./art/hud.ts";
import { createPopups } from "./art/popups.ts";
import type { MinigameScene } from "./minigame-scenes/minigame-scene.ts";
import { createOperationScene } from "./minigame-scenes/operation-scene.ts";
import { createReviveScene } from "./minigame-scenes/revive-scene.ts";
import {
  createCalledShotScene,
  createFanTheHammerScene,
  createQuickDrawScene,
} from "./minigame-scenes/shooting-scenes.ts";
import { createSongScene } from "./minigame-scenes/song-scene.ts";
import { createStitchingScene } from "./minigame-scenes/stitching-scene.ts";
import type { Patient } from "./minigame-scenes/surgery-art.ts";
import {
  createGuardScene,
  createSmashScene,
  createTrashTalkScene,
} from "./minigame-scenes/typing-scenes.ts";
import { createWhackScene } from "./minigame-scenes/whack-scene.ts";
import { playSound } from "./sound/effects.ts";
import { startThumps } from "./sound/heartbeat-thumps.ts";
import { createScoringSounds } from "./sound/minigame-sounds.ts";
import { songFor } from "./sound/song-parts.ts";
import { startSong } from "./sound/songs.ts";

export type MinigameSession = {
  input(event: MinigameInput): void;
  advanceTo(nowMs: number): void;
  phase(): string;
  result(): MinigameResult | undefined;
  relayTaps(): readonly number[] | undefined;
  draw(ctx: Canvas, nowMs: number): void;
  dispose(): void;
};

export type SessionClock = {
  startMs: number;
  localOffsetMs: number;
};

type Pairing<State extends MinigameState> = {
  game: Minigame<State>;
  scene: MinigameScene<State>;
  playSounds?: (state: State) => void;
  relayTaps?: () => readonly number[];
  dispose?: () => void;
};

const INTRO_MS = 3600;
const PATIENTS: Partial<Record<Action["id"], Patient>> = {
  malpractice: "dragon",
};

export function createMinigameSession(
  action: Action,
  play: MinigamePlay,
  clock: SessionClock,
): MinigameSession {
  const afterIntro = { ...clock, startMs: clock.startMs + INTRO_MS };
  return withIntro(action, clock.startMs, createStartedSession(action, play, afterIntro));
}

function withIntro(action: Action, openedAtMs: number, session: MinigameSession): MinigameSession {
  const startMs = openedAtMs + INTRO_MS;
  const curtain = createCurtain({
    title: action.name,
    text: action.instructions,
    introMs: INTRO_MS,
    startWord: action.minigame.kind === "quick-draw" ? "STEADY" : "GO!",
    hero: abilityById(action.id)?.classId ?? "surgeon",
  });
  let latestMs = openedAtMs;
  return {
    ...session,
    input(event) {
      if (event.kind === "move" || event.atMs >= startMs) {
        session.input(event);
      }
    },
    advanceTo(nowMs) {
      latestMs = Math.max(latestMs, nowMs);
      session.advanceTo(nowMs);
    },
    phase: () => (latestMs < startMs ? "intro" : session.phase()),
    draw(ctx, nowMs) {
      session.draw(ctx, nowMs);
      curtain.draw(ctx, nowMs - openedAtMs);
    },
  };
}

function createStartedSession(
  action: Action,
  play: MinigamePlay,
  clock: SessionClock,
): MinigameSession {
  const effects: Effects = new Set(play.effects);
  const { seed } = play;
  const { startMs } = clock;
  const minigame =
    play.boost === undefined ? action.minigame : boostedMinigame(action.minigame, play.boost);
  switch (minigame.kind) {
    case "operation": {
      const layout = operationLayout(minigame.settings, seed);
      return bind(action, {
        game: createOperation(minigame.settings, seed, effects),
        scene: createOperationScene(layout, effects, PATIENTS[action.id] ?? "person"),
      });
    }
    case "stitching":
      return bind(action, {
        game: createStitching(minigame.settings, seed, effects),
        scene: createStitchingScene(stitchingLayout(minigame.settings, seed), effects),
      });
    case "quick-draw":
      return bind(action, {
        game: createQuickDraw(minigame.settings, seed, effects, startMs),
        scene: createQuickDrawScene(quickDrawLayout(minigame.settings, seed), effects),
      });
    case "fan-the-hammer":
      return bind(action, {
        game: createFanTheHammer(minigame.settings, seed, effects, startMs),
        scene: createFanTheHammerScene(fanTheHammerLayout(minigame.settings, seed), effects),
      });
    case "called-shot":
      return bind(action, {
        game: createCalledShot(minigame.settings, seed, effects, startMs),
        scene: createCalledShotScene(calledShotLayout(minigame.settings, seed), effects),
      });
    case "typing-line":
      return bind(action, {
        game: createTypingLine(minigame.settings, seed, effects, startMs),
        scene: createTrashTalkScene(typingLineLayout(minigame.settings, seed, effects), effects),
      });
    case "typing-defense":
      return bind(action, {
        game: createTypingDefense(minigame.settings, seed, effects, startMs),
        scene: createGuardScene(typingDefenseLayout(minigame.settings, seed, effects), effects),
      });
    case "typing-burst":
      return bind(action, {
        game: createTypingBurst(minigame.settings, seed, effects, startMs),
        scene: createSmashScene(typingBurstLayout(minigame.settings, seed, effects), effects),
      });
    case "whack":
      return bind(action, {
        game: createWhack(minigame.settings, seed, effects, startMs),
        scene: createWhackScene(whackLayout(minigame.settings, seed, effects), effects),
      });
    case "rhythm": {
      const layout = rhythmLayout(minigame.settings, seed, effects);
      const song = startSong(songFor(action.id), layout, localStart(clock));
      return bind(action, {
        game: createRhythm(minigame.settings, seed, effects, startMs),
        scene: createSongScene(layout, effects),
        playSounds: (state) => song.playHits(state),
        dispose: () => song.stop(),
      });
    }
    case "heartbeat":
      return play.leadTaps === undefined
        ? heartbeatLead(action, minigame.settings, play, clock)
        : heartbeatFollow(action, minigame.settings, play, clock, play.leadTaps);
  }
}

function heartbeatLead(
  action: Action,
  settings: HeartbeatSettings,
  play: MinigamePlay,
  clock: SessionClock,
): MinigameSession {
  const effects: Effects = new Set(play.effects);
  const layout = heartbeatLeadLayout(settings, play.seed, effects);
  const game = createHeartbeatLead(settings, play.seed, effects, clock.startMs);
  const thumps = startThumps(layout.pulsesMs, localStart(clock));
  return bind(action, {
    game,
    scene: createReviveScene(layout),
    relayTaps: () => game.state().taps,
    dispose: () => thumps.stop(),
  });
}

function heartbeatFollow(
  action: Action,
  settings: HeartbeatSettings,
  play: MinigamePlay,
  clock: SessionClock,
  leadTaps: readonly number[],
): MinigameSession {
  const effects: Effects = new Set(play.effects);
  const layout = heartbeatFollowLayout(settings, play.seed, effects, leadTaps);
  const thumps = startThumps(layout.pulsesMs, localStart(clock));
  return bind(action, {
    game: createHeartbeatFollow(settings, play.seed, effects, clock.startMs, leadTaps),
    scene: createReviveScene(layout),
    dispose: () => thumps.stop(),
  });
}

function localStart(clock: SessionClock): number {
  return clock.startMs + clock.localOffsetMs;
}

function bind<State extends MinigameState>(
  action: Action,
  { game, scene, playSounds, relayTaps, dispose }: Pairing<State>,
): MinigameSession {
  const popups = createPopups();
  const scoringSounds = createScoringSounds(action.minigame.kind);
  let critAnnounced = false;

  function announceCrit(nowMs: number) {
    const result = game.result();
    if (critAnnounced || result === undefined) {
      return;
    }
    critAnnounced = true;
    if (judge(result, action.critThreshold).tier === "crit") {
      popups.announce("CRIT!", nowMs);
      playSound("crit");
    }
  }

  return {
    input: (event) => game.input(event),
    advanceTo: (nowMs) => game.advanceTo(nowMs),
    phase: () => game.state().phase,
    result: () => game.result(),
    relayTaps: () => relayTaps?.(),
    draw(ctx, nowMs) {
      const state = game.state();
      popups.showNew(state.events, nowMs);
      scoringSounds.playNew(state.events);
      playSounds?.(state);
      announceCrit(nowMs);
      scene.draw(ctx, state, nowMs);
      drawHud(ctx, { efficiency: state.efficiency, ...scene.hud(state) });
      popups.draw(ctx, nowMs);
    },
    dispose: () => dispose?.(),
  };
}
