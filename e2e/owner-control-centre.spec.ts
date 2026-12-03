import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const adminKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
test.skip(process.env.SNOOZER_TEST_LOCAL_SUPABASE !== "1", "Disposable local Supabase only");

function provisionOwner(ownerId: string) {
  execFileSync("docker", [
    "exec", "supabase_db_snoozer-uk", "psql", "-U", "postgres", "-d", "postgres",
    "-v", "ON_ERROR_STOP=1", "-c",
    "insert into snoozer.platform_owners(owner_id) values ('" + ownerId + "')",
  ], { encoding: "utf8" });
}

test("Owner Control Centre 4.0 routes load for a protected Owner session", async ({ page }) => {
  test.setTimeout(90000);
  if (!url?.startsWith("http://127.0.0.1:54321") || !key || !adminKey) {
    throw new Error("Owner route acceptance must use disposable local Supabase, never production");
  }

  const admin = createClient(url, adminKey, { auth: { persistSession: false } });
  const email = "owner-console-" + randomUUID().slice(0, 10) + "@example.com";
  const password = "Owner!7" + randomUUID() + "Z";
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  expect(created.error).toBeNull();
  const ownerId = created.data.user!.id;

  try {
    provisionOwner(ownerId);
    await page.goto("/sign-in");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL("http://localhost:3000/studio");

    const routes: Array<[string, RegExp]> = [
      ["/owner", /Owner Control Centre/],
      ["/owner/notifications", /Attention inbox/],
      ["/owner/analytics?days=7", /Platform analytics/],
      ["/owner/discord", /Discord control/],
      ["/owner/yapper", /Yapper control/],
      ["/owner/support", /Support inbox/],
      ["/owner/revenue", /Financial centre/],
      ["/owner/preferences", /Dashboard preferences/],
      ["/owner/infrastructure", /Infrastructure centre/],
      ["/owner/community", /Community operations/],
      ["/owner/features", /Feature management/],
      ["/owner/automations", /Automation engine/],
      ["/owner/security/registry", /Owner access registry/],
      ["/owner/identities", /Linked identities/],
    ];

    for (const [route, heading] of routes) {
      const response = await page.goto(route);
      expect(response?.status(), route + " should render successfully").toBe(200);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    }

    await page.setViewportSize({ width: 390, height: 844 });
    for (const [route, heading] of routes) {
      const response = await page.goto(route);
      expect(response?.status(), route + " should render at phone width").toBe(200);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
      }));
      expect(dimensions.document, route + " document width at 390px").toBeLessThanOrEqual(390);
      expect(dimensions.body, route + " body width at 390px").toBeLessThanOrEqual(390);
      expect(dimensions.viewport).toBe(390);
    }

    await page.goto("/owner");
    const menu = page.getByRole("button", { name: "Open Owner navigation" });
    await expect(menu).toBeVisible();
    await menu.click();

    const sidebar = page.locator(".owner-sidebar");
    const navigation = page.getByRole("navigation", { name: "Owner administration" });
    await expect(sidebar).toHaveClass(/is-mobile-open/);
    await expect(sidebar).toHaveAttribute("aria-modal", "true");
    await expect(page.locator(".owner-sidebar-close")).toBeFocused();
    await expect(navigation.getByRole("link", { name: "Billing overview" })).toBeVisible();
    const navigationLayout = await navigation.evaluate((element) => ({
      display: getComputedStyle(element).display,
      overflowX: getComputedStyle(element).overflowX,
    }));
    expect(navigationLayout).toEqual({ display: "grid", overflowX: "visible" });
    expect(await page.locator("body").evaluate((body) => body.style.overflow)).toBe("hidden");

    await page.keyboard.press("Shift+Tab");
    expect(await page.locator(".owner-sidebar-footer a").evaluate((element) => element === document.activeElement)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeFocused();
    expect(await page.locator("body").evaluate((body) => body.style.overflow)).toBe("");

    await menu.click();
    await page.locator(".owner-sidebar-close").click();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
  } finally {
    if (created.data.user) await admin.auth.admin.deleteUser(created.data.user.id);
  }
});

test("non-Owner account cannot open Owner Control Centre 4.0 routes", async ({ page }) => {
  test.setTimeout(60000);
  if (!url?.startsWith("http://127.0.0.1:54321") || !key || !adminKey) {
    throw new Error("Owner access acceptance must use disposable local Supabase, never production");
  }

  const admin = createClient(url, adminKey, { auth: { persistSession: false } });
  const email = "member-console-" + randomUUID().slice(0, 10) + "@example.com";
  const password = "Member!7" + randomUUID() + "Z";
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  expect(created.error).toBeNull();

  try {
    await page.goto("/sign-in");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL("http://localhost:3000/studio");

    const response = await page.goto("/owner/notifications");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Attention inbox" })).toHaveCount(0);
  } finally {
    if (created.data.user) await admin.auth.admin.deleteUser(created.data.user.id);
  }
});
