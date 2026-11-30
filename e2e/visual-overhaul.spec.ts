import { expect, test } from "@playwright/test";

const publicRoutes = [
  "/",
  "/pricing",
  "/templates",
  "/discover",
  "/leaderboard",
  "/help",
  "/help/changelog",
  "/privacy",
  "/terms",
  "/legal",
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/reset-password",
];

for (const width of [320, 375, 768, 1440]) {
  test("shared page families stay within " + width + "px at viewport width", async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    for (const path of publicRoutes) {
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(response?.status() ?? 200, path + " should load without an HTTP error").toBeLessThan(400);
      await expect(page.getByRole("heading", { level: 1 }).first(), path + " should expose a page heading").toBeVisible();
      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
      }));
      expect(dimensions.document, path + " document width at " + width + "px").toBeLessThanOrEqual(width);
      expect(dimensions.body, path + " body width at " + width + "px").toBeLessThanOrEqual(width);
      expect(dimensions.viewport).toBe(width);
    }

    expect(pageErrors).toEqual([]);
  });
}

test("public mobile navigation closes on Escape and restores keyboard focus", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Open site navigation" });
  const navigation = page.getByRole("navigation", { name: "Primary navigation" });

  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(navigation.getByRole("link", { name: "Pricing", exact: true })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
  await expect(navigation.getByRole("link", { name: "Pricing", exact: true })).toBeHidden();

  await trigger.click();
  await navigation.getByRole("link", { name: "Pricing", exact: true }).click();
  await expect(page).toHaveURL(/\/pricing\/?$/);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
});

test("desktop navigation stays inline and the shared footer remains navigable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Open site navigation" })).toBeHidden();
  const navigation = page.getByRole("navigation", { name: "Primary navigation" });
  await expect(navigation.getByRole("link", { name: "Pricing", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "General links" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Resource links" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Contact links" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Legal links" })).toBeVisible();
});
