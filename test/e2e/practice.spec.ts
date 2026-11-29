import { expect, test, type Page } from "@playwright/test";
import { abilityById } from "../../src/game/abilities.ts";
import { mirroredThroughCenter } from "../../src/game/arena.ts";
import type { Point } from "../../src/game/geometry.ts";
import { operationLayout, type OperationSettings } from "../../src/game/minigames/operation.ts";
import { quickDrawLayout, type QuickDrawSettings } from "../../src/game/minigames/quick-draw.ts";
import { arenaToView, fitArena } from "../../src/client/arena-layout.ts";

const SEED = 4242;
const VIEWPORT = { width: 1280, height: 720 };
const LANDED = /^(CRIT!|GOOD|WEAK)$/;
const BULLSEYE = /^Bullseye in \d+ ms\.$/;
const pageErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  pageErrors.set(page, errors);
});

test.afterEach(async ({ page }) => {
  expect(pageErrors.get(page)).toEqual([]);
});

test("the title screen leads to a practice menu with every ability", async ({ page }) => {
  await openPracticeMenu(page);
  for (const name of ["Stitch", "Transplant", "Quick draw"]) {
    await expect(page.getByRole("button", { name: new RegExp(`^${name}`) })).toBeVisible();
  }
});

test("tracing the stitch path without touching a wall finishes it", async ({ page }) => {
  await openPracticeMenu(page);
  await pickAbility(page, "Stitch");
  await traceOperationPath(page, operationPath("stitch"));
  await expectResult(page, LANDED, /no wall touches/);
});

test("cutting straight across the transplant path fails it", async ({ page }) => {
  await openPracticeMenu(page);
  await pickAbility(page, "Transplant");
  const path = operationPath("transplant");
  await clickAt(page, path[0]);
  await moveTo(page, path[path.length - 1], 40);
  await expectResult(page, "FAILED", "Touched the wall.");
});

test("with confused on, the surgeon's needle moves mirrored", async ({ page }) => {
  await openPracticeMenu(page);
  await page.getByLabel(/Confused/).check();
  await pickAbility(page, "Stitch");
  await traceOperationPath(page, operationPath("stitch").map(mirroredThroughCenter));
  await expectResult(page, LANDED, /no wall touches/);
});

test("shooting before the signal is a misfire", async ({ page }) => {
  await openPracticeMenu(page);
  await pickAbility(page, "Quick draw");
  await page.mouse.click(640, 360);
  await expectResult(page, "FAILED", "Drew before the signal.");
});

test("hitting the target right after the signal lands the shot", async ({ page }) => {
  await openPracticeMenu(page);
  await pickAbility(page, "Quick draw");
  await shootTargetOnSignal(page);
  await expectResult(page, LANDED, BULLSEYE);
});

test("with blind on, the target can still be hit from memory", async ({ page }) => {
  await openPracticeMenu(page);
  await page.getByLabel(/Blind/).check();
  await pickAbility(page, "Quick draw");
  await shootTargetOnSignal(page);
  await expectResult(page, LANDED, BULLSEYE);
});

test("escape leaves a minigame for the practice menu", async ({ page }) => {
  await openPracticeMenu(page);
  await pickAbility(page, "Stitch");
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).toHaveAttribute("data-scene", "practice-menu");
});

test("again replays the same ability", async ({ page }) => {
  await openPracticeMenu(page);
  await pickAbility(page, "Quick draw");
  await page.mouse.click(640, 360);
  await expectResult(page, "FAILED", "Drew before the signal.");
  await page.getByRole("button", { name: "Again" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-scene", "minigame");
  await expect(page.locator("body")).toHaveAttribute("data-phase", "steady");
});

async function openPracticeMenu(page: Page) {
  await page.setViewportSize(VIEWPORT);
  await page.goto(`/?seed=${SEED}`);
  await page.getByRole("button", { name: "Practice" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-scene", "practice-menu");
}

async function pickAbility(page: Page, name: string) {
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(page.locator("body")).toHaveAttribute("data-scene", "minigame");
  await expect(page.locator("body")).toHaveAttribute("data-phase", /.+/);
}

async function traceOperationPath(page: Page, path: readonly Point[]) {
  await clickAt(page, path[0]);
  for (const point of path.slice(1)) {
    await moveTo(page, point, 2);
  }
}

async function shootTargetOnSignal(page: Page) {
  const target = quickDrawLayout(quickDrawSettings(), SEED).target;
  await moveTo(page, { x: target.x, y: 100 }, 1);
  await expect(page.locator("body")).toHaveAttribute("data-phase", "draw", { timeout: 6000 });
  await clickAt(page, target);
}

async function expectResult(page: Page, tier: string | RegExp, summary: string | RegExp) {
  await expect(page.locator("body")).toHaveAttribute("data-scene", "result");
  await expect(page.locator(".tier")).toHaveText(tier);
  await expect(page.locator(".summary")).toHaveText(summary);
  await expect(page.locator(".score")).toHaveText(/^Efficiency \d{1,3}\. A crit needs \d{2}\.$/);
}

async function clickAt(page: Page, arenaPoint: Point | undefined) {
  await moveTo(page, arenaPoint, 1);
  await page.mouse.down();
  await page.mouse.up();
}

async function moveTo(page: Page, arenaPoint: Point | undefined, steps: number) {
  if (arenaPoint === undefined) {
    throw new Error("no point to move to");
  }
  const viewPoint = arenaToView(fitArena(VIEWPORT.width, VIEWPORT.height), arenaPoint);
  await page.mouse.move(viewPoint.x, viewPoint.y, { steps });
}

function operationPath(abilityId: string): Point[] {
  return operationLayout(operationSettings(abilityId), SEED).path;
}

function operationSettings(abilityId: string): OperationSettings {
  const minigame = abilityById(abilityId)?.minigame;
  if (minigame?.kind !== "operation") {
    throw new Error(`${abilityId} is not an operation`);
  }
  return minigame.settings;
}

function quickDrawSettings(): QuickDrawSettings {
  const minigame = abilityById("quick-draw")?.minigame;
  if (minigame?.kind !== "quick-draw") {
    throw new Error("quick-draw is missing");
  }
  return minigame.settings;
}
