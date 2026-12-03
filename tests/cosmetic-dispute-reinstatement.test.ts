import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Cosmetic merchant-won dispute recovery", () => {
  it("links each shop award to the exact purchase that granted it", async () => {
    const migration = await read("supabase/migrations/20261203125000_cosmetic_dispute_reinstatement.sql");
    expect(migration).toContain("shop_purchase_id uuid");
    expect(migration).toContain("achievement_awards_shop_purchase_id_fkey");
    expect(migration).toContain("achievement_awards_shop_purchase_source_check");
    expect(migration).toContain("shop_purchase_id=purchase.id");
    expect(migration).toContain("shop_purchase_id=excluded.shop_purchase_id");
    expect(migration).toContain("p.status in ('active','reinstated','disputed','refunded','fraud')");
    expect(migration).toContain("a.revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.'");
    expect(migration).toContain("award_source='shop'");
  });

  it("only reinstates a disputed payment after a verified Stripe receipt and an active dispute hold", async () => {
    const migration = await read("supabase/migrations/20261203125000_cosmetic_dispute_reinstatement.sql");
    const fn = migration.slice(
      migration.indexOf("create or replace function public.restore_achievement_shop_payment"),
      migration.indexOf("create or replace function public.get_achievement_shop_checkout_attempt"),
    );
    expect(fn).toContain("auth.jwt()->>'role' is distinct from 'service_role'");
    expect(fn).toContain("premium_live_receipts");
    expect(fn).toContain("payment_hold.reason <> 'dispute'");
    expect(fn).toContain("purchase.status <> 'disputed'");
    expect(fn).toContain("set status='reinstated'");
    expect(fn).toContain("resolution='dispute_won'");
    expect(fn).toContain("revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.'");
    expect(fn).toContain("shop_purchase_id=purchase.id");
    expect(fn).toContain("insert into snoozer.achievement_awards");
    expect(fn).toContain("newer.status in ('active','reinstated')");
    expect(fn).toContain("and a.achievement_slug=purchase.achievement_slug");
    expect(fn).toContain("on conflict(owner_id,achievement_slug) where profile_id is null do nothing");
    expect(fn).not.toContain("grant execute on function public.restore_achievement_shop_payment(text,text,uuid,uuid) to authenticated");
  });

  it("preserves refund/fraud holds and makes a won dispute resolution idempotent", async () => {
    const migration = await read("supabase/migrations/20261203125000_cosmetic_dispute_reinstatement.sql");
    const hold = migration.slice(
      migration.indexOf("create or replace function public.hold_achievement_shop_payment"),
      migration.indexOf("create or replace function public.restore_achievement_shop_payment"),
    );
    expect(migration).toContain("resolved_at timestamptz");
    expect(migration).toContain("resolution_event_id text");
    expect(migration).toContain("resolution='dispute_won'");
    expect(migration).toContain("status='reinstated'");
    expect(hold).toContain("effective_reason text");
    expect(hold).toContain("when purchase.status='refunded' or effective_reason='refund' then 'refunded'");
    expect(hold).toContain("when purchase.status='fraud' or effective_reason='fraud' then 'fraud'");
    expect(hold).toContain("then snoozer.achievement_shop_payment_holds.reason");
    expect(hold).toContain("resolved_at = case");
    expect(hold).toContain("else null");
    expect(hold).toContain("returning reason into effective_reason");
  });

  it("re-reads the current live Stripe dispute and does not restore refunded charges", async () => {
    const [service, webhook] = await Promise.all([
      read("src/lib/achievement-shop-live-service.ts"),
      read("src/lib/premium-live-webhook.ts"),
    ]);
    expect(service).toContain('stripe.disputes.retrieve(disputeId)');
    expect(service).toContain("restoreWonDispute = dispute.status === 'won'");
    expect(service).toContain("charge.amount_refunded > 0");
    expect(service).toContain('payment.status !== "succeeded"');
    expect(service).toContain('payment.currency !== "gbp"');
    expect(service).toContain('storageAdmin().rpc("restore_achievement_shop_payment"');
    expect(service).toContain("async function restoreWonCosmeticDispute(");
    expect(service).toContain("if (reason === \"dispute\" && disputeId && result.data === true)");
    expect(service).toContain("const dispute = await stripe.disputes.retrieve(disputeId)");
    expect(webhook).toContain('"charge.dispute.funds_reinstated"');
    expect(webhook).toContain("holdAchievementShopLifetimePayment(stripe, event)");
  });

  it("keeps a reinstated sale visible in Owner reporting without mixing it into open disputes", async () => {
    const [migration, page, csv] = await Promise.all([
      read("supabase/migrations/20261203125000_cosmetic_dispute_reinstatement.sql"),
      read("src/app/owner/revenue/page.tsx"),
      read("src/app/owner/revenue/export/route.ts"),
    ]);
    expect(migration).toContain("p.status in ('active','refunded','disputed','fraud','reinstated')");
    expect(migration).toContain("p.status in ('active','reinstated')");
    expect(migration).toContain("reinstated_purchases");
    expect(page).toContain('"reinstated"');
    expect(page).toContain("reinstated_purchases");
    expect(csv).toContain("reinstated_purchases");
    expect(csv).toContain("_reinstated_purchases");
  });
});
