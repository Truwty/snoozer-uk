import { expect, test, type Locator, type Page } from "@playwright/test";

async function tabTo(page: Page, target: Locator) {
  for (let index = 0; index < 48; index += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Keyboard navigation did not reach the expected control.");
}

async function expectVisibleFocusRing(target: Locator) {
  const style = await target.evaluate((element) => {
    const computed = window.getComputedStyle(element);
    return {
      focused: element === document.activeElement,
      focusVisible: element.matches(":focus-visible"),
      outlineStyle: computed.outlineStyle,
      outlineWidth: Number.parseFloat(computed.outlineWidth),
    };
  });
  expect(style.focused).toBe(true);
  expect(style.focusVisible).toBe(true);
  expect(style.outlineStyle).toBe("solid");
  expect(style.outlineWidth).toBeGreaterThanOrEqual(2);
}

test("Discover category links retain a visible keyboard focus ring", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 812 });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  const category = page.getByRole("link", { name: "Developers", exact: true });
  await expect(category).toBeVisible();
  await tabTo(page, category);
  await expectVisibleFocusRing(category);
});

test("Help Centre search retains a visible keyboard focus ring", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 812 });
  await page.goto("/help", { waitUntil: "domcontentloaded" });
  const search = page.locator(".hc-search input").first();
  await expect(search).toBeVisible();
  await tabTo(page, search);
  await expectVisibleFocusRing(search);
});

test("public navigation stays closed when browser history returns to the route it was opened on", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/discover");
  const trigger = page.locator(".snoozer-mobile-menu-trigger");
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");

  await page.getByRole("navigation", { name: "Primary navigation" })
    .getByRole("link", { name: "Templates", exact: true }).click();
  await expect(page).toHaveURL(/\/templates\/?$/);
  await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/discover\/?$/);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("navigation", { name: "Primary navigation" })).toHaveAttribute("data-open", "false");
});
