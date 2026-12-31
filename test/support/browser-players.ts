import { expect, test as base, type BrowserContext, type Page } from "@playwright/test";
import { abilityById, type AbilityMinigame } from "../../src/game/abilities.ts";
import type { Point } from "../../src/game/geometry.ts";
import { quickDrawLayout } from "../../src/game/minigames/quick-draw.ts";
import { arenaToView, fitArena } from "../../src/client/arena-layout.ts";

export const SEED = 4242;
export const VIEWPORT = { width: 960, height: 540 };

export type NewPlayer = () => Promise<Page>;

export const test = base.extend<{ newPlayer: NewPlayer }>({
  page: async ({ page }, use) => {
    const errors = collectErrors(page);
    await use(page);
    expect(errors).toEqual([]);
  },
  newPlayer: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    const errors: string[][] = [];
    await use(async () => {
      const context = await browser.newContext({ viewport: VIEWPORT });
      contexts.push(context);
      const page = await context.newPage();
      errors.push(collectErrors(page));
      return page;
    });
    await Promise.all(contexts.map((context) => context.close()));
    expect(errors.flat()).toEqual([]);
  },
});

export async function createRoom(page: Page, name: string, className: string): Promise<string> {
  await page.goto(`/?seed=${SEED}`);
  await page.getByRole("button", { name: "Create a room" }).click();
  await joinAs(page, name, className);
  const link = (await page.locator(".room-link").textContent()) ?? "";
  expect(link).toMatch(/\?room=[A-Z2-9]{4}$/);
  return link;
}

export async function joinAs(page: Page, name: string, className: string) {
  await expect(page.locator("body")).toHaveAttribute("data-scene", "room-join");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: className, exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-scene", "room-lobby");
}

export async function shootTargetOnSignal(page: Page) {
  const target = quickDrawLayout(minigameOf("quick-draw", "quick-draw").settings, SEED).target;
  await moveTo(page, { x: target.x, y: 100 });
  await expect(page.locator("body")).toHaveAttribute("data-phase", "draw", { timeout: 12_000 });
  await clickAt(page, target);
}

export async function clickAt(page: Page, arenaPoint: Point | undefined) {
  await moveTo(page, arenaPoint);
  await page.mouse.down();
  await page.mouse.up();
}

export async function moveTo(page: Page, arenaPoint: Point | undefined, steps = 1) {
  if (arenaPoint === undefined) {
    throw new Error("no point to move to");
  }
  const viewPoint = arenaToView(fitArena(VIEWPORT.width, VIEWPORT.height), arenaPoint);
  await page.mouse.move(viewPoint.x, viewPoint.y, { steps });
}

export function minigameOf<Kind extends AbilityMinigame["kind"]>(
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

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  return errors;
}
