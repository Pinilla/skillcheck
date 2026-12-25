import { expect, test, type Browser, type Page } from "@playwright/test";
import { REVIVE, abilityById } from "../../src/game/abilities.ts";
import type { Point } from "../../src/game/geometry.ts";
import { heartbeatLeadLayout } from "../../src/game/minigames/heartbeat.ts";
import { quickDrawLayout } from "../../src/game/minigames/quick-draw.ts";
import { NO_EFFECTS } from "../../src/game/effects.ts";
import { arenaToView, fitArena } from "../../src/client/arena-layout.ts";

const SEED = 4242;
const VIEWPORT = { width: 960, height: 540 };
const ANY_TIER = /^(CRIT!|GOOD|WEAK|FAILED)$/;

type Party = { host: Page; guest: Page; link: string };

let pageErrors: string[] = [];

test.beforeEach(() => {
  pageErrors = [];
});

test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

test("a friend opens the room link, picks a class and both see each other", async ({ browser }) => {
  const { host, guest } = await partyOfTwo(browser);
  for (const page of [host, guest]) {
    await expect(page.locator(".players li")).toHaveText([/Ann Gunslinger/, /Ben Bard/]);
  }
});

test("a class someone already took can't be picked", async ({ browser }) => {
  const { link } = await partyOfTwo(browser);
  const third = await newPage(browser);
  await third.goto(link);
  await expect(third.locator("body")).toHaveAttribute("data-scene", "room-join");
  await expect(third.getByRole("button", { name: "Gunslinger (Ann)" })).toBeDisabled();
});

test("a watcher sees the quick draw live and gets the player's result", async ({ browser }) => {
  const { host, guest } = await partyOfTwo(browser);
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

test("giving up with escape fails the turn for everyone", async ({ browser }) => {
  const { host, guest } = await partyOfTwo(browser);
  await host.getByRole("button", { name: /^Quick draw/ }).click();
  await expect(host.locator("body")).toHaveAttribute("data-phase", "intro");
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "watching");
  await host.keyboard.press("Escape");
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "result", { timeout: 5000 });
  await expect(guest.locator(".summary")).toHaveText("Gave up.");
});

test("a revive relays the downed player's taps to the reviver", async ({ browser }) => {
  test.setTimeout(90_000);
  const { host, guest } = await partyOfTwo(browser);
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
  browser,
}) => {
  const { host, guest } = await partyOfTwo(browser);
  await host.getByRole("button", { name: /^Quick draw/ }).click();
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "watching");
  await host.close();
  await expect(guest.locator("body")).toHaveAttribute("data-scene", "room-lobby", {
    timeout: 5000,
  });
  await expect(guest.locator(".notice")).toHaveText("Ann dropped out.");
});

async function partyOfTwo(browser: Browser): Promise<Party> {
  const host = await newPage(browser);
  await host.goto(`/?seed=${SEED}`);
  await host.getByRole("button", { name: "Create a room" }).click();
  await joinAs(host, "Ann", "Gunslinger");
  const link = (await host.locator(".room-link").textContent()) ?? "";
  expect(link).toMatch(/\?room=[A-Z2-9]{4}$/);
  const guest = await newPage(browser);
  await guest.goto(link);
  await joinAs(guest, "Ben", "Bard");
  await expect(host.locator(".players li")).toHaveCount(2);
  return { host, guest, link };
}

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: VIEWPORT });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  return page;
}

async function joinAs(page: Page, name: string, className: string) {
  await expect(page.locator("body")).toHaveAttribute("data-scene", "room-join");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: className, exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-scene", "room-lobby");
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

async function shootTargetOnSignal(page: Page) {
  const minigame = abilityById("quick-draw")?.minigame;
  if (minigame?.kind !== "quick-draw") {
    throw new Error("quick draw is not a quick-draw minigame");
  }
  const target = quickDrawLayout(minigame.settings, SEED).target;
  await moveTo(page, { x: target.x, y: 100 });
  await expect(page.locator("body")).toHaveAttribute("data-phase", "draw", { timeout: 12_000 });
  await moveTo(page, target);
  await page.mouse.down();
  await page.mouse.up();
}

async function moveTo(page: Page, arenaPoint: Point) {
  const viewPoint = arenaToView(fitArena(VIEWPORT.width, VIEWPORT.height), arenaPoint);
  await page.mouse.move(viewPoint.x, viewPoint.y);
}

function revive() {
  if (REVIVE.minigame.kind !== "heartbeat") {
    throw new Error("revive is not a heartbeat minigame");
  }
  return REVIVE.minigame.settings;
}
