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
