import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

const project = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const adminKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const localEnabled = process.env.SNOOZER_TEST_LOCAL_SUPABASE === "1";

test.skip(!localEnabled, "Requires the disposable local Supabase CLI stack.");

test("first-time Studio setup resumes and keeps publishing explicit", async ({ page }) => {
  test.setTimeout(90_000);
  if (!project || !publishableKey || !adminKey) {
    throw new Error("The Studio onboarding journey requires local Supabase test credentials.");
  }

  const name = "setup-" + randomUUID().slice(0, 10);
  const email = name + "@example.com";
  const password = randomUUID();
  const admin = createClient(project, adminKey, { auth: { persistSession: false } });
  const owner = createClient(project, publishableKey, { auth: { persistSession: false } });
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  expect(created.error).toBeNull();
  const userId = created.data.user?.id;
  expect(userId).toBeTruthy();

  try {
    expect((await owner.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect((await owner.rpc("claim_profile", { p_name: name })).error).toBeNull();
    const draft = await owner.rpc("get_draft");
    expect(draft.error).toBeNull();
    const profileId = draft.data.profile_id as string;

    await page.goto("/sign-in");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(/\/studio$/);
    await expect(page.getByRole("heading", { name: /get your page ready/i })).toBeVisible();

    await page.getByRole("button", { name: "Mark complete & continue" }).click();
    await expect(page.getByRole("heading", { name: "Upload your avatar", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Pause for now", exact: true }).click();
    await expect(page.getByRole("button", { name: "Resume setup", exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("button", { name: "Resume setup", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Resume setup", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Upload your avatar", exact: true })).toBeVisible();

    const progress = await owner.rpc("get_my_profile_onboarding", {
      p_profile: profileId,
      p_initialise: false,
    });
    expect(progress.error).toBeNull();
    expect(progress.data).toMatchObject({ current_step: 1, completed: false, dismissed: false });

    await page.goto("/studio/builder?profile=" + profileId);
    await expect(page.locator(".preview-card")).toBeVisible();
    await page.getByLabel("Preview width").selectOption("tablet");
    await expect(page.locator(".preview-card")).toHaveClass(/preview-tablet/);
    await page.getByRole("tab", { name: "Design", exact: true }).click();
    await expect(page.getByRole("link", { name: /Browse themes/ })).toBeVisible();
    await page.getByRole("link", { name: /Browse themes/ }).click();
    await expect(page.getByRole("heading", { name: "Find your profile style.", exact: true })).toBeVisible();

    const unchanged = await owner.rpc("get_draft", { p_profile: profileId });
    expect(unchanged.error).toBeNull();
    expect(unchanged.data.published_revision).toBeNull();
  } finally {
    if (userId) await admin.auth.admin.deleteUser(userId);
  }
});
