import { expect, type Page } from "@playwright/test";
import { biteLayout } from "../../src/game/defenses/bite.ts";
import type { AttackKind, DefenseMove, DefenseSetup } from "../../src/game/defenses/defense.ts";
import { resolveDefense, skipTurn, startFight } from "../../src/game/fight/fight.ts";
import { FIGHT_SETTINGS } from "../../src/game/fight/rules.ts";
import {
  SEED,
  createRoom,
  joinAs,
  shootTargetOnSignal,
  test,
  type NewPlayer,
} from "../support/browser-players.ts";
import { movesOfSkill } from "../support/defense-players.ts";

type TimedKey = { atMs: number; type: "keydown" | "keyup"; code: string };

test("a quick draw in the fight hurts the dragon and ends the turn", async ({ newPlayer }) => {
  const ann = await soloFight(newPlayer);
  await ann.getByRole("button", { name: /^Quick draw/ }).click();
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "minigame");
  await shootTargetOnSignal(ann);
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "fight", { timeout: 6000 });
  const health = FIGHT_SETTINGS.dragon.healthPerFighter;
  await expect(ann.locator(".dragon-health span")).not.toHaveText(`Dragon ${health} / ${health}`);
  await expect(ann.locator(".fight-log")).toContainText("Ann's Quick draw");
  await expect(ann.locator(".attack-banner h1")).toHaveText("Fend off the jaws!", {
    timeout: 10_000,
  });
});

test("skipping a turn hands it to the next fighter", async ({ newPlayer }) => {
  const { ann, ben } = await fightOfTwo(newPlayer);
  await expect(ben.locator(".turn-line")).toHaveText("Ann's turn.");
  await ann.getByRole("button", { name: "Skip turn" }).click();
  await expect(ben.locator("body")).toHaveAttribute("data-fight-turn", "mine");
});

test("blocking every snap of the bite strikes back at the dragon", async ({ newPlayer }) => {
  test.setTimeout(60_000);
  const ann = await soloFight(newPlayer);
  await blockTheFirstBite(ann);
  await ann.getByRole("button", { name: "Skip turn" }).click();
  await expect(ann.locator("body")).toHaveAttribute("data-attack", "bite", { timeout: 10_000 });
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "fight", { timeout: 25_000 });
  await expect(ann.locator(".fight-log")).toContainText("Perfect defense! Ann strikes back");
});

test("a teammate watches the bite, then both pass the shield under the fire", async ({
  newPlayer,
}) => {
  test.setTimeout(120_000);
  const { ann, ben } = await fightOfTwo(newPlayer);
  const fire = attackAfterTheBite();
  const moves = movesOfSkill(fire, 1, SEED);
  await playKeysDuring(ann, "flame", keysFor(moves.ann ?? []));
  await playKeysDuring(ben, "flame", keysFor(moves.ben ?? []));
  await ann.getByRole("button", { name: "Skip turn" }).click();
  await expect(ben.locator("body")).toHaveAttribute("data-fight-turn", "mine");
  await ben.getByRole("button", { name: "Skip turn" }).click();
  await expect(ben.locator(".attack-players")).toHaveText("Ann must defend. You can watch.");
  for (const page of [ann, ben]) {
    await expect(page.locator("body")).toHaveAttribute("data-attack", "bite", { timeout: 10_000 });
  }
  await expect(ann.locator(".attack-players")).toHaveText("You and Ben.", { timeout: 35_000 });
  for (const page of [ann, ben]) {
    await expect(page.locator("body")).toHaveAttribute("data-attack", "flame", { timeout: 10_000 });
  }
  await expect(ann.locator(".fight-log")).toContainText(/Perfect defense! .+ and .+ strike back/, {
    timeout: 35_000,
  });
});

test("a fighter who never defends loses to the dragon", async ({ newPlayer }) => {
  test.setTimeout(100_000);
  const ann = await soloFight(newPlayer);
  await ann.getByRole("button", { name: "Skip turn" }).click();
  await expect(ann.locator("body")).toHaveAttribute("data-fight-outcome", "lost", {
    timeout: 80_000,
  });
  await expect(ann.locator(".fight-panel h1")).toHaveText("Defeat");
  await expect(ann.locator(".fight-stats h1")).toHaveText(/^Defeat after 1 round/);
  await expect(ann.locator(".award-card")).toHaveCount(1);
  await expect(ann.locator(".stats-table tbody tr").first()).toContainText("Damage to the dragon");
  await ann.getByRole("button", { name: "Hide the stats" }).click();
  await expect(ann.locator(".fight-stats")).toHaveCount(0);
  await ann.getByRole("button", { name: "Show the stats" }).click();
  await expect(ann.locator(".fight-stats")).toHaveCount(1);
  await ann.getByRole("button", { name: "Back to the room" }).click();
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "room-lobby");
});

async function blockTheFirstBite(page: Page) {
  const fight = startFight([{ id: "ann", name: "Ann", classId: "gunslinger" }], SEED);
  const update = skipTurn(fight, "ann");
  const defense = "state" in update ? update.state.defense : undefined;
  if (defense?.attack !== "bite") {
    throw new Error("the first attack is not a bite");
  }
  const keys = biteLayout(defense)
    .snaps.filter(({ fake }) => !fake)
    .flatMap(({ atMs }): TimedKey[] => [
      { atMs, type: "keydown", code: "Space" },
      { atMs, type: "keyup", code: "Space" },
    ]);
  await playKeysDuring(page, "bite", keys);
}

function attackAfterTheBite(): DefenseSetup {
  const party = [
    { id: "ann", name: "Ann", classId: "gunslinger" as const },
    { id: "ben", name: "Ben", classId: "troll" as const },
  ];
  let fight = startFight(party, SEED);
  for (const { id } of party) {
    const update = skipTurn(fight, id);
    if ("refused" in update) {
      throw new Error(update.refused);
    }
    fight = update.state;
  }
  const { defense } = resolveDefense(fight, {}).state;
  if (defense?.attack !== "flame") {
    throw new Error("the second attack is not the fire");
  }
  return defense;
}

function keysFor(moves: readonly DefenseMove[]): TimedKey[] {
  return moves.map(({ kind, atMs }): TimedKey => {
    if (kind === "throw") {
      return { atMs, type: "keydown", code: "KeyD" };
    }
    return { atMs, type: kind === "press" ? "keydown" : "keyup", code: "Space" };
  });
}

async function playKeysDuring(page: Page, attack: AttackKind, keys: readonly TimedKey[]) {
  await page.evaluate(
    ([wanted, timedKeys]) => {
      const send = ({ type, code }: TimedKey, timeStamp: number) => {
        const event = new KeyboardEvent(type, { code, bubbles: true });
        Object.defineProperty(event, "timeStamp", { value: timeStamp });
        document.dispatchEvent(event);
      };
      const observer = new MutationObserver(() => {
        if (document.body.dataset.attack !== wanted) {
          return;
        }
        observer.disconnect();
        const startMs = Number(document.body.dataset.attackStartMs);
        for (const key of timedKeys) {
          const dueMs = startMs + key.atMs;
          setTimeout(() => send(key, dueMs), dueMs - performance.now());
        }
      });
      observer.observe(document.body, { attributes: true, attributeFilter: ["data-attack"] });
    },
    [attack, keys] as const,
  );
}

async function soloFight(newPlayer: NewPlayer): Promise<Page> {
  const ann = await newPlayer();
  await createRoom(ann, "Ann", "Gunslinger");
  await ann.getByRole("button", { name: "Fight the dragon" }).click();
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "fight");
  await expect(ann.locator("body")).toHaveAttribute("data-fight-turn", "mine");
  return ann;
}

async function fightOfTwo(newPlayer: NewPlayer): Promise<{ ann: Page; ben: Page }> {
  const ann = await newPlayer();
  const link = await createRoom(ann, "Ann", "Gunslinger");
  const ben = await newPlayer();
  await ben.goto(link);
  await joinAs(ben, "Ben", "Troll");
  await ann.getByRole("button", { name: "Fight the dragon" }).click();
  await expect(ben.locator("body")).toHaveAttribute("data-scene", "fight");
  return { ann, ben };
}
