import { expect, test, type Page } from "@playwright/test";
import {
  ABILITIES,
  CLASS_NAMES,
  abilityById,
  type AbilityMinigame,
} from "../../src/game/abilities.ts";
import { mirroredVertically } from "../../src/game/arena.ts";
import { ATTACKS } from "../../src/game/defenses/attacks.ts";
import { NO_EFFECTS } from "../../src/game/effects.ts";
import type { Point } from "../../src/game/geometry.ts";
import { operationLayout } from "../../src/game/minigames/operation.ts";
import { quickDrawLayout } from "../../src/game/minigames/quick-draw.ts";
import { LANE_KEYS, rhythmLayout } from "../../src/game/minigames/rhythm.ts";
import { typingBurstLayout } from "../../src/game/minigames/typing-burst.ts";
import { typingLineLayout } from "../../src/game/minigames/typing-line.ts";
import { arenaToView, fitArena } from "../../src/client/arena-layout.ts";

const SEED = 4242;
const VIEWPORT = { width: 960, height: 540 };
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
  for (const ability of ABILITIES) {
    await expect(abilityButton(page, ability.name)).toBeVisible();
  }
});

test("an ability's card shows its base damage", async ({ page }) => {
  await openPracticeMenu(page);
  await expect(abilityButton(page, "Quick draw").getByText("45 damage")).toBeVisible();
});

for (const classId of Object.keys(CLASS_NAMES)) {
  test(`every ${classId} ability starts and escape returns to the menu`, async ({ page }) => {
    test.setTimeout(60_000);
    await openPracticeMenu(page);
    for (const { name } of ABILITIES.filter((ability) => ability.classId === classId)) {
      await startAbility(page, name);
      await page.waitForTimeout(300);
      await page.keyboard.press("Escape");
      await expect(page.locator("body")).toHaveAttribute("data-scene", "practice-menu");
    }
  });
}

test("every dragon attack can be practiced and left with escape", async ({ page }) => {
  await openPracticeMenu(page);
  for (const { name } of Object.values(ATTACKS)) {
    await practiceDefense(page, name);
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await expect(page.locator("body")).toHaveAttribute("data-scene", "practice-menu");
  }
});

test("standing still for a practice bite shows the damage", async ({ page }) => {
  await openPracticeMenu(page);
  await practiceDefense(page, ATTACKS.bite.name);
  await expect(page.getByRole("heading", { name: /^You took \d+ damage$/ })).toBeVisible({
    timeout: 20_000,
  });
});

test("typing the insult lands trash talk", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Trash talk");
  const trashTalk = minigameOf("trash-talk", "typing-line");
  const insult = typingLineLayout(trashTalk.settings, SEED, NO_EFFECTS).text;
  await page.keyboard.type(insult);
  await expectResult(page, LANDED, /^Typed it in .* with no typos\.$/);
});

test("typing words during smash scores them", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Smash");
  const layout = typingBurstLayout(minigameOf("smash", "typing-burst").settings, SEED, NO_EFFECTS);
  await expect(page.locator("body")).toHaveAttribute("data-phase", "smashing", { timeout: 5000 });
  await page.keyboard.type(layout.words.slice(0, 3).join(""));
  await expectResult(page, LANDED, /^Smashed \d+ letters with 0 typos\.$/, 15_000);
});

test("fetching the extract and carrying it back finishes it", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Extract");
  const path = operationPath("extract");
  await traceOperationPath(page, path);
  for (const point of [...path].reverse().slice(1)) {
    await moveTo(page, point, 1);
  }
  await expectResult(page, LANDED, /no wall touches/);
});

test("letting every fan-the-hammer target get away fails", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Fan the hammer");
  await expectResult(page, "FAILED", "Hit nothing.", 15_000);
});

test("sitting out the anthem misses every note", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Anthem");
  await expectResult(page, "FAILED", "Missed every note.", 20_000);
});

test("arrow keys play the anthem", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Anthem");
  const { settings } = minigameOf("anthem", "rhythm");
  const { endMs } = rhythmLayout(settings, SEED, NO_EFFECTS);
  const deadline = Date.now() + endMs;
  while (Date.now() < deadline && (await page.locator("body").getAttribute("data-phase"))) {
    for (const key of LANE_KEYS) {
      await page.keyboard.press(key);
    }
  }
  await expectResult(page, LANDED, /^\d+ perfect, \d+ missed\.$/, 15_000);
});

test("the numpad whacks moles even with num lock off", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "High striker");
  const holes = ["Numpad7", "Numpad8", "Numpad9", "Numpad4", "Numpad5", "Numpad6"];
  await expect(async () => {
    for (const hole of [...holes, "Numpad1", "Numpad2", "Numpad3"]) {
      await page.keyboard.press(hole);
    }
    expect(await page.locator("body").getAttribute("data-scene")).toBe("result");
  }).toPass({ timeout: 25_000, intervals: [50] });
  await expectResult(page, LANDED, /^Bonked \d+ of 25 moles/, 5000);
});

test("sitting out both halves of a practice revive leaves the teammate down", async ({ page }) => {
  test.setTimeout(70_000);
  await openPracticeMenu(page);
  await startAbility(page, "Revive");
  await expectResult(page, "FAILED", "The heartbeat never caught.", 50_000);
});

test("tracing the stitch path without touching a wall finishes it", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Stitch");
  await traceOperationPath(page, everySecondPoint(operationPath("stitch")));
  await expectResult(page, LANDED, /no wall touches/);
});

test("cutting straight across the transplant path fails it", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Transplant");
  const path = operationPath("transplant");
  await clickAt(page, path[0]);
  await moveTo(page, path[path.length - 1], 40);
  await expectResult(page, "FAILED", "Touched the wall.");
});

test("with confused on, the surgeon's needle moves upside down", async ({ page }) => {
  await openPracticeMenu(page);
  await page.getByLabel(/Confused/).check();
  await startAbility(page, "Stitch");
  await traceOperationPath(page, everySecondPoint(operationPath("stitch")).map(mirroredVertically));
  await expectResult(page, LANDED, /no wall touches/);
});

test("shooting before the signal is a misfire", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Quick draw");
  await page.mouse.click(640, 360);
  await expectResult(page, "FAILED", "Drew before the signal.");
});

test("a leftover key press doesn't close the result", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Quick draw");
  await page.mouse.click(640, 360);
  await pressSpaceAsTheResultAppears(page);
  await expectResult(page, "FAILED", "Drew before the signal.");
});

test("clicking before the start doesn't count", async ({ page }) => {
  await openPracticeMenu(page);
  await pickAbility(page, "Quick draw");
  await page.mouse.click(640, 360);
  await waitForTheStart(page);
  await expect(page.locator("body")).toHaveAttribute("data-phase", "steady");
});

test("hitting the target right after the signal lands the shot", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Quick draw");
  await shootTargetOnSignal(page);
  await expectResult(page, LANDED, BULLSEYE);
});

test("with blind on, the target can still be hit from memory", async ({ page }) => {
  await openPracticeMenu(page);
  await page.getByLabel(/Blind/).check();
  await startAbility(page, "Quick draw");
  await shootTargetOnSignal(page);
  await expectResult(page, LANDED, BULLSEYE);
});

test("escape leaves a minigame for the practice menu", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Stitch");
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).toHaveAttribute("data-scene", "practice-menu");
});

test("again replays the same ability", async ({ page }) => {
  await openPracticeMenu(page);
  await startAbility(page, "Quick draw");
  await page.mouse.click(640, 360);
  await expectResult(page, "FAILED", "Drew before the signal.");
  await page.getByRole("button", { name: "Again" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-scene", "minigame");
  await expect(page.locator("body")).toHaveAttribute("data-phase", "intro");
});

async function openPracticeMenu(page: Page) {
  await page.setViewportSize(VIEWPORT);
  await page.goto(`/?seed=${SEED}`);
  await page.getByRole("button", { name: "Practice" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-scene", "practice-menu");
}

async function practiceDefense(page: Page, name: string) {
  await abilityButton(page, name).click();
  await expect(page.locator("body")).toHaveAttribute("data-scene", "defense");
}

async function pickAbility(page: Page, name: string) {
  await abilityButton(page, name).click();
  await expect(page.locator("body")).toHaveAttribute("data-scene", "minigame");
  await expect(page.locator("body")).toHaveAttribute("data-phase", /.+/);
}

async function startAbility(page: Page, name: string) {
  await pickAbility(page, name);
  await waitForTheStart(page);
}

async function waitForTheStart(page: Page) {
  await expect(page.locator("body")).toHaveAttribute("data-phase", /^(?!intro$).+/, {
    timeout: 10_000,
  });
}

async function pressSpaceAsTheResultAppears(page: Page) {
  await expect(page.locator("body")).toHaveAttribute("data-scene", "result");
  await page.keyboard.press(" ");
}

async function traceOperationPath(page: Page, path: readonly Point[]) {
  await clickAt(page, path[0]);
  for (const point of path.slice(1)) {
    await moveTo(page, point, 1);
  }
}

function everySecondPoint(path: readonly Point[]): Point[] {
  return path.filter((_, index) => index % 2 === 0 || index === path.length - 1);
}

async function shootTargetOnSignal(page: Page) {
  const target = quickDrawLayout(minigameOf("quick-draw", "quick-draw").settings, SEED).target;
  await moveTo(page, { x: target.x, y: 100 }, 1);
  await expect(page.locator("body")).toHaveAttribute("data-phase", "draw", { timeout: 12_000 });
  await clickAt(page, target);
}

async function expectResult(
  page: Page,
  tier: string | RegExp,
  summary: string | RegExp,
  timeout = 5000,
) {
  await expect(page.locator("body")).toHaveAttribute("data-scene", "result", { timeout });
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
  return operationLayout(minigameOf(abilityId, "operation").settings, SEED).path;
}

function minigameOf<Kind extends AbilityMinigame["kind"]>(
  abilityId: string,
  kind: Kind,
): Extract<AbilityMinigame, { kind: Kind }> {
  const minigame = abilityById(abilityId)?.minigame;
  if (minigame === undefined || !isKind(minigame, kind)) {
    throw new Error(`${abilityId} is not a ${kind} minigame`);
  }
  return minigame;
}

function isKind<Kind extends AbilityMinigame["kind"]>(
  minigame: AbilityMinigame,
  kind: Kind,
): minigame is Extract<AbilityMinigame, { kind: Kind }> {
  return minigame.kind === kind;
}

function abilityButton(page: Page, name: string) {
  return page.getByRole("button", { name: new RegExp(`^${name}`) });
}
