import { expect, test } from "@playwright/test";

const headline = { first: /Your whole world\./, combined: /Your whole world\.\s*One link\./ };

for (const width of [320, 375, 768, 1440]) {
  test("Snoozer homepage is responsive and keeps the product-led flow at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: headline.combined })).toBeVisible();
    await expect(page.locator(".homepage-v2-hero .hero-claim")).toHaveCount(1);
    await expect(page.getByRole("heading", { name: "See what your page can become." })).toBeVisible();

    await expect(page.locator(".homepage-showcase")).toHaveCount(1);
    await expect(page.locator(".homepage-showcase-address")).toHaveAttribute("href", "/TruSnooze");
    await expect(page.locator(".homepage-showcase-address")).toHaveText("snoozer.uk/TruSnooze");
    await expect(page.locator(".homepage-showcase-profile")).toHaveAttribute("data-example-username", "trusnooze");
    await expect(page.locator(".homepage-showcase-profile .profile-card, .homepage-showcase-profile-fallback")).toHaveCount(1);
    const profileCard = page.locator(".homepage-showcase-profile .profile-card");
    if (await profileCard.count()) {
      const previewViewport = page.locator(".homepage-showcase-profile-viewport");
      const viewportBox = await previewViewport.boundingBox();
      const cardBox = await profileCard.boundingBox();
      expect(viewportBox?.width ?? 0).toBeGreaterThan(200);
      expect(cardBox?.width ?? 0).toBeGreaterThan(200);
      expect(viewportBox?.height ?? 9999).toBeLessThanOrEqual(580);
      expect(await previewViewport.evaluate((element) => getComputedStyle(element).overflowY)).toBe("auto");
    }
    await expect(page.getByRole("tab", { name: "Profile" })).toHaveAttribute("aria-selected", "true");

    await expect(page.getByRole("heading", { name: "More than a link in your bio." })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Design/ })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Connections/ })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Interaction/ })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Insights/ })).toBeVisible();

    await expect(page.locator(".homepage-v2-pricing .pricing-card")).toHaveCount(4);
    await expect(page.getByRole("heading", { name: /Frequently Asked Questions/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ready to make it yours?" })).toBeVisible();

    const navigation = page.getByRole("navigation", { name: "Primary navigation" });
    const menuTrigger = page.locator(".snoozer-mobile-menu-trigger");
    if (await menuTrigger.isVisible()) {
      await menuTrigger.click();
      await expect(menuTrigger).toHaveAttribute("aria-expanded", "true");
    }
    await expect(navigation.locator('a[href="/help"]')).toBeVisible();
    await expect(navigation.locator('a[href="#features"]')).toBeVisible();
    const discord = navigation.locator("a.discord-server-button");
    await expect(discord).toHaveAttribute("href", "https://discord.gg/PVk9UskfjD");
    await expect(discord).toHaveAttribute("target", "_blank");
    await expect(discord).toHaveAttribute("rel", "noopener noreferrer");

    const stats = page.locator(".homepage-v2-stat-grid");
    if (await stats.count()) await expect(stats.locator(".homepage-v2-stat-card")).toHaveCount(4);

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("homepage profile, Studio and analytics previews switch without leaving the page", async ({ page }) => {
  await page.goto("/");
  const profileTab = page.getByRole("tab", { name: "Profile" });
  const studioTab = page.getByRole("tab", { name: "Studio" });
  const analyticsTab = page.getByRole("tab", { name: "Analytics" });

  await expect(page.locator(".homepage-showcase-profile .profile-card, .homepage-showcase-profile-fallback")).toBeVisible();
  await studioTab.click();
  await expect(studioTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Make it yours." })).toBeVisible();

  const midnight = page.getByRole("button", { name: "Midnight" });
  await midnight.click();
  await expect(midnight).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".homepage-showcase-studio-preview-card")).toHaveCSS("background-color", "rgb(17, 21, 26)");

  await analyticsTab.click();
  await expect(analyticsTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Understand your reach.")).toBeVisible();
  await expect(page.getByText("DEMO DATA")).toBeVisible();
  await expect(page.locator(".homepage-showcase-analytics svg")).toBeVisible();

  await profileTab.click();
  await expect(profileTab).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".homepage-showcase-profile .profile-card, .homepage-showcase-profile-fallback")).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("homepage feature explorer changes its feature description and demonstration", async ({ page }) => {
  await page.goto("/");
  const connections = page.getByRole("tab", { name: /Connections/ });
  await connections.click();
  await expect(connections).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Bring your online world together." })).toBeVisible();
  await expect(page.locator(".homepage-feature-social-list .profile-social-mark svg")).toHaveCount(0);
  await expect(page.locator(".homepage-feature-social-icon svg")).toHaveCount(4);
  await expect(page.getByText("Example Discord presence")).toBeVisible();
  await expect(page.getByText("PREVIEW", { exact: true })).toBeVisible();

  const insights = page.getByRole("tab", { name: /Insights/ });
  await insights.click();
  await expect(insights).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Understand what reaches people." })).toBeVisible();
  await expect(page.getByText("ILLUSTRATIVE DATA")).toBeVisible();
});

test("homepage FAQ behaves as a single-open accordion", async ({ page }) => {
  await page.goto("/");
  const first = page.getByRole("button", { name: "What is Snoozer?" });
  const second = page.getByRole("button", { name: "Can I use Snoozer for free?" });
  await expect(first).toHaveAttribute("aria-expanded", "false");
  await first.click();
  await expect(first).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText(/link-in-bio platform/)).toBeVisible();
  await second.click();
  await expect(first).toHaveAttribute("aria-expanded", "false");
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".home-faq-item.is-open")).toHaveCount(1);
});

test("homepage username claim uses the existing live availability check", async ({ page }) => {
  await page.route("**/api/v1/usernames/available-handle", (route) => route.fulfill({ json: { available: true } }));
  await page.goto("/");
  const usernames = page.getByLabel("Username", { exact: true });
  await expect(usernames).toHaveCount(1);
  await usernames.first().fill("available-handle");
  await expect(page.locator(".homepage-v2-claim-panel [role=status]")).toContainText("Available. Claim it to reserve it.");
  await expect(page.getByRole("button", { name: "Claim now" })).toHaveCount(1);
});

test("homepage account control keeps its menu", async ({ page }) => {
  await page.goto("/");
  const trigger = page.locator(".home-immersive .account-trigger");
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-label", /Open .* menu/);
  await expect(trigger.locator(".account-trigger-identity, .account-chevron")).toHaveCount(0);
  await trigger.click();
  await expect(page.locator(".home-immersive .account-popover")).toBeVisible();
});

test("homepage footer language menu lists every supported locale", async ({ page }) => {
  await page.goto("/");
  const picker = page.locator(".home-footer-language");
  await expect(picker).toBeVisible();
  await expect(picker.locator("summary").getByText(/English \(United States\)/)).toBeVisible();
  await picker.locator("summary").click();
  await expect(picker.locator(".home-language-menu button")).toHaveCount(6);
  await expect(picker.getByRole("button", { name: /Español/ })).toBeVisible();
  await expect(picker.getByRole("button", { name: /Türkçe/ })).toBeVisible();
});

test("homepage footer language selection is saved for the current browser", async ({ page }) => {
  await page.goto("/");
  const picker = page.locator(".home-footer-language");
  await picker.locator("summary").click();
  await picker.getByRole("button", { name: /Español/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es-ES");
  await expect(picker).toContainText("Español (España)");
});

test("homepage translates new hero and retained sections for every supported language", async ({ page }) => {
  const cases = [
    { button: /Español/, locale: "es-ES", first: "Todo tu mundo.", second: "Un solo enlace.", faq: "Preguntas frecuentes", nav: "Centro de ayuda", username: "Nombre de usuario" },
    { button: /Português/, locale: "pt-BR", first: "Seu mundo inteiro.", second: "Um único link.", faq: "Perguntas frequentes", nav: "Central de ajuda", username: "Nome de usuário" },
    { button: /Français/, locale: "fr-FR", first: "Tout votre univers.", second: "Un seul lien.", faq: "Foire aux questions", nav: "Centre d’aide", username: "Nom d’utilisateur" },
    { button: /Deutsch/, locale: "de-DE", first: "Deine ganze Welt.", second: "Ein einziger Link.", faq: "Häufig gestellte Fragen", nav: "Hilfezentrum", username: "Benutzername" },
    { button: /Türkçe/, locale: "tr-TR", first: "Tüm dünyan.", second: "Tek bağlantı.", faq: "Sıkça Sorulan Sorular", nav: "Yardım Merkezi", username: "Kullanıcı adı" },
  ] as const;

  await page.goto("/");
  for (const item of cases) {
    const picker = page.locator(".home-footer-language");
    await picker.locator("summary").click();
    await picker.getByRole("button", { name: item.button }).click();

    await expect(page.locator("html")).toHaveAttribute("lang", item.locale);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(item.first);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(item.second);
    await expect(page.getByRole("heading", { level: 2, name: item.faq })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: item.nav })).toBeVisible();
    await expect(page.getByLabel(item.username, { exact: true })).toHaveCount(1);

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", item.locale);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(item.first);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(item.second);
  }
});


test("homepage pricing switch updates all Premium prices between monthly and yearly", async ({ page }) => {
  await page.goto("/");
  const billing = page.getByRole("group", { name: "Billing frequency" });
  const monthly = billing.getByRole("button", { name: "Monthly" });
  const yearly = billing.getByRole("button", { name: /Yearly Save more/ });
  await expect(monthly).toHaveAttribute("aria-pressed", "true");
  await yearly.click();
  await expect(yearly).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".homepage-v2-pricing .pricing-card").nth(1)).toContainText("/year");
  await expect(page.locator(".homepage-v2-pricing .pricing-card").nth(1)).toContainText("Save £6 per year");
  await monthly.click();
  await expect(monthly).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".homepage-v2-pricing .pricing-card").nth(1)).toContainText("/month");
});
