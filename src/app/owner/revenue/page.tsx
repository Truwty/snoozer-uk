import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { getStripeFinancialReport } from "@/lib/owner/stripe-financial-report";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Financial centre", robots: { index: false, follow: false } };

const snapshotSchema = z.object({
  grants: z.array(z.object({ plan: z.string(), source: z.string() })),
  prices: z.array(z.object({ plan: z.string(), plan_version: z.number(), billing_interval: z.string(), currency: z.string(), unit_amount: z.number(), retired_at: z.string().nullable() })),
  checkouts: z.array(z.object({ status: z.string(), last_status: z.string().nullable(), created_at: z.string(), last_checked_at: z.string().nullable() })),
  holds: z.array(z.object({ reason: z.string(), created_at: z.string() })),
  policy: z.object({ checkout_enabled: z.boolean(), tax_reviewed: z.boolean(), legal_reviewed: z.boolean(), reviewed_at: z.string().nullable() }).nullable(),
  cosmetics: z.array(z.object({
    slug: z.string(), name: z.string(), amount: z.number(), currency: z.string(),
    status: z.enum(["active","refunded","disputed","fraud","reinstated"]), verified_at: z.string(), created_at: z.string(),
  })),
  cosmetic_sales_by_item: z.array(z.object({
    slug: z.string(), name: z.string(), currency: z.string(),
    verified_purchases: z.number().int().nonnegative(),
    active_purchases: z.number().int().nonnegative(),
    active_gross_amount: z.number().int().nonnegative(),
    refunded_purchases: z.number().int().nonnegative(),
    disputed_purchases: z.number().int().nonnegative(),
    fraud_holds: z.number().int().nonnegative(),
    reinstated_purchases: z.number().int().nonnegative(),
  })),
});
const money = (amount: number, currency: string) => {
  const formatter = new Intl.NumberFormat("en-GB", { style: "currency", currency: currency.toUpperCase() });
  const minorUnitScale = 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2);
  return formatter.format(amount / minorUnitScale);
};
const count = (value: number) => value.toLocaleString("en-GB");
const monthLabel = (value: string) => new Intl.DateTimeFormat("en-GB",{month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(value+"-01T00:00:00Z"));

export default async function OwnerRevenuePage() {
  const { client } = await requireOwner();
  const [result, stripe] = await Promise.all([
    client.rpc("owner_revenue_snapshot"),
    getStripeFinancialReport(),
  ]);
  const parsed = snapshotSchema.safeParse(result.data);
  const data = parsed.success ? parsed.data : null;
  const activeGrants = data?.grants ?? [];
  const paidGrants = activeGrants.filter((item) => item.source === "stripe");
  const courtesyGrants = activeGrants.filter((item) => ["staff", "launch_offer"].includes(item.source));
  const giftGrants = activeGrants.filter((item) => item.source === "gift");
  const verifiedCosmetics = data?.cosmetics ?? [];
  const cosmeticSalesByItem = data?.cosmetic_sales_by_item ?? [];
  const cosmeticTotals = new Map<string, number>();
  for (const item of cosmeticSalesByItem) {
    cosmeticTotals.set(item.currency, (cosmeticTotals.get(item.currency) ?? 0) + item.active_gross_amount);
  }
  const checkoutStates = new Map<string, number>();
  for (const item of data?.checkouts ?? []) checkoutStates.set(item.status, (checkoutStates.get(item.status) ?? 0) + 1);

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">INSIGHTS / FINANCE</p><h1>Financial centre</h1>
        <p className="muted">Read-only financial reporting from the existing Snoozer Stripe account, alongside verified entitlement and checkout records.</p></div>
      <div className="actions"><Link className="button" href="/owner/revenue/export">Export summary CSV</Link><a className="button" href="https://dashboard.stripe.com/" target="_blank" rel="noreferrer">Open Stripe dashboard ↗</a><Link className="button" href="/studio/billing-diagnostics">Billing diagnostics</Link></div>
    </header>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">STRIPE / PROVIDER-VERIFIED</p><h2>Subscription and paid invoice reporting</h2></div>
        <span className="owner-feature-state">Read-only</span></div>
      {stripe.state === "not_configured"
        ? <p className="muted">The existing LIVE Stripe read credentials are not available to the application. No revenue or MRR values have been estimated. The current entitlement and price information below remains available through Snoozer&apos;s protected database read model.</p>
        : stripe.state === "unavailable"
          ? <p role="alert">{stripe.reason}</p>
          : <>
              <p className="owner-dashboard-footnote">Provider account verified · report checked {new Date(stripe.checkedAt).toLocaleString("en-GB",{timeZone:"Europe/London"})} · invoice period {new Date(stripe.periodStart).toLocaleDateString("en-GB")} to {new Date(stripe.periodEnd).toLocaleDateString("en-GB")}</p>
              <div className="owner-dashboard-metrics">
                <article className="owner-dashboard-metric"><span>Active subscriptions</span><strong>{count(stripe.activeSubscriptions)}</strong><small>{stripe.subscriptionsComplete ? "All returned pages read" : "Pagination cap reached · partial count"}</small></article>
                <article className="owner-dashboard-metric"><span>Paid invoices read</span><strong>{count(stripe.invoicesRead)}</strong><small>{stripe.invoicesComplete ? "12-month period fully paginated" : "Pagination cap reached · partial history"}</small></article>
                <article className="owner-dashboard-metric"><span>MRR currencies</span><strong>{count(stripe.mrrByCurrency.length)}</strong><small>Never combine currencies</small></article>
                <article className="owner-dashboard-metric"><span>Unsupported recurring items</span><strong>{count(stripe.unsupportedRecurringItems)}</strong><small>Excluded from MRR totals</small></article>
              </div>
              <div className="owner-operations-grid">
                <section className="panel stack">
                  <h3>Monthly recurring revenue</h3>
                  {stripe.mrrByCurrency.length===0 ? <p className="muted">No supported recurring subscription items were returned.</p> : stripe.mrrByCurrency.map(item=><article className="owner-compact-record" key={item.currency}>
                    <div><strong>{money(item.amount,item.currency)}</strong><small>{item.currency.toUpperCase()} · normalised active recurring subscription value per month</small></div>
                    <span>{stripe.subscriptionsComplete && stripe.unsupportedRecurringItems===0 ? "Complete source coverage" : "Partial coverage"}</span>
                  </article>)}
                  <p className="owner-dashboard-footnote">MRR normalises supported monthly and annual recurring list prices for active subscriptions. It does not deduct subscription discounts/coupons or taxes, and excludes metered usage. It is not cash received. Unsupported billing intervals or capped pagination make the result partial.</p>
                </section>
                <section className="panel stack">
                  <h3>Paid invoice totals by month</h3>
                  {stripe.paidInvoicesByMonth.length===0 ? <p className="muted">No paid invoices were returned for the selected period.</p> : <div className="owner-profiles-list"><table><thead><tr><th>Month</th><th>Currency</th><th>Paid invoice amount</th></tr></thead><tbody>
                    {stripe.paidInvoicesByMonth.map(item=><tr key={item.month+item.currency}><td>{monthLabel(item.month)}</td><td>{item.currency.toUpperCase()}</td><td>{money(item.amount,item.currency)}</td></tr>)}
                  </tbody></table></div>}
                  <p className="owner-dashboard-footnote">Gross invoice amounts paid, before refunds and credit notes. This is not net settlement or bank payout reporting.</p>
                </section>
              </div>
            </>}
    </section>

    <section className="panel stack">
      <div><p className="eyebrow">SNOOZER / ENTITLEMENTS</p><h2>Paid access and checkout configuration</h2></div>
      {result.error || !data ? <p role="alert">The protected billing read model is unavailable. No entitlement totals have been inferred.</p> : <>
        <div className="owner-dashboard-metrics" aria-label="Billing overview">
          <article className="owner-dashboard-metric"><span>Stripe-backed entitlements</span><strong>{count(paidGrants.length)}</strong><small>Current entitlement grants</small></article>
          <article className="owner-dashboard-metric"><span>Complimentary access</span><strong>{count(courtesyGrants.length)}</strong><small>Staff and launch-offer grants</small></article>
          <article className="owner-dashboard-metric"><span>Gift entitlements</span><strong>{count(giftGrants.length)}</strong><small>Gift-origin grants</small></article>
          <article className="owner-dashboard-metric"><span>Verified cosmetic purchases</span><strong>{count(verifiedCosmetics.length)}</strong><small>One-time badge-shop purchases</small></article>
        </div>
        <section className="stack">
          <h3>Existing Snoozer subscription prices</h3>
          {data.prices.length
            ? <div className="owner-profiles-list"><table><thead><tr><th>Plan</th><th>Interval</th><th>Price</th><th>Catalogue state</th></tr></thead><tbody>{data.prices.map(price=><tr key={price.plan+"-"+price.billing_interval+"-"+price.plan_version}>
              <td>{price.plan.toUpperCase()}</td><td>{price.billing_interval}</td><td>{money(price.unit_amount,price.currency)}</td><td>{price.retired_at?"Retired":"Current"}</td>
            </tr>)}</tbody></table></div>
            : <p className="muted">No registered Premium prices were returned.</p>}
          {data.policy && <div className="owner-analytics-summary">
            <article><span>Checkout policy</span><strong>{data.policy.checkout_enabled?"Enabled":"Disabled"}</strong></article>
            <article><span>Tax review</span><strong>{data.policy.tax_reviewed?"Recorded":"Required"}</strong></article>
            <article><span>Legal review</span><strong>{data.policy.legal_reviewed?"Recorded":"Required"}</strong></article>
            <article><span>Last review</span><strong>{data.policy.reviewed_at?new Date(data.policy.reviewed_at).toLocaleDateString("en-GB"):"Not recorded"}</strong></article>
          </div>}
        </section>
        <section className="owner-operations-grid">
          <section className="panel stack"><h3>Recent checkout states</h3>
            {[...checkoutStates.entries()].length===0?<p className="muted">No checkout reconciliation records were returned.</p>:[...checkoutStates.entries()].map(([status,value])=><article className="owner-compact-record" key={status}><strong>{status.replaceAll("_"," ")}</strong><strong>{count(value)}</strong></article>)}
          </section>
          <section className="panel stack"><h3>Recorded invoice holds</h3>
            {data.holds.length===0?<p className="muted">No invoice holds were returned.</p>:data.holds.slice(0,8).map((hold,index)=><article className="owner-compact-record" key={hold.created_at+"-"+index}><div><strong>Payment reconciliation hold</strong><small>{hold.reason}</small></div><small>{new Date(hold.created_at).toLocaleDateString("en-GB")}</small></article>)}
          </section>
        </section>
        <section className="panel stack">
          <h3>Cosmetic shop sales by item</h3>
          <p className="muted">This report is separate from subscription MRR. Active gross is the recorded one-time purchase amount for items that remain active; it is not net payout, profit or tax-adjusted revenue.</p>
          {cosmeticTotals.size===0
            ? <p className="muted">No verified cosmetic purchase receipts have been recorded yet.</p>
            : <>
                <div className="owner-analytics-summary">
                  {[...cosmeticTotals.entries()].map(([currency,amount])=><article key={currency}>
                    <span>Active cosmetic gross · {currency.toUpperCase()}</span><strong>{money(amount,currency)}</strong>
                  </article>)}
                </div>
                <div className="owner-profiles-list">
                  <table>
                    <thead><tr><th>Cosmetic</th><th>Currency</th><th>Verified</th><th>Active</th><th>Active gross</th><th>Refunded</th><th>Disputed</th><th>Fraud holds</th><th>Reinstated</th></tr></thead>
                    <tbody>{cosmeticSalesByItem.map((item)=><tr key={item.slug+"-"+item.currency}>
                      <td>{item.name}</td><td>{item.currency.toUpperCase()}</td>
                      <td>{count(item.verified_purchases)}</td><td>{count(item.active_purchases)}</td>
                      <td>{money(item.active_gross_amount,item.currency)}</td><td>{count(item.refunded_purchases)}</td>
                      <td>{count(item.disputed_purchases)}</td><td>{count(item.fraud_holds)}</td>
                      <td>{count(item.reinstated_purchases)}</td>
                    </tr>)}</tbody>
                  </table>
                </div>
              </>}
        </section>
      </>}
    </section>

    <section className="panel stack">
      <h2>Financial safety boundaries</h2>
      <ul>
        <li>This page uses Stripe read endpoints only. It does not create Checkout sessions, issue refunds, cancel subscriptions or modify customer records.</li>
        <li>MRR is a normalised recurring value, not cash received. Paid invoice totals are gross before refunds and credit notes, not net settlement or bank payouts.</li>
        <li>Currency totals are kept separate. Partial pagination or unsupported recurring price types are explicitly labelled.</li>
        <li>Snoozer&apos;s entitlement records remain the source of truth for product access. Stripe provider records are the source for paid invoices and subscription state.</li>
        <li>Existing LIVE GBP prices, Checkout, webhook credentials and customer entitlements are not modified by this reporting view.</li>
      </ul>
    </section>
  </main>;
}
