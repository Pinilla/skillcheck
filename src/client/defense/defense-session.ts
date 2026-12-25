import { Container, Graphics, type Application, type Ticker } from "pixi.js";
import { ARENA } from "../../game/arena.ts";
import { ATTACKS, isPerfect, startDefense } from "../../game/defenses/attacks.ts";
import {
  DEFENSE_INTRO_MS,
  DEFENSE_OUTRO_MS,
  type AttackKind,
  type DefenseMove,
  type DefenseSetup,
  type MovesByDefender,
  type Verdict,
} from "../../game/defenses/defense.ts";
import type { ScoringEvent, ScoringTone } from "../../game/minigames/minigame.ts";
import { mountArena } from "../arena-mount.ts";
import { createFloatingText } from "../minigame-views/floating-text.ts";
import { createSceneIntro } from "../minigame-views/get-ready.ts";
import { createHud } from "../minigame-views/hud.ts";
import { playSound, type SoundName } from "../sound/effects.ts";
import { createBiteScene } from "./bite-scene.ts";
import { createDefenseControls, type DefenseControls } from "./defense-controls.ts";
import { createFlameScene } from "./flame-scene.ts";
import { createImpsScene } from "./imps-scene.ts";
import { createRocksScene } from "./rocks-scene.ts";
import type { Cast, DefenseScene } from "./scene-parts.ts";
import { createTailScene } from "./tail-scene.ts";

export type DefenseSessionOptions = {
  app: Application;
  setup: DefenseSetup;
  cast: Cast;
  startedAtMs: number;
  moves: MovesByDefender;
  sendMoves(moves: DefenseMove[]): void;
  onEnd(verdicts: readonly Verdict[]): void;
};

export type DefenseSession = {
  receive(defenderId: string, moves: readonly DefenseMove[]): void;
  stop(): void;
};

type VerdictSounds = Partial<Record<Verdict["tone"], SoundName>>;

const SEND_EVERY_MS = 50;
const WATCH_DELAY_MS = 250;
const TEAMMATE_DELAY_MS = 200;
const LAST_MOVES_ARRIVE_MS = 400;

const TONES: Record<Verdict["tone"], ScoringTone> = {
  hit: "loss",
  good: "gain",
  slip: "neutral",
};

const SOUNDS: Record<AttackKind, VerdictSounds> = {
  bite: { hit: "bite", good: "clang", slip: "whiff" },
  tail: { hit: "whip", good: "jump" },
  rocks: { hit: "debris", good: "bonk" },
  imps: { hit: "imps", good: "poof", slip: "whiff" },
  flame: { hit: "hurt" },
};

export function startDefenseSession(options: DefenseSessionOptions): DefenseSession {
  const { app, setup, cast } = options;
  const { myId } = cast;
  const startedAtMs = options.startedAtMs + DEFENSE_INTRO_MS;
  const attack = ATTACKS[setup.attack];
  const running = startDefense(setup);
  const moves: Record<string, DefenseMove[]> = copyMoves(options.moves);
  const scene = createScene(setup, cast);
  const hud = createHud();
  const floatingText = createFloatingText();
  const intro = createSceneIntro({
    title: attack.title,
    text: attack.instructions,
    introMs: DEFENSE_INTRO_MS,
    startWord: "GO!",
    onCount: () => scene.hop(performance.now()),
  });
  const defending = myId !== undefined && setup.defenderIds.includes(myId);
  const controls = defending ? controlsFor(myId) : undefined;
  const announced = new Set<string>();
  const popups: ScoringEvent[] = [];
  let unsent: DefenseMove[] = [];
  let sentAtMs = 0;
  let ended = false;
  let applauded = false;
  let reported = false;

  function controlsFor(playerId: string): DefenseControls {
    return createDefenseControls({
      app,
      setup,
      myId: playerId,
      startedAtMs,
      movesSoFar: () => moves,
      record(move) {
        if (move.atMs >= 0 && !ended) {
          movesFrom(playerId).push(move);
          unsent.push(move);
        }
      },
    });
  }

  function movesFrom(defenderId: string): DefenseMove[] {
    return (moves[defenderId] ??= []);
  }

  function sendUnsent(nowMs: number) {
    if (unsent.length > 0) {
      options.sendMoves(unsent);
      unsent = [];
    }
    sentAtMs = nowMs;
  }

  function isCertain(verdict: Verdict, nowMs: number): boolean {
    return isMineAlone(setup.attack, verdict, myId) || nowMs - verdict.atMs >= TEAMMATE_DELAY_MS;
  }

  function announce(verdict: Verdict, clockMs: number) {
    const key = keyOf(verdict);
    if (announced.has(key)) {
      return;
    }
    announced.add(key);
    scene.react(verdict, clockMs);
    popups.push({
      atMs: clockMs,
      text: verdict.text,
      tone: TONES[verdict.tone],
      at: scene.placeOf(verdict),
    });
    floatingText.showNewEvents(popups, clockMs);
    const sound = SOUNDS[setup.attack][verdict.tone];
    if (sound !== undefined) {
      playSound(sound);
    }
  }

  function wrapUp(nowMs: number, clockMs: number) {
    const sinceEndMs = nowMs - running.durationMs;
    if (!ended && sinceEndMs >= 0) {
      sendUnsent(nowMs);
      ended = true;
    }
    if (!applauded && sinceEndMs >= LAST_MOVES_ARRIVE_MS) {
      applauded = true;
      applaudIfPerfect(clockMs);
    }
    if (!reported && sinceEndMs >= DEFENSE_OUTRO_MS) {
      reported = true;
      options.onEnd(running.judge(moves, Infinity));
    }
  }

  function applaudIfPerfect(clockMs: number) {
    if (isPerfect(running.judge(moves, Infinity))) {
      floatingText.announce("PERFECT!", clockMs);
      scene.hop(clockMs);
      playSound("cheer");
    }
  }

  function onTick(_ticker: Ticker) {
    const clockMs = performance.now();
    const nowMs = clockMs - startedAtMs;
    controls?.sample(nowMs);
    const shownMs = Math.max(0, defending ? nowMs : nowMs - WATCH_DELAY_MS);
    const verdicts = running.judge(moves, shownMs).filter((verdict) => isCertain(verdict, shownMs));
    scene.render({ nowMs: shownMs, clockMs, moves, verdicts });
    verdicts.forEach((verdict) => announce(verdict, clockMs));
    hud.showTimeLeft(1 - shownMs / running.durationMs);
    floatingText.animate(clockMs);
    intro.render(clockMs - options.startedAtMs);
    if (nowMs - sentAtMs >= SEND_EVERY_MS) {
      sendUnsent(nowMs);
    }
    wrapUp(nowMs, clockMs);
  }

  const view = framed(scene.view, hud.view, floatingText.view, intro.view);
  const arena = mountArena(app, view);
  hud.showLeftText(defending ? attack.title : watchingText(setup, cast));
  app.ticker.add(onTick);
  document.body.dataset.attackStartMs = `${startedAtMs}`;
  document.body.dataset.attack = setup.attack;
  return {
    receive(defenderId, received) {
      movesFrom(defenderId).push(...received);
    },
    stop() {
      app.ticker.remove(onTick);
      controls?.stop();
      arena.unmount();
      delete document.body.dataset.attack;
      delete document.body.dataset.attackStartMs;
    },
  };
}

function createScene(setup: DefenseSetup, cast: Cast): DefenseScene {
  switch (setup.attack) {
    case "bite":
      return createBiteScene(setup, cast);
    case "tail":
      return createTailScene(setup, cast);
    case "rocks":
      return createRocksScene(setup, cast);
    case "imps":
      return createImpsScene(setup, cast);
    case "flame":
      return createFlameScene(setup, cast);
  }
}

function framed(...layers: Container[]): Container {
  const window = new Graphics().rect(0, 0, ARENA.width, ARENA.height).fill(0xffffff);
  const content = new Container({ children: layers });
  content.mask = window;
  return new Container({ children: [window, content] });
}

function copyMoves(moves: MovesByDefender): Record<string, DefenseMove[]> {
  return Object.fromEntries(Object.entries(moves).map(([id, own]) => [id, [...own]]));
}

function isMineAlone(attack: AttackKind, verdict: Verdict, myId: string | undefined): boolean {
  if (verdict.defenderId !== myId) {
    return false;
  }
  switch (attack) {
    case "bite":
    case "tail":
    case "flame":
      return true;
    case "imps":
      return verdict.tone !== "hit";
    case "rocks":
      return false;
  }
}

function keyOf({ defenderId, beat, tone, atMs }: Verdict): string {
  return tone === "slip" ? `${defenderId} slip ${atMs}` : `${defenderId} ${beat}`;
}

function watchingText(setup: DefenseSetup, cast: Cast): string {
  return `Watching ${setup.defenderIds.map((id) => cast.nameOf(id)).join(", ")}`;
}
