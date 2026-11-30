import { expect, test } from "@playwright/test";

const routes = [
  "/help",
  "/help/changelog",
  "/help/contact",
  "/appeal",
  "/appeal/external",
  "/gift",
  "/maintenance",
  "/report/visual-qa-user",
];

for (const width of [320, 375, 768, 1440]) {
  test("support, appeals and utility pages fit a " + width + "px viewport", async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    for (const path of routes) {
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(response?.status() ?? 200, path + " should not return an HTTP error").toBeLessThan(400);
      await expect(page.getByRole("heading", { level: 1 }).first(), path + " should expose a primary heading").toBeVisible();

      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
      }));
      expect(dimensions.viewport).toBe(width);
      expect(dimensions.document, path + " document width").toBeLessThanOrEqual(width);
      expect(dimensions.body, path + " body width").toBeLessThanOrEqual(width);
    }

    expect(errors).toEqual([]);
  });
}

for (const path of ["/help", "/appeal/external"]) {
  test("shared header menu on " + path + " returns focus after Escape", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(path);
    const trigger = page.getByRole("button", { name: "Open site navigation" });
    const nav = page.getByRole("navigation", { name: "Primary navigation" });
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(nav.getByRole("link", { name: "Pricing", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();
  });
}
