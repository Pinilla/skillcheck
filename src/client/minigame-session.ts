import { Container } from "pixi.js";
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
import { createTypingBurst, typingBurstLayout } from "../game/minigames/typing-burst.ts";
import { createTypingDefense, typingDefenseLayout } from "../game/minigames/typing-defense.ts";
import { createTypingLine, typingLineLayout } from "../game/minigames/typing-line.ts";
import { createWhack, whackLayout } from "../game/minigames/whack.ts";
import { judge } from "../game/outcome.ts";
import type { MinigamePlay } from "../game/protocol.ts";
import { createCalledShotView } from "./minigame-views/called-shot-view.ts";
import { createFanTheHammerView } from "./minigame-views/fan-the-hammer-view.ts";
import { createFloatingText } from "./minigame-views/floating-text.ts";
import { createCurtainIntro } from "./minigame-views/get-ready.ts";
import { createHeartbeatView } from "./minigame-views/heartbeat-view.ts";
import { createOperationView } from "./minigame-views/operation-view.ts";
import { createQuickDrawView } from "./minigame-views/quick-draw-view.ts";
import { createRhythmView } from "./minigame-views/rhythm-view.ts";
import { createTypingBurstView } from "./minigame-views/typing-burst-view.ts";
import { createTypingDefenseView } from "./minigame-views/typing-defense-view.ts";
import { createTypingLineView } from "./minigame-views/typing-line-view.ts";
import { createWhackView } from "./minigame-views/whack-view.ts";
import { playSound } from "./sound/effects.ts";
import { startThumps } from "./sound/heartbeat-thumps.ts";
import { createScoringSounds } from "./sound/minigame-sounds.ts";
import { songFor } from "./sound/song-parts.ts";
import { startSong } from "./sound/songs.ts";

export type MinigameSession = {
  view: Container;
  input(event: MinigameInput): void;
  advanceTo(nowMs: number): void;
  phase(): string;
  result(): MinigameResult | undefined;
  relayTaps(): readonly number[] | undefined;
  render(nowMs: number): void;
  dispose(): void;
};

export type SessionClock = {
  startMs: number;
  localOffsetMs: number;
};

type StateView<State> = {
  view: Container;
  render(state: State): void;
};

type Pairing<State extends MinigameState> = {
  game: Minigame<State>;
  stateView: StateView<State>;
  playSounds?: (state: State) => void;
  relayTaps?: () => readonly number[];
  dispose?: () => void;
};

const INTRO_MS = 3600;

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
  const intro = createCurtainIntro(
    {
      title: action.name,
      text: action.instructions,
      introMs: INTRO_MS,
      startWord: action.minigame.kind === "quick-draw" ? "STEADY" : "GO!",
    },
    abilityById(action.id)?.classId,
  );
  let latestMs = openedAtMs;
  return {
    ...session,
    view: new Container({ children: [session.view, intro.view] }),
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
    render(nowMs) {
      session.render(nowMs);
      intro.render(nowMs - openedAtMs);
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
    case "operation":
      return bind(action, {
        game: createOperation(minigame.settings, seed, effects),
        stateView: createOperationView(operationLayout(minigame.settings, seed), effects),
      });
    case "quick-draw":
      return bind(action, {
        game: createQuickDraw(minigame.settings, seed, effects, startMs),
        stateView: createQuickDrawView(quickDrawLayout(minigame.settings, seed), effects),
      });
    case "fan-the-hammer":
      return bind(action, {
        game: createFanTheHammer(minigame.settings, seed, effects, startMs),
        stateView: createFanTheHammerView(fanTheHammerLayout(minigame.settings, seed), effects),
      });
    case "called-shot":
      return bind(action, {
        game: createCalledShot(minigame.settings, seed, effects, startMs),
        stateView: createCalledShotView(calledShotLayout(minigame.settings, seed), effects),
      });
    case "typing-line":
      return bind(action, {
        game: createTypingLine(minigame.settings, seed, effects, startMs),
        stateView: createTypingLineView(
          typingLineLayout(minigame.settings, seed, effects),
          effects,
        ),
      });
    case "typing-defense":
      return bind(action, {
        game: createTypingDefense(minigame.settings, seed, effects, startMs),
        stateView: createTypingDefenseView(
          typingDefenseLayout(minigame.settings, seed, effects),
          effects,
        ),
      });
    case "typing-burst":
      return bind(action, {
        game: createTypingBurst(minigame.settings, seed, effects, startMs),
        stateView: createTypingBurstView(
          typingBurstLayout(minigame.settings, seed, effects),
          effects,
        ),
      });
    case "whack":
      return bind(action, {
        game: createWhack(minigame.settings, seed, effects, startMs),
        stateView: createWhackView(whackLayout(minigame.settings, seed, effects), effects),
      });
    case "rhythm": {
      const layout = rhythmLayout(minigame.settings, seed, effects);
      const song = startSong(songFor(action.id), layout, localStart(clock));
      return bind(action, {
        game: createRhythm(minigame.settings, seed, effects, startMs),
        stateView: createRhythmView(layout, effects),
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
    stateView: createHeartbeatView(layout),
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
    stateView: createHeartbeatView(layout),
    dispose: () => thumps.stop(),
  });
}

function localStart(clock: SessionClock): number {
  return clock.startMs + clock.localOffsetMs;
}

function bind<State extends MinigameState>(
  action: Action,
  { game, stateView, playSounds, relayTaps, dispose }: Pairing<State>,
): MinigameSession {
  const view = new Container();
  const floatingText = createFloatingText();
  const scoringSounds = createScoringSounds(action.minigame.kind);
  let critAnnounced = false;
  view.addChild(stateView.view, floatingText.view);

  function announceCrit(nowMs: number) {
    const result = game.result();
    if (critAnnounced || result === undefined) {
      return;
    }
    critAnnounced = true;
    if (judge(result, action.critThreshold).tier === "crit") {
      floatingText.announce("CRIT!", nowMs);
      playSound("crit");
    }
  }

  return {
    view,
    input: (event) => game.input(event),
    advanceTo: (nowMs) => game.advanceTo(nowMs),
    phase: () => game.state().phase,
    result: () => game.result(),
    relayTaps: () => relayTaps?.(),
    render(nowMs) {
      const state = game.state();
      stateView.render(state);
      floatingText.showNewEvents(state.events, nowMs);
      scoringSounds.playNew(state.events);
      playSounds?.(state);
      announceCrit(nowMs);
      floatingText.animate(nowMs);
    },
    dispose: () => dispose?.(),
  };
}
