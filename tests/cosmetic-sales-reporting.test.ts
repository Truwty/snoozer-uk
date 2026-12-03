import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Cosmetic sales reporting", () => {
  it("groups cosmetic shop receipts by item and currency without exposing buyers", async () => {
    const [migration, reinstatement] = await Promise.all([
      read("supabase/migrations/20261203104806_owner_cosmetic_sales_reporting.sql"),
      read("supabase/migrations/20261203131457_cosmetic_dispute_reinstatement.sql"),
    ]);
    expect(migration).toContain("'cosmetic_sales_by_item'");
    expect(migration).toContain("p.achievement_slug as slug");
    expect(migration).toContain("a.name");
    expect(migration).toContain("group by p.achievement_slug,a.name,p.currency");
    expect(migration).toContain("active_gross_amount");
    expect(migration).toContain("refunded_purchases");
    expect(migration).toContain("disputed_purchases");
    expect(migration).toContain("fraud_holds");
    expect(reinstatement).toContain("reinstated_purchases");
    expect(migration).not.toContain("owner_id");
    expect(migration).not.toContain("email");
  });

  it("keeps cosmetic totals separate from subscription MRR and explicitly read-only", async () => {
    const page = await read("src/app/owner/revenue/page.tsx");
    expect(page).toContain("cosmetic_sales_by_item");
    expect(page).toContain("Cosmetic shop sales by item");
    expect(page).toContain("This report is separate from subscription MRR");
    expect(page).toContain("active_gross_amount");
    expect(page).toContain("reinstated_purchases");
    expect(page).toContain("not net payout");
    expect(page).not.toContain("stripe.refunds.create");
  });

  it("distinguishes active, refunded, disputed and fraud-held purchase states", async () => {
    const [migration, reinstatement] = await Promise.all([
      read("supabase/migrations/20261203104806_owner_cosmetic_sales_reporting.sql"),
      read("supabase/migrations/20261203131457_cosmetic_dispute_reinstatement.sql"),
    ]);
    expect(migration).toContain("p.status='active'");
    expect(migration).toContain("p.status='refunded'");
    expect(migration).toContain("p.status='disputed'");
    expect(migration).toContain("p.status='fraud'");
    expect(reinstatement).toContain("p.status='reinstated'");
  });
});
