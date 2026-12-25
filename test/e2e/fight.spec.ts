import { expect, test, type Browser, type Page } from "@playwright/test";
import { abilityById } from "../../src/game/abilities.ts";
import { FIGHT_SETTINGS } from "../../src/game/fight/rules.ts";
import type { Point } from "../../src/game/geometry.ts";
import { quickDrawLayout } from "../../src/game/minigames/quick-draw.ts";
import { arenaToView, fitArena, fitBox } from "../../src/client/arena-layout.ts";
import { BOARD_EXTENT, tileCenter } from "../../src/client/fight/board-geometry.ts";

const SEED = 4242;
const VIEWPORT = { width: 960, height: 540 };
const PANEL_WIDTH = 320;

let pageErrors: string[] = [];

test.beforeEach(() => {
  pageErrors = [];
});

test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

test("moving on the board spends a point per tile", async ({ browser }) => {
  const ann = await soloFight(browser);
  const start = FIGHT_SETTINGS.startTiles[0] ?? { x: 0, y: 0 };
  await clickTile(ann, { x: start.x, y: start.y - 2 });
  await expect(ann.locator(".turn-line")).toHaveText("Your turn. 2 action points left.");
});

test("a quick draw in the fight hurts the dragon", async ({ browser }) => {
  const ann = await soloFight(browser);
  await ann.getByRole("button", { name: /^Quick draw/ }).click();
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "minigame");
  await shootTargetOnSignal(ann);
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "fight", { timeout: 6000 });
  await expect(ann.locator(".fight-log li").first()).toHaveText(/^Ann's Quick draw/, {
    timeout: 5000,
  });
  await expect(ann.locator(".dragon-health span")).toHaveText(/^Dragon \d+ \/ 275$/);
  await expect(ann.locator(".dragon-health span")).not.toHaveText("Dragon 275 / 275");
  await expect(ann.locator("body")).toHaveAttribute("data-fight-turn", "mine");
  const pointsLeft = Number(/(\d) action points/.exec(await turnLine(ann))?.[1]);
  expect([2, 3]).toContain(pointsLeft);
  const start = FIGHT_SETTINGS.startTiles[0] ?? { x: 0, y: 0 };
  await clickTile(ann, { x: start.x - pointsLeft, y: start.y });
  await expect(ann.locator(".fight-panel h1")).toHaveText("Round 2", { timeout: 20_000 });
  await expect(ann.locator(".turn-line")).toHaveText("Your turn. 4 action points left.");
});

test("ending a turn hands it to the next fighter", async ({ browser }) => {
  const ann = await newPage(browser);
  const link = await createRoom(ann, "Ann", "Gunslinger");
  const ben = await newPage(browser);
  await ben.goto(link);
  await joinAs(ben, "Ben", "Troll");
  await ann.getByRole("button", { name: "Fight the dragon" }).click();
  await expect(ben.locator("body")).toHaveAttribute("data-scene", "fight");
  await expect(ben.locator(".turn-line")).toHaveText("Ann's turn.");
  await ann.getByRole("button", { name: "End turn" }).click();
  await expect(ben.locator("body")).toHaveAttribute("data-fight-turn", "mine");
  await expect(ben.locator(".turn-line")).toHaveText("Your turn. 4 action points left.");
});

test("a fighter who never fights loses to the dragon", async ({ browser }) => {
  test.setTimeout(120_000);
  const ann = await soloFight(browser);
  for (let round = 0; round < 15; round++) {
    const outcome = await waitForMyTurnOrOutcome(ann);
    if (outcome !== "") {
      break;
    }
    await ann.getByRole("button", { name: "End turn" }).click();
    await expect(ann.locator("body")).not.toHaveAttribute("data-fight-turn", "mine");
  }
  await expect(ann.locator("body")).toHaveAttribute("data-fight-outcome", "lost");
  await expect(ann.locator(".fight-panel h1")).toHaveText("Defeat");
  await expect(ann.locator(".fight-stats h1")).toHaveText(/^Defeat after \d+ rounds$/);
  await expect(ann.locator(".award-card")).toHaveCount(1);
  await expect(ann.locator(".stats-table tbody tr").first()).toContainText("Damage to the dragon");
  await ann.getByRole("button", { name: "Show the board" }).click();
  await expect(ann.locator(".fight-stats")).toHaveCount(0);
  await ann.getByRole("button", { name: "Show the stats" }).click();
  await expect(ann.locator(".fight-stats")).toHaveCount(1);
  await ann.getByRole("button", { name: "Back to the room" }).click();
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "room-lobby");
});

test("the dragon marks its breath, burns whoever stays, then summons imps", async ({ browser }) => {
  test.setTimeout(90_000);
  const ann = await soloFight(browser);
  for (let turn = 0; turn < 3; turn++) {
    await endMyTurn(ann);
    if (turn === 1) {
      await expect(ann.locator(".warning").first()).toHaveText(/^Fire next dragon turn/);
    }
  }
  await expect(ann.locator("body")).toHaveAttribute("data-fight-turn", "mine", { timeout: 20_000 });
  await expect(ann.locator(".fight-log")).toContainText("The dragon breathes fire!");
  await expect(ann.locator(".party .statuses").first()).toHaveText(/Blind \(2\)/);
  await expect(ann.locator(".warning")).toContainText(["1 imp on the board."]);
});

async function endMyTurn(page: Page) {
  await expect(page.locator("body")).toHaveAttribute("data-fight-turn", "mine", {
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "End turn" }).click();
  await expect(page.locator("body")).not.toHaveAttribute("data-fight-turn", "mine");
}

async function turnLine(page: Page): Promise<string> {
  return (await page.locator(".turn-line").textContent()) ?? "";
}

async function soloFight(browser: Browser): Promise<Page> {
  const ann = await newPage(browser);
  await createRoom(ann, "Ann", "Gunslinger");
  await ann.getByRole("button", { name: "Fight the dragon" }).click();
  await expect(ann.locator("body")).toHaveAttribute("data-scene", "fight");
  await expect(ann.locator("body")).toHaveAttribute("data-fight-turn", "mine");
  return ann;
}

async function waitForMyTurnOrOutcome(page: Page): Promise<string> {
  await expect(
    page.locator("body[data-fight-turn=mine], body[data-fight-outcome=lost]"),
  ).toHaveCount(1, {
    timeout: 20_000,
  });
  return (await page.locator("body").getAttribute("data-fight-outcome")) ?? "";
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

async function clickTile(page: Page, tile: Point) {
  const fit = fitBox(VIEWPORT.width - PANEL_WIDTH, VIEWPORT.height, BOARD_EXTENT, BOARD_EXTENT);
  const point = arenaToView(fit, tileCenter(tile));
  await page.mouse.click(point.x, point.y);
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
  await expect(page.locator("body")).toHaveAttribute("data-phase", "draw", { timeout: 6000 });
  const point = arenaToView(fit, target);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.up();
}
