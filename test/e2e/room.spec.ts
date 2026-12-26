import { expect, type Page } from "@playwright/test";
import { REVIVE } from "../../src/game/abilities.ts";
import { NO_EFFECTS } from "../../src/game/effects.ts";
import { heartbeatLeadLayout } from "../../src/game/minigames/heartbeat.ts";
import {
  SEED,
  createRoom,
  joinAs,
  shootTargetOnSignal,
  test,
  type NewPlayer,
} from "../support/browser-players.ts";

const ANY_TIER = /^(CRIT!|GOOD|WEAK|FAILED)$/;

type Party = { host: Page; guest: Page; link: string };

test("a friend opens the room link, picks a class and both see each other", async ({
  newPlayer,
}) => {
  const { host, guest } = await partyOfTwo(newPlayer);
  for (const page of [host, guest]) {
    await expect(page.locator(".players li")).toHaveText([/Ann Gunslinger/, /Ben Bard/]);
  }
});

test("a class someone already took can't be picked", async ({ newPlayer }) => {
  const { link } = await partyOfTwo(newPlayer);
  const third = await newPlayer();
  await third.goto(link);
  await expect(third.locator("body")).toHaveAttribute("data-scene", "room-join");
  await expect(third.getByRole("button", { name: "Gunslinger (Ann)" })).toBeDisabled();
});

test("a watcher sees the quick draw live and gets the player's result", async ({ newPlayer }) => {
  const { host, guest } = await partyOfTwo(newPlayer);
  await host.getByRole("button", { name: /^Quick draw/ }).click();
  await expect(host.locator("body")).toHaveAttribute("data-scene", "minigame");
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "watching");
  await expect(guest.locator(".turn-banner")).toHaveText("Watching Ann play Quick draw");
  await shootTargetOnSignal(host);
  await expect(guest.locator("body")).toHaveAttribute("data-phase", "finished", { timeout: 5000 });
  await expectSameResult(host, guest);
  await expect(guest.locator(".heading")).toHaveText("Ann's Quick draw");
  await expect(host.locator(".heading")).toHaveText("Your Quick draw");
});

test("giving up with escape fails the turn for everyone", async ({ newPlayer }) => {
  const { host, guest } = await partyOfTwo(newPlayer);
  await host.getByRole("button", { name: /^Quick draw/ }).click();
  await expect(host.locator("body")).toHaveAttribute("data-phase", "intro");
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "watching");
  await host.keyboard.press("Escape");
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "result", { timeout: 5000 });
  await expect(guest.locator(".summary")).toHaveText("Gave up.");
});

test("a revive relays the downed player's taps to the reviver", async ({ newPlayer }) => {
  test.setTimeout(90_000);
  const { host, guest } = await partyOfTwo(newPlayer);
  await host.getByRole("button", { name: "Revive Ben" }).click();
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "minigame");
  await expect(guest.locator(".turn-banner")).toHaveText(/Ann is reviving you/);
  await expect(host.locator("body")).toHaveAttribute("data-scene", "watching");
  await tapThroughTheHeartbeat(guest, revive().tapBeats);
  await expect(host.locator("body")).toHaveAttribute("data-scene", "minigame", { timeout: 15_000 });
  await expect(host.locator(".turn-banner")).toHaveText("Tap along to Ben's heartbeat.");
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "watching", { timeout: 5000 });
  await tapThroughTheHeartbeat(host, revive().tapBeats - revive().listenBeats);
  await expectSameResult(host, guest, 15_000);
  await expect(host.locator(".heading")).toHaveText("You revive Ben");
  await expect(guest.locator(".heading")).toHaveText("Ann revives you");
});

test("when the player leaves mid-minigame the watchers go back to the room", async ({
  newPlayer,
}) => {
  const { host, guest } = await partyOfTwo(newPlayer);
  await host.getByRole("button", { name: /^Quick draw/ }).click();
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "watching");
  await host.close();
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "room-lobby", {
    timeout: 5000,
  });
  await expect(guest.locator(".notice")).toHaveText("Ann dropped out.");
});

async function partyOfTwo(newPlayer: NewPlayer): Promise<Party> {
  const host = await newPlayer();
  const link = await createRoom(host, "Ann", "Gunslinger");
  const guest = await newPlayer();
  await guest.goto(link);
  await joinAs(guest, "Ben", "Bard");
  await expect(host.locator(".players li")).toHaveCount(2);
  return { host, guest, link };
}

async function tapThroughTheHeartbeat(page: Page, beats: number) {
  const beatMs = 60_000 / heartbeatLeadLayout(revive(), SEED, NO_EFFECTS).beatsPerMinute;
  await expect(page.locator("body")).toHaveAttribute("data-phase", "tapping", { timeout: 15_000 });
  await page.waitForTimeout(150);
  for (let beat = 0; beat < beats && (await isTapping(page)); beat++) {
    await page.keyboard.press(" ");
    await page.waitForTimeout(beatMs);
  }
}

async function isTapping(page: Page): Promise<boolean> {
  return (await page.locator("body").getAttribute("data-phase")) === "tapping";
}

async function expectSameResult(host: Page, guest: Page, timeout = 5000) {
  for (const page of [host, guest]) {
    await expect(page.locator("body")).toHaveAttribute("data-scene", "result", { timeout });
    await expect(page.locator(".tier")).toHaveText(ANY_TIER);
  }
  await expect(guest.locator(".summary")).toHaveText(
    (await host.locator(".summary").textContent()) ?? "",
  );
  await expect(guest.locator(".score")).toHaveText(
    (await host.locator(".score").textContent()) ?? "",
  );
}

function revive() {
  if (REVIVE.minigame.kind !== "heartbeat") {
    throw new Error("revive is not a heartbeat minigame");
  }
  return REVIVE.minigame.settings;
}
