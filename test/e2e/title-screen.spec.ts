import { expect, test } from "@playwright/test";

test("the sound button remembers its setting after a reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sound on" }).click();
  await expect(page.getByRole("button", { name: "Sound off" })).toBeVisible();

  await page.reload();

  await expect(page.getByRole("button", { name: "Sound off" })).toBeVisible();
});

test("the title screen draws on a full-window canvas without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });

  await page.goto("/");

  await expect(page).toHaveTitle("Skill Check");
  await expect(page.locator("body")).toHaveAttribute("data-scene", "title");
  await expect(page.getByRole("button", { name: "Practice" })).toBeVisible();
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveCount(1);
  const box = await canvas.boundingBox();
  expect(box?.width).toBe(1280);
  expect(box?.height).toBe(720);
  expect(errors).toEqual([]);
});
