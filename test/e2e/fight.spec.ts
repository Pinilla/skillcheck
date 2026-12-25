import { expect, test, type Browser, type Page } from "@playwright/test";
import { abilityById } from "../../src/game/abilities.ts";
import { biteLayout } from "../../src/game/defenses/bite.ts";
import { skipTurn, startFight } from "../../src/game/fight/fight.ts";
import { FIGHT_SETTINGS } from "../../src/game/fight/rules.ts";
import { quickDrawLayout } from "../../src/game/minigames/quick-draw.ts";
import { arenaToView, fitArena } from "../../src/client/arena-layout.ts";

const SEED = 4242;
const VIEWPORT = { width: 960, height: 540 };

let pageErrors: string[] = [];

test.beforeEach(() => {
  pageErrors = [];
});

test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

test("a quick draw in the fight hurts the dragon and ends the turn", async ({ browser }) => {
  const ann = await soloFight(browser);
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

test("skipping a turn hands it to the next fighter", async ({ browser }) => {
  const { ann, ben } = await fightOfTwo(browser);
  await expect(ben.locator(".turn-line")).toHaveText("Ann's turn.");
  await ann.getByRole("button", { name: "Skip turn" }).click();
  await expect(ben.locator("body")).toHaveAttribute("data-fight-turn", "mine");
});

test("blocking every snap of the bite strikes back at the dragon", async ({ browser }) => {
  test.setTimeout(60_000);
  const ann = await soloFight(browser);
  await blockTheFirstBite(ann);
  await ann.getByRole("button", { name: "Skip turn" }).click();
  await expect(ann.locator("body")).toHaveAttribute("data-attack", "bite", { timeout: 10_000 });
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "fight", { timeout: 25_000 });
  await expect(ann.locator(".fight-log")).toContainText("Perfect defense! Ann strikes back");
});

test("a teammate watches the bite, then both defend against the fire", async ({ browser }) => {
  test.setTimeout(100_000);
  const { ann, ben } = await fightOfTwo(browser);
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
});

test("a fighter who never defends loses to the dragon", async ({ browser }) => {
  test.setTimeout(100_000);
  const ann = await soloFight(browser);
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
  const snapTimes = biteLayout(defense)
    .snaps.filter(({ fake }) => !fake)
    .map(({ atMs }) => atMs);
  await page.evaluate((times) => {
    const pressSpaceAt = (timeStamp: number) => {
      for (const type of ["keydown", "keyup"]) {
        const event = new KeyboardEvent(type, { code: "Space", bubbles: true });
        Object.defineProperty(event, "timeStamp", { value: timeStamp });
        document.dispatchEvent(event);
      }
    };
    const observer = new MutationObserver(() => {
      if (document.body.dataset.attack !== "bite") {
        return;
      }
      observer.disconnect();
      const startMs = Number(document.body.dataset.attackStartMs);
      for (const atMs of times) {
        setTimeout(() => pressSpaceAt(startMs + atMs), startMs + atMs - performance.now());
      }
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-attack"] });
  }, snapTimes);
}

async function soloFight(browser: Browser): Promise<Page> {
  const ann = await newPage(browser);
  await createRoom(ann, "Ann", "Gunslinger");
  await ann.getByRole("button", { name: "Fight the dragon" }).click();
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "fight");
  await expect(ann.locator("body")).toHaveAttribute("data-fight-turn", "mine");
  return ann;
}

async function fightOfTwo(browser: Browser): Promise<{ ann: Page; ben: Page }> {
  const ann = await newPage(browser);
  const link = await createRoom(ann, "Ann", "Gunslinger");
  const ben = await newPage(browser);
  await ben.goto(link);
  await joinAs(ben, "Ben", "Troll");
  await ann.getByRole("button", { name: "Fight the dragon" }).click();
  await expect(ben.locator("body")).toHaveAttribute("data-scene", "fight");
  return { ann, ben };
}

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: VIEWPORT });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  return page;
}

async function createRoom(page: Page, name: string, className: string): Promise<string> {
  await page.goto(`/?seed=${SEED}`);
  await page.getByRole("button", { name: "Create a room" }).click();
  await joinAs(page, name, className);
  return (await page.locator(".room-link").textContent()) ?? "";
}

async function joinAs(page: Page, name: string, className: string) {
  await expect(page.locator("body")).toHaveAttribute("data-scene", "room-join");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: className, exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-scene", "room-lobby");
}

async function shootTargetOnSignal(page: Page) {
  const minigame = abilityById("quick-draw")?.minigame;
  if (minigame?.kind !== "quick-draw") {
    throw new Error("quick draw is not a quick-draw minigame");
  }
  const target = quickDrawLayout(minigame.settings, SEED).target;
  const fit = fitArena(VIEWPORT.width, VIEWPORT.height);
  const above = arenaToView(fit, { x: target.x, y: 100 });
  await page.mouse.move(above.x, above.y);
  await expect(page.locator("body")).toHaveAttribute("data-phase", "draw", { timeout: 12_000 });
  const point = arenaToView(fit, target);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.up();
}
