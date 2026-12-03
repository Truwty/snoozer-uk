import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Owner billing and registry visibility", () => {
  it("keeps financial reporting read-only and distinct from entitlements", async () => {
    const page = await read("src/app/owner/revenue/page.tsx");
    expect(page).toContain("await requireOwner()");
    expect(page).toContain('client.rpc("owner_revenue_snapshot")');
    expect(page).toContain("getStripeFinancialReport");
    expect(page).toContain("cosmetic_sales_by_item");
    expect(page).toContain("Cosmetic shop sales by item");
    expect(page).toContain("This report is separate from subscription MRR");
    expect(page).toContain("Gross invoice amounts paid, before refunds and credit notes");
    expect(page).toContain("not modified by this reporting view");
    expect(page).not.toContain("stripe.refunds.create");
  });

  it("exports item-level cosmetic sales without exposing purchaser details", async () => {
    const route = await read("src/app/owner/revenue/export/route.ts");
    expect(route).toContain('client.rpc("owner_revenue_snapshot")');
    expect(route).toContain("cosmetic_sales_by_item");
    expect(route).toContain("active_gross_amount");
    expect(route).toContain("refunded_purchases");
    expect(route).toContain("disputed_purchases");
    expect(route).toContain("fraud_holds");
    expect(route).not.toContain("owner_id");
    expect(route).not.toContain("email");
  });

  it("keeps Owner registry view protected and read-only", async () => {
    const page = await read("src/app/owner/security/registry/page.tsx");
    expect(page).toContain("await requireOwner()");
    expect(page).toContain('client.rpc("owner_registry_list")');
    expect(page).toContain("read-only");
    expect(page).toContain("prevents self-removal");
    expect(page).not.toContain(".insert(");
    expect(page).not.toContain(".delete(");
  });
});
