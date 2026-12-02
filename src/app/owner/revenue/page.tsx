import Link from "next/link";
import { requireOwner } from "@/lib/owner/auth";
import { storageAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Billing overview", robots: { index: false, follow: false } };

const money = (amount: number, currency: string) => new Intl.NumberFormat("en-GB", {
  style: "currency", currency: currency.toUpperCase(),
}).format(amount / 100);
const count = (value: number) => value.toLocaleString("en-GB");

export default async function OwnerRevenuePage() {
  await requireOwner();
  const db = storageAdmin().schema("snoozer");
  const now = new Date().toISOString();
  const [grants, prices, checkouts, holds, policy, cosmetics] = await Promise.all([
    db.from("entitlement_grants")
      .select("plan,source,starts_at,expires_at,revoked_at,payment_held")
      .is("revoked_at", null).eq("payment_held", false).lte("starts_at", now).gt("expires_at", now)
      .limit(5000),
    db.from("premium_live_prices")
      .select("plan,plan_version,billing_interval,currency,unit_amount,retired_at")
      .order("plan").order("billing_interval"),
    db.from("premium_live_checkouts")
      .select("status,last_status,created_at,last_checked_at")
      .order("created_at", { ascending: false }).limit(30),
    db.from("premium_live_invoice_holds")
      .select("reason,created_at")
      .order("created_at", { ascending: false }).limit(30),
    db.from("premium_live_policy")
      .select("checkout_enabled,tax_reviewed,legal_reviewed,reviewed_at")
      .maybeSingle(),
    db.from("achievement_shop_purchases")
      .select("amount,currency,verified_at,created_at")
      .not("verified_at", "is", null)
      .order("verified_at", { ascending: false }).limit(1000),
  ]);

  const activeGrants = grants.data ?? [];
  const paidGrants = activeGrants.filter((item) => item.source === "stripe");
  const courtesyGrants = activeGrants.filter((item) => ["staff", "launch_offer"].includes(item.source));
  const giftGrants = activeGrants.filter((item) => item.source === "gift");
  const verifiedCosmetics = cosmetics.data ?? [];
  const cosmeticTotals = new Map<string, number>();
  for (const item of verifiedCosmetics) cosmeticTotals.set(item.currency, (cosmeticTotals.get(item.currency) ?? 0) + item.amount);
  const checkoutStates = new Map<string, number>();
  for (const item of checkouts.data ?? []) checkoutStates.set(item.status, (checkoutStates.get(item.status) ?? 0) + 1);

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">INSIGHTS / BILLING</p><h1>Billing overview</h1>
        <p className="muted">A reconciled view of Snoozer entitlement records, configured prices and known payment-processing holds.</p></div>
      <div className="actions"><Link className="button" href="/studio/billing-diagnostics">Billing diagnostics</Link><Link className="button" href="/owner/premium">Premium administration</Link></div>
    </header>

    <section className="owner-dashboard-metrics" aria-label="Billing overview">
      <article className="owner-dashboard-metric"><span>Active Stripe-backed entitlements</span><strong>{grants.error ? "Unavailable" : count(paidGrants.length)}</strong><small>Current, non-held entitlement grants</small></article>
      <article className="owner-dashboard-metric"><span>Active complimentary access</span><strong>{grants.error ? "Unavailable" : count(courtesyGrants.length)}</strong><small>Staff and launch-offer grants</small></article>
      <article className="owner-dashboard-metric"><span>Active gift entitlements</span><strong>{grants.error ? "Unavailable" : count(giftGrants.length)}</strong><small>Gift-origin entitlements</small></article>
      <article className="owner-dashboard-metric"><span>Verified cosmetic purchases</span><strong>{cosmetics.error ? "Unavailable" : count(verifiedCosmetics.length)}</strong><small>One-time badge-shop purchase records</small></article>
    </section>

    {grants.error && <p role="alert">The entitlement ledger is unavailable. No entitlement totals have been inferred.</p>}
    <section className="panel stack">
      <div><p className="eyebrow">SUBSCRIPTION CONFIGURATION</p><h2>Configured Premium prices</h2></div>
      {prices.error ? <p role="alert">The Premium price catalogue is unavailable.</p> : prices.data?.length
        ? <div className="owner-profiles-list"><table><thead><tr><th scope="col">Plan</th><th scope="col">Billing interval</th><th scope="col">Price</th><th scope="col">Catalogue state</th></tr></thead><tbody>
            {prices.data.map((price) => <tr key={price.plan + "-" + price.billing_interval + "-" + price.plan_version}>
              <td>{price.plan.toUpperCase()}</td><td>{price.billing_interval}</td>
              <td>{money(price.unit_amount, price.currency)}</td><td>{price.retired_at ? "Retired" : "Current"}</td>
            </tr>)}
          </tbody></table></div>
        : <p className="muted">No Premium prices are registered.</p>}
      {policy.error ? <p role="alert">Checkout policy could not be read.</p> : policy.data && <div className="owner-analytics-summary">
        <article><span>Checkout policy</span><strong>{policy.data.checkout_enabled ? "Enabled" : "Disabled"}</strong></article>
        <article><span>Tax review</span><strong>{policy.data.tax_reviewed ? "Recorded" : "Required"}</strong></article>
        <article><span>Legal review</span><strong>{policy.data.legal_reviewed ? "Recorded" : "Required"}</strong></article>
        <article><span>Last review</span><strong>{policy.data.reviewed_at ? new Date(policy.data.reviewed_at).toLocaleDateString("en-GB") : "Not recorded"}</strong></article>
      </div>}
    </section>

    <section className="owner-operations-grid">
      <section className="panel stack">
        <div><p className="eyebrow">PAYMENT RECONCILIATION</p><h2>Recent checkout states</h2></div>
        {checkouts.error ? <p role="alert">Checkout reconciliation records are unavailable.</p> : checkoutStates.size === 0
          ? <p className="muted">No checkout reconciliation records were returned.</p>
          : [...checkoutStates.entries()].map(([status, value]) => <article className="owner-compact-record" key={status}>
              <strong>{status.replaceAll("_", " ")}</strong><strong>{count(value)}</strong>
            </article>)}
      </section>
      <section className="panel stack">
        <div><p className="eyebrow">INVOICE SAFETY</p><h2>Recorded invoice holds</h2></div>
        {holds.error ? <p role="alert">Invoice hold records are unavailable.</p> : (holds.data ?? []).length === 0
          ? <p className="muted">No invoice holds were returned.</p>
          : (holds.data ?? []).slice(0, 8).map((hold, index) => <article className="owner-compact-record" key={hold.created_at + "-" + index}>
              <div><strong>Payment reconciliation hold</strong><small>{hold.reason}</small></div>
              <small>{new Date(hold.created_at).toLocaleDateString("en-GB")}</small>
            </article>)}
      </section>
    </section>

    <section className="panel stack">
      <div><p className="eyebrow">ONE-TIME COSMETICS</p><h2>Verified badge-shop purchase volume</h2></div>
      {cosmetics.error ? <p role="alert">Verified cosmetic purchase records are unavailable.</p> : cosmeticTotals.size === 0
        ? <p className="muted">No verified cosmetic purchase receipts were returned.</p>
        : <div className="owner-analytics-summary">{[...cosmeticTotals.entries()].map(([currency, amount]) => <article key={currency}>
            <span>Verified purchase value · {currency.toUpperCase()}</span><strong>{money(amount, currency)}</strong>
          </article>)}</div>}
      <p className="owner-dashboard-footnote">This total is limited to rows with a recorded verification timestamp and only covers the one-time cosmetic shop purchase table.</p>
    </section>

    <section className="panel stack">
      <div><p className="eyebrow">REVENUE ACCURACY</p><h2>What this page does not claim</h2></div>
      <p>Active entitlements are not the same thing as cash received. The current local ledger does not contain complete Stripe invoice line amounts and billing periods for every subscription, so this page deliberately does not calculate gross subscription revenue, net revenue, churn or MRR.</p>
      <p>Use Stripe’s verified financial reporting for cash revenue and invoices. Snoozer’s entitlement and checkout reconciliation records remain the source for whether a plan is currently granted inside the product.</p>
    </section>
  </main>;
}
