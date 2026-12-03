import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Seasonal cosmetic promotion safeguards", () => {
  it("keeps discount accounting attached to the existing one-time cosmetic purchase", async () => {
    const migration = await read("supabase/migrations/20261203191000_seasonal_shop_promotions.sql");
    expect(migration).toContain("alter table snoozer.achievement_shop_purchases");
    expect(migration).toContain("original_amount");
    expect(migration).toContain("discount_amount");
    expect(migration).toContain("amount=original_amount-discount_amount");
    expect(migration).toContain("unique(purchase_attempt_id)");
    expect(migration).toContain("state in ('reserved','redeemed','released','expired')");
    expect(migration).toContain("revoke all on snoozer.seasonal_promotion_reservations");
  });

  it("restricts every promotion to one seasonal cosmetic and excludes recurring plans", async () => {
    const migration = await read("supabase/migrations/20261203191000_seasonal_shop_promotions.sql");
    expect(migration).toContain("cardinality(p.eligible_cosmetic_slugs)=1");
    expect(migration).toContain("p.eligible_plan_keys='{}'::text[]");
    expect(migration).toContain("c.metadata->>'season'=campaign.event_id");
    expect(migration).toContain("p.status='active'");
    expect(migration).toContain("p.stripe_product_id=p_product_id");
    expect(migration).toContain("public.owner_activate_seasonal_shop_promotion");
    expect(migration).toContain("seasonal.promotion_activated");
    expect(migration.indexOf("create or replace function public.owner_activate_seasonal_shop_promotion"))
      .toBeLessThan(migration.indexOf("revoke all on function"));
    expect(migration).not.toContain("public.activate_seasonal_shop_promotion(");
  });

  it("reserves global and per-account redemption capacity transactionally", async () => {
    const migration = await read("supabase/migrations/20261203191000_seasonal_shop_promotions.sql");
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(migration).toContain("redeemed_count+reserved_count>=promotion.max_redemptions");
    expect(migration).toContain("customer_count>=promotion.max_per_customer");
    expect(migration).toContain("least(attempt.expires_at,now()+interval '30 minutes')");
  });

  it("creates one-time GBP coupons restricted to the reviewed Stripe Product", async () => {
    const service = await read("src/lib/achievement-shop-live-service.ts");
    expect(service).toContain('duration: "once"');
    expect(service).toContain('currency: "gbp"');
    expect(service).toContain("applies_to: { products: [input.productId] }");
    expect(service).toContain("coupon.livemode");
    expect(service).toContain("coupon.amount_off !== input.discountPence");
    expect(service).toContain("const { stripe } = await stripeForShop()");
  });

  it("uses coupons only in the existing one-time cosmetic Checkout flow", async () => {
    const service = await read("src/lib/achievement-shop-live-service.ts");
    expect(service).toContain("get_achievement_shop_checkout_discount_data");
    expect(service).toContain("reserve_seasonal_shop_promotion");
    expect(service).toContain("bind_achievement_shop_discount_session");
    expect(service).toContain("discounts: [{ coupon: couponId }]");
    expect(service).toContain("checked.amount_subtotal");
    expect(service).toContain("checked.total_details?.amount_discount");
    expect(service).toContain("const finalAmount = originalAmount - discountAmount");
  });

  it("reconciles webhook totals, original Price and Coupon against the same purchase attempt", async () => {
    const service = await read("src/lib/achievement-shop-live-service.ts");
    expect(service).toContain("attemptRecord.data.originalAmount");
    expect(service).toContain("attemptRecord.data.discountAmount");
    expect(service).toContain("attemptRecord.data.sessionId !== id");
    expect(service).toContain("lineItems.data[0].amount_subtotal");
    expect(service).toContain("session.total_details?.amount_discount");
    expect(service).toContain("coupon.metadata?.snoozer_original_price_pence");
    expect(service).toContain("verifyShopPrice(stripe, {");
  });

  it("requires Owner AAL2, validates the promotion in SQL and records the activation audit", async () => {
    const [actions, migration] = await Promise.all([
      read("src/app/owner/seasonal-worlds/actions.ts"),
      read("supabase/migrations/20261203191000_seasonal_shop_promotions.sql"),
    ]);
    const page = await read("src/app/owner/seasonal-worlds/page.tsx");
    expect(actions).toContain("owner_get_seasonal_promotion_activation_data");
    expect(actions).toContain('client.rpc("owner_activate_seasonal_shop_promotion"');
    expect(actions).toContain("createSeasonalCosmeticCoupon");
    expect(actions).toContain("ownerAal2Client()");
    expect(migration).toContain("snoozer.admin_actor(true)");
    expect(migration).toContain("seasonal.promotion_activated");
    expect(page).toContain("Create restricted Stripe Coupon and activate");
  });
});