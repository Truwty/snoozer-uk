import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Billing overview", robots: { index: false, follow: false } };

const snapshotSchema = z.object({
  grants: z.array(z.object({ plan: z.string(), source: z.string() })),
  prices: z.array(z.object({ plan: z.string(), plan_version: z.number(), billing_interval: z.string(), currency: z.string(), unit_amount: z.number(), retired_at: z.string().nullable() })),
  checkouts: z.array(z.object({ status: z.string(), last_status: z.string().nullable(), created_at: z.string(), last_checked_at: z.string().nullable() })),
  holds: z.array(z.object({ reason: z.string(), created_at: z.string() })),
  policy: z.object({ checkout_enabled: z.boolean(), tax_reviewed: z.boolean(), legal_reviewed: z.boolean(), reviewed_at: z.string().nullable() }).nullable(),
  cosmetics: z.array(z.object({ amount: z.number(), currency: z.string(), verified_at: z.string(), created_at: z.string() })),
});
const money = (amount: number, currency: string) => new Intl.NumberFormat("en-GB", {
  style: "currency", currency: currency.toUpperCase(),
}).format(amount / 100);
const count = (value: number) => value.toLocaleString("en-GB");

export default async function OwnerRevenuePage() {
  const { client } = await requireOwner();
  const result = await client.rpc("owner_revenue_snapshot");
  const parsed = snapshotSchema.safeParse(result.data);
  const data = parsed.success ? parsed.data : null;
  const activeGrants = data?.grants ?? [];
  const paidGrants = activeGrants.filter((item) => item.source === "stripe");
  const courtesyGrants = activeGrants.filter((item) => ["staff", "launch_offer"].includes(item.source));
  const giftGrants = activeGrants.filter((item) => item.source === "gift");
  const verifiedCosmetics = data?.cosmetics ?? [];
  const cosmeticTotals = new Map<string, number>();
  for (const item of verifiedCosmetics) cosmeticTotals.set(item.currency, (cosmeticTotals.get(item.currency) ?? 0) + item.amount);
  const checkoutStates = new Map<string, number>();
  for (const item of data?.checkouts ?? []) checkoutStates.set(item.status, (checkoutStates.get(item.status) ?? 0) + 1);

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">INSIGHTS / BILLING</p><h1>Billing overview</h1>
        <p className="muted">A reconciled view of Snoozer entitlement records, configured prices and known payment-processing holds.</p></div>
      <div className="actions"><Link className="button" href="/studio/billing-diagnostics">Billing diagnostics</Link><Link className="button" href="/owner/premium">Premium administration</Link></div>
    </header>

    {result.error || !data ? <section className="panel"><p role="alert">The protected billing read model is unavailable. No financial totals have been inferred.</p></section> : <>
      <section className="owner-dashboard-metrics" aria-label="Billing overview">
        <article className="owner-dashboard-metric"><span>Active Stripe-backed entitlements</span><strong>{count(paidGrants.length)}</strong><small>Current, non-held entitlement grants</small></article>
        <article className="owner-dashboard-metric"><span>Active complimentary access</span><strong>{count(courtesyGrants.length)}</strong><small>Staff and launch-offer grants</small></article>
        <article className="owner-dashboard-metric"><span>Active gift entitlements</span><strong>{count(giftGrants.length)}</strong><small>Gift-origin entitlements</small></article>
        <article className="owner-dashboard-metric"><span>Verified cosmetic purchases</span><strong>{count(verifiedCosmetics.length)}</strong><small>One-time badge-shop purchase records</small></article>
      </section>

      <section className="panel stack">
        <div><p className="eyebrow">SUBSCRIPTION CONFIGURATION</p><h2>Configured Premium prices</h2></div>
        {data.prices.length
          ? <div className="owner-profiles-list"><table><thead><tr><th scope="col">Plan</th><th scope="col">Billing interval</th><th scope="col">Price</th><th scope="col">Catalogue state</th></tr></thead><tbody>
              {data.prices.map((price) => <tr key={price.plan + "-" + price.billing_interval + "-" + price.plan_version}>
                <td>{price.plan.toUpperCase()}</td><td>{price.billing_interval}</td>
                <td>{money(price.unit_amount, price.currency)}</td><td>{price.retired_at ? "Retired" : "Current"}</td>
              </tr>)}
            </tbody></table></div>
          : <p className="muted">No Premium prices are registered.</p>}
        {data.policy && <div className="owner-analytics-summary">
          <article><span>Checkout policy</span><strong>{data.policy.checkout_enabled ? "Enabled" : "Disabled"}</strong></article>
          <article><span>Tax review</span><strong>{data.policy.tax_reviewed ? "Recorded" : "Required"}</strong></article>
          <article><span>Legal review</span><strong>{data.policy.legal_reviewed ? "Recorded" : "Required"}</strong></article>
          <article><span>Last review</span><strong>{data.policy.reviewed_at ? new Date(data.policy.reviewed_at).toLocaleDateString("en-GB") : "Not recorded"}</strong></article>
        </div>}
      </section>

      <section className="owner-operations-grid">
        <section className="panel stack">
          <div><p className="eyebrow">PAYMENT RECONCILIATION</p><h2>Recent checkout states</h2></div>
          {[...checkoutStates.entries()].length === 0
            ? <p className="muted">No checkout reconciliation records were returned.</p>
            : [...checkoutStates.entries()].map(([status, value]) => <article className="owner-compact-record" key={status}>
                <strong>{status.replaceAll("_", " ")}</strong><strong>{count(value)}</strong>
              </article>)}
        </section>
        <section className="panel stack">
          <div><p className="eyebrow">INVOICE SAFETY</p><h2>Recorded invoice holds</h2></div>
          {data.holds.length === 0
            ? <p className="muted">No invoice holds were returned.</p>
            : data.holds.slice(0, 8).map((hold, index) => <article className="owner-compact-record" key={hold.created_at + "-" + index}>
                <div><strong>Payment reconciliation hold</strong><small>{hold.reason}</small></div>
                <small>{new Date(hold.created_at).toLocaleDateString("en-GB")}</small>
              </article>)}
        </section>
      </section>

      <section className="panel stack">
        <div><p className="eyebrow">ONE-TIME COSMETICS</p><h2>Verified badge-shop purchase volume</h2></div>
        {cosmeticTotals.size === 0
          ? <p className="muted">No verified cosmetic purchase receipts were returned.</p>
          : <div className="owner-analytics-summary">{[...cosmeticTotals.entries()].map(([currency, amount]) => <article key={currency}>
              <span>Verified purchase value · {currency.toUpperCase()}</span><strong>{money(amount, currency)}</strong>
            </article>)}</div>}
        <p className="owner-dashboard-footnote">This total is limited to rows with a recorded verification timestamp and only covers the one-time cosmetic shop purchase table.</p>
      </section>

      <section className="panel stack">
        <div><p className="eyebrow">REVENUE ACCURACY</p><h2>What this page does not claim</h2></div>
        <p>Active entitlements are not the same thing as cash received. The current local ledger does not contain complete Stripe invoice line amounts and billing periods for every subscription, so this page deliberately does not calculate gross subscription revenue, net revenue, churn or MRR.</p>
        <p>Use Stripe’s verified financial reporting for cash revenue. Snoozer’s entitlement and checkout reconciliation records remain the source for whether a plan is currently granted inside the product.</p>
      </section>
    </>}
  </main>;
}
