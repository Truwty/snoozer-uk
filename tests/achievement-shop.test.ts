import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Cosmetic achievement shop", () => {
  it("keeps the shop limited to the seeded cosmetic candidate catalogue", async () => {
    const migration = await read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql");
    expect(migration).toContain("c.enabled and c.is_shop_item and c.award_mode='cosmetic'");
    expect(migration).toContain("where c.enabled and c.is_shop_item and c.award_mode='cosmetic'");
    expect(migration).toContain("c.shop_enabled");
    expect(migration).not.toContain("subject_scope='profile'");
    expect(migration).not.toContain("owner_award_achievement");
  });

  it("defaults every database checkout and price release gate to disabled", async () => {
    const [migration, config] = await Promise.all([
      read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql"),
      read("src/lib/achievement-shop-config.ts"),
    ]);
    expect(migration).toContain("checkout_enabled boolean not null default false");
    expect(migration).toContain("tax_reviewed boolean not null default false");
    expect(migration).toContain("legal_reviewed boolean not null default false");
    expect(migration).toContain("automatic_tax_enabled boolean not null default false");
    expect(config).toContain('SNOOZER_ACHIEVEMENT_SHOP_LIVE_ENABLED !== "true"');
    expect(config).toContain('SNOOZER_ACHIEVEMENT_SHOP_LEGAL_CONFIRMED !== "true"');
    expect(config).toContain("premiumLiveWebhookConfig()");
    expect(config).toContain("zohoMailReady()");
  });

  it("keeps the price and purchase ledgers private and revokes direct table access", async () => {
    const migration = await read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql");
    for (const table of [
      "achievement_shop_policy",
      "achievement_shop_prices",
      "achievement_shop_purchases",
      "achievement_shop_payment_holds",
    ]) {
      expect(migration).toContain("alter table snoozer." + table + " enable row level security");
      expect(migration).toContain("snoozer." + table);
    }
    expect(migration).toContain("from public,anon,authenticated,service_role");
    expect(migration).toContain("to service_role");
  });

  it("accepts only one-time GBP offers with bounded amounts and explicit tax behaviour", async () => {
    const [migration, service, ownerActions] = await Promise.all([
      read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql"),
      read("src/lib/achievement-shop-live-service.ts"),
      read("src/app/owner/achievements/shop/actions.ts"),
    ]);
    expect(migration).toContain("currency text not null check (currency = 'gbp')");
    expect(migration).toContain("unit_amount integer not null check (unit_amount between 50 and 1000000)");
    expect(migration).toContain("tax_behavior text not null check (tax_behavior in ('inclusive','exclusive'))");
    expect(service).toContain('price.type !== "one_time"');
    expect(service).toContain('price.currency !== offer.currency');
    expect(service).toContain("price.tax_behavior !== offer.taxBehavior");
    expect(ownerActions).toContain('price.type !== "one_time"');
    expect(ownerActions).toContain('price.currency !== "gbp"');
  });

  it("requires the Stripe Product metadata to match the exact cosmetic slug", async () => {
    const [service, ownerActions] = await Promise.all([
      read("src/lib/achievement-shop-live-service.ts"),
      read("src/app/owner/achievements/shop/actions.ts"),
    ]);
    for (const source of [service, ownerActions]) {
      expect(source).toContain('metadata.snoozer_badge_shop !== "true"');
      expect(source).toContain("metadata.snoozer_achievement_slug");
    }
  });

  it("requires verified accounts and the closed policy before preparing Checkout", async () => {
    const migration = await read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql");
    const prepare = migration.slice(
      migration.indexOf("create function public.prepare_achievement_shop_checkout"),
      migration.indexOf("create function public.bind_achievement_shop_session"),
    );
    expect(prepare).toContain("u.email_confirmed_at is not null");
    expect(prepare).toContain("checkout_enabled and p.tax_reviewed and p.legal_reviewed");
    expect(prepare).toContain("c.enabled and c.is_shop_item and c.shop_enabled and c.award_mode='cosmetic'");
    expect(prepare).toContain("a.revoked_at is null");
    expect(prepare).toContain("for update");
  });

  it("grants cosmetic ownership only after a service-verified paid Checkout", async () => {
    const [migration, service] = await Promise.all([
      read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql"),
      read("src/lib/achievement-shop-live-service.ts"),
    ]);
    const complete = migration.slice(
      migration.indexOf("create function public.complete_achievement_shop_purchase"),
      migration.indexOf("create function public.expire_achievement_shop_checkout"),
    );
    expect(complete).toContain("auth.jwt()->>'role' is distinct from 'service_role'");
    expect(complete).toContain("p_paid is not true");
    expect(complete).toContain("status='active'");
    expect(complete).toContain("award_source='shop'");
    expect(complete).toContain("Purchased cosmetic collectible");
    expect(service).toContain('session.status !== "complete"');
    expect(service).toContain('session.payment_status !== "paid"');
    expect(service).toContain('pi.status !== "succeeded"');
    expect(service).toContain("listLineItems(id, { limit: 2 })");
    expect(service).toContain("lineItems.data.length !== 1");
    expect(service).toContain("get_achievement_shop_checkout_attempt");
  });

  it("does not strand a verified historical payment when a listed Price is later retired", async () => {
    const service = await read("src/lib/achievement-shop-live-service.ts");
    expect(service).toContain("requireActive = true");
    expect(service).toContain("(requireActive && !price.active)");
    expect(service).toContain("(requireActive && !product.active)");
    const completion = service.slice(
      service.indexOf("export async function completeAchievementShopPurchase"),
      service.indexOf("export async function expireAchievementShopCheckout"),
    );
    expect(completion).toContain("}, false);");
  });

  it("requires a recorded express request for immediate digital delivery before live checkout", async () => {
    const [action, service, browser, terms] = await Promise.all([
      read("src/app/studio/shop/actions.ts"),
      read("src/lib/achievement-shop-live-service.ts"),
      read("src/components/cosmetic-shop-browser.tsx"),
      read("src/app/terms/page.tsx"),
    ]);
    expect(action).toContain('form.get("digital_content_consent") !== "on"');
    expect(service).toContain("digitalContentConsent !== true");
    expect(service).toContain('snoozer_digital_content_consent: "accepted"');
    expect(service).toContain('snoozer_digital_content_consent_version: "2026-12-01"');
    expect(service).toContain("snoozer_digital_content_consent_at");
    expect(browser).toContain('name="digital_content_consent"');
    expect(browser).toContain("I expressly request immediate digital delivery");
    expect(terms).toContain("One-time digital cosmetic purchases");
    expect(terms).toContain("14-day right to cancel once supply begins");
  });

  it("requires a durable email confirmation containing the digital-content consent after payment", async () => {
    const service = await read("src/lib/achievement-shop-live-service.ts");
    expect(service).toContain('import { sendOwnerMail } from "./owner/mail-readiness"');
    expect(service).toContain('sendOwnerMail(recipient.data, "Snoozer cosmetic purchase confirmation"');
    expect(service).toContain("You expressly requested immediate digital delivery");
    expect(service).toContain("Consent accepted at:");
    expect(service).toContain("snoozer_digital_content_confirmation_sent_at");
  });

  it("prevents non-UK purchases from receiving a cosmetic and automatically refunds them", async () => {
    const [service, webhook] = await Promise.all([
      read("src/lib/achievement-shop-live-service.ts"),
      read("src/lib/premium-live-webhook.ts"),
    ]);
    expect(service).toContain('session.customer_details?.address?.country !== "GB"');
    expect(service).toContain('refund.status !== "succeeded"');
    expect(service).toContain("snoozer-achievement-shop-non-gb-");
    expect(service).toContain('p_reason: "refund"');
    expect(service).toContain("rawEventId: string");
    expect(webhook).toContain("completeAchievementShopPurchase(stripe, objectId, id)");
    expect(service).toContain('pi.metadata.snoozer_digital_content_consent !== "accepted"');
  });

  it("makes purchase reconciliation idempotent and binds attempts to the buyer and session", async () => {
    const [migration, service] = await Promise.all([
      read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql"),
      read("src/lib/achievement-shop-live-service.ts"),
    ]);
    expect(migration).toContain("where id=p_attempt and owner_id=p_owner and achievement_slug=p_slug");
    expect(migration).toContain("and price_id=p_price and session_id=p_session");
    expect(migration).toContain("attempt.status='active' and attempt.payment_intent_id=p_payment_intent then return true");
    expect(migration).toContain("get_achievement_shop_checkout_attempt");
    expect(service).toContain("idempotencyKey: \"snoozer-achievement-shop-\" + attempt.id");
  });

  it("holds and revokes purchased cosmetics after verified refund, dispute or fraud events", async () => {
    const [migration, service, webhook] = await Promise.all([
      read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql"),
      read("src/lib/achievement-shop-live-service.ts"),
      read("src/lib/premium-live-webhook.ts"),
    ]);
    expect(migration).toContain("p_reason not in ('refund','dispute','fraud')");
    expect(migration).toContain("select 1 from snoozer.premium_live_receipts r where r.event_id=p_event");
    expect(migration).toContain("revocation_reason='Cosmetic purchase is on hold");
    expect(service).toContain("hold_achievement_shop_payment");
    expect(service).toContain('reason = "refund"');
    expect(service).toContain('reason = "dispute"');
    expect(service).toContain("dispute.status === \"won\"");
    expect(service).toContain("restore_achievement_shop_payment");
    expect(service).toContain("charge.amount_refunded > 0");
    expect(webhook).toContain('"charge.dispute.funds_reinstated"');
    expect(service).toContain('reason = "fraud"');
    expect(webhook).toContain("holdAchievementShopLifetimePayment(stripe, event)");
  });

  it("keeps Owner price, listing and policy changes behind AAL2 and the audit ledger", async () => {
    const [migration, actions, page] = await Promise.all([
      read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql"),
      read("src/app/owner/achievements/shop/actions.ts"),
      read("src/app/owner/achievements/shop/page.tsx"),
    ]);
    expect(migration).toContain("perform snoozer.admin_actor(true)");
    expect(migration).toContain("'achievement.shop.price_configured'");
    expect(migration).toContain("'achievement.shop.item_changed'");
    expect(migration).toContain("'achievement.shop.policy_changed'");
    expect(actions).toContain('currentLevel === "aal2"');
    expect(actions).toContain('client.rpc("owner_set_achievement_shop_price"');
    expect(actions).toContain('client.rpc("owner_set_achievement_shop_item"');
    expect(actions).toContain('client.rpc("owner_set_achievement_shop_policy"');
    expect(page).toContain('robots: { index: false, follow: false }');
    expect(page).toContain("await requireOwner()");
  });

  it("keeps catalogue prices visible while separately gating Checkout", async () => {
    const [page, browser, config, migration] = await Promise.all([
      read("src/app/studio/shop/page.tsx"),
      read("src/components/cosmetic-shop-browser.tsx"),
      read("src/lib/achievement-shop-config.ts"),
      read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql"),
    ]);
    expect(page).toContain("achievementShopLiveConfig()");
    expect(page).toContain("checkoutReady: serverCheckoutReady");
    expect(page).toContain("<CosmeticShopBrowser items={items}/>");
    expect(browser).toContain("item.available && item.checkoutReady && price");
    expect(browser).toContain("item.price ? formatPrice(item.price) : null");
    expect(config).toContain("SNOOZER_ACHIEVEMENT_SHOP_LIVE_ENABLED");
    expect(migration).toContain("coalesce(policy_ready,false)");
  });

  it("provides an authenticated storefront and navigation links without a client-side award claim", async () => {
    const [page, browser, action, studioNavigation, ownerNavigation] = await Promise.all([
      read("src/app/studio/shop/page.tsx"),
      read("src/components/cosmetic-shop-browser.tsx"),
      read("src/app/studio/shop/actions.ts"),
      read("src/lib/studio-navigation.ts"),
      read("src/components/owner-navigation.tsx"),
    ]);
    expect(page).toContain('requireAccount("/studio/shop")');
    expect(page).toContain('client.rpc("get_my_achievement_shop_catalogue")');
    expect(browser).toContain("startAchievementShopCheckout");
    expect(browser).toContain('href="/studio/cosmetics">Equip on profile');
    expect(action).toContain("openAchievementShopCheckout");
    expect(action).toContain("await requireAccount()");
    expect(studioNavigation).toContain('href: "/studio/shop"');
    expect(ownerNavigation).toContain('href: "/owner/achievements/shop"');
    expect(page).not.toContain("owner_award_achievement");
  });


  it("supports catalogue search, category/owned filters and deterministic sorting", async () => {
    const browser = await read("src/components/cosmetic-shop-browser.tsx");
    expect(browser).toContain('type Filter = "all" | "collectibles" | "avatar-frames" | "backgrounds" | "name-effects" | "profile-effects" | "seasonal" | "owned"');
    expect(browser).toContain('type Sort = "featured" | "name" | "price-low" | "price-high" | "rarity"');
    expect(browser).toContain('value={search}');
    expect(browser).toContain('value={sort}');
    expect(browser).toContain("setFilter(\"avatar-frames\")");
    expect(browser).toContain("setFilter(\"backgrounds\")");
    expect(browser).toContain("setFilter(\"name-effects\")");
    expect(browser).toContain("setFilter(\"profile-effects\")");
    expect(browser).toContain("setFilter(\"seasonal\")");
    expect(browser).toContain("item.family");
    expect(browser).toContain("item.owned");
    expect(browser).toContain("Clear filters");
  });

  it("binds early Stripe risk events to pending attempts and never grants after a prior hold", async () => {
    const [migration, service] = await Promise.all([
      read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql"),
      read("src/lib/achievement-shop-live-service.ts"),
    ]);
    const hold = migration.slice(
      migration.indexOf("create function public.hold_achievement_shop_payment"),
      migration.indexOf("create function public.get_achievement_shop_checkout_attempt"),
    );
    expect(hold).toContain("p_attempt uuid,p_owner uuid");
    expect(hold).toContain("status in ('pending','active','refunded','disputed','fraud')");
    expect(hold).toContain("payment_intent_id=coalesce(payment_intent_id,p_payment_intent)");
    expect(service).toContain("stripe.paymentIntents.retrieve(paymentIntent)");
    expect(service).toContain("snoozer_achievement_shop_purchase: z.uuid()");
    expect(service).toContain("p_attempt: metadata.data.snoozer_achievement_shop_purchase");
    expect(service).toContain('["refunded", "disputed", "fraud"].includes(attemptRecord.data.status)');
    expect(service).toContain("Acknowledge completion without restoring an award");
  });

  it("keeps the existing Premium products, subscriptions and checkout implementation separate", async () => {
    const [service, webhook, migration] = await Promise.all([
      read("src/lib/achievement-shop-live-service.ts"),
      read("src/lib/premium-live-webhook.ts"),
      read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql"),
    ]);
    expect(service).not.toContain("snoozerPremiumLiveProducts");
    expect(service).not.toContain("mode: \"subscription\"");
    expect(migration).not.toContain("snoozer.premium_live_prices");
    expect(migration).not.toContain("snoozer.entitlement_grants");
    expect(webhook).toContain("completeAchievementShopPurchase");
    expect(webhook).toContain("completeImageHostLifetimePurchase");
    expect(webhook).toContain("reconcilePremiumLiveSubscription");
  });
  it("keeps the staged SQL migration structurally complete with one transaction boundary", async () => {
    const migration = await read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql");
    expect(migration.split("begin;")).toHaveLength(2);
    expect(migration.split("commit;")).toHaveLength(2);
    expect(migration).toContain("p_payment_intent !~ '^pi_[A-Za-z0-9]{1,128}$'");
    expect(migration).toContain("left(p_product,5) <> 'prod_'");
    expect(migration).toContain("left(p_price,6) <> 'price_'");
    expect(migration.trimEnd().endsWith("commit;")).toBe(true);
  });

  it("makes Owner Stripe price mapping idempotent without allowing price identity reuse", async () => {
    const migration = await read("supabase/migrations/20261201091410_achievement_cosmetic_shop.sql");
    const ownerPrice = migration.slice(
      migration.indexOf("create function public.owner_set_achievement_shop_price"),
      migration.indexOf("create function public.owner_set_achievement_shop_item"),
    );
    expect(ownerPrice).toContain("where price_id=p_price for update");
    expect(ownerPrice).toContain("prior_price.product_id<>p_product");
    expect(ownerPrice).toContain("prior_price.achievement_slug<>p_slug");
    expect(ownerPrice).toContain("set retired_at=null,created_by=actor");
  });
});