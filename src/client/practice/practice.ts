import { REVIVE, type Action } from "../../game/abilities.ts";
import type { Effect } from "../../game/effects.ts";
import type { MinigameResult } from "../../game/minigames/minigame.ts";
import { judge } from "../../game/outcome.ts";
import type { MinigamePlay } from "../../game/protocol.ts";
import { randomSeed } from "../../game/random.ts";
import { ATTACKS, damageFrom, isPerfect } from "../../game/defenses/attacks.ts";
import type { AttackKind, Verdict } from "../../game/defenses/defense.ts";
import { startDefenseSession, type DefenseSession } from "../defense/defense-session.ts";
import { showScene } from "../dom.ts";
import { runMinigame, type RunningMinigame } from "../minigame-runner.ts";
import { createMinigameSession, type MinigameSession } from "../minigame-session.ts";
import { fixedSeed } from "../page-options.ts";
import { renderMessagePanel } from "../room/room-panels.ts";
import type { Screen } from "../screen.ts";
import { renderPracticeMenu } from "./practice-menu.ts";
import { renderResultPanel } from "./result-panel.ts";

const PLAYER_ID = "you";

export function openPractice(screen: Screen, ui: HTMLElement, onExit: () => void) {
  const effects = new Set<Effect>();
  let onEscape = exit;
  let running: RunningMinigame | DefenseSession | undefined;

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      onEscape();
    }
  }

  function showMenu() {
    showScene("practice-menu");
    onEscape = exit;
    renderPracticeMenu(ui, {
      effects,
      onToggleEffect: toggleEffect,
      onPick: play,
      onDefend: defend,
      onBack: exit,
    });
  }

  function toggleEffect(effect: Effect, on: boolean) {
    if (on) {
      effects.add(effect);
    } else {
      effects.delete(effect);
    }
  }

  function play(action: Action) {
    if (action.id === REVIVE.id) {
      playReviveLead();
      return;
    }
    run(action, playFor(action), (result) => showResult(action, result));
  }

  function defend(attack: AttackKind) {
    ui.replaceChildren();
    showScene("defense");
    onEscape = abandonMinigame;
    running = startDefenseSession({
      screen,
      setup: {
        attack,
        seed: fixedSeed() ?? randomSeed(),
        defenderIds: [PLAYER_ID],
        eases: {},
        fierce: false,
      },
      cast: { myId: PLAYER_ID, classOf: () => "gunslinger", nameOf: () => "You" },
      startedAtMs: performance.now(),
      moves: {},
      sendMoves: () => {},
      onEnd: (verdicts) => {
        running?.stop();
        showDefenseResult(attack, verdicts);
      },
    });
  }

  function showDefenseResult(attack: AttackKind, verdicts: readonly Verdict[]) {
    const damage = damageFrom(attack, verdicts);
    const perfect = isPerfect(verdicts);
    running = undefined;
    showScene("result");
    onEscape = showMenu;
    renderMessagePanel(ui, {
      title: perfect ? "Perfect defense!" : `You took ${damage} damage`,
      text: perfect
        ? `Only ${damage} damage got through, the least this attack can do. In a fight, everyone who defended would strike back.`
        : `${ATTACKS[attack].instructions} A perfect defense takes only ${ATTACKS[attack].leastDamage}.`,
      actions: [
        { label: "Again", onClick: () => defend(attack) },
        { label: "Back to practice", onClick: showMenu },
      ],
    });
  }

  function playReviveLead() {
    const lead = { ...playFor(REVIVE), effects: [] };
    const session = run(REVIVE, lead, () => {
      const leadTaps = [...(session.relayTaps() ?? [])];
      playReviveFollow({ ...playFor(REVIVE), seed: lead.seed, leadTaps });
    });
  }

  function playReviveFollow(follow: MinigamePlay) {
    run(REVIVE, follow, (result) => showResult(REVIVE, result));
  }

  function run(
    action: Action,
    minigamePlay: MinigamePlay,
    onFinish: (result: MinigameResult) => void,
  ): MinigameSession {
    ui.replaceChildren();
    showScene("minigame");
    onEscape = abandonMinigame;
    const session = createMinigameSession(action, minigamePlay, {
      startMs: performance.now(),
      localOffsetMs: 0,
    });
    running = runMinigame(screen, session, onFinish);
    return session;
  }

  function playFor(action: Action): MinigamePlay {
    return { actionId: action.id, seed: fixedSeed() ?? randomSeed(), effects: [...effects] };
  }

  function abandonMinigame() {
    running?.stop();
    running = undefined;
    showMenu();
  }

  function showResult(action: Action, result: MinigameResult) {
    running = undefined;
    showScene("result");
    onEscape = showMenu;
    renderResultPanel(ui, {
      action,
      result,
      outcome: judge(result, action.critThreshold),
      primary: { label: "Again", onClick: () => play(action) },
      secondary: { label: "Back to practice", onClick: showMenu },
    });
  }

  function exit() {
    document.removeEventListener("keydown", onKeyDown);
    ui.replaceChildren();
    onExit();
  }

  document.addEventListener("keydown", onKeyDown);
  showMenu();
}
