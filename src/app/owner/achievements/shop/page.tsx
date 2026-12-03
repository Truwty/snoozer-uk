import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { achievementShopLiveConfig } from "@/lib/achievement-shop-config";
import { configureCosmeticShopPrice, setCosmeticShopItem, setCosmeticShopPolicy } from "./actions";

export const metadata = { title: "Owner · Cosmetic shop", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const policySchema = z.object({
  singleton: z.boolean(),
  checkout_enabled: z.boolean(),
  tax_reviewed: z.boolean(),
  legal_reviewed: z.boolean(),
  automatic_tax_enabled: z.boolean(),
  reviewed_at: z.string().nullable(),
});
const itemSchema = z.object({
  slug: z.string().min(2).max(64),
  name: z.string().min(1).max(64),
  description: z.string().min(1).max(240),
  iconKey: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  rarity: z.string(),
  enabled: z.boolean(),
  priceId: z.string().nullable(),
  productId: z.string().nullable(),
  currency: z.string().nullable(),
  amount: z.number().int().nullable(),
  taxBehavior: z.string().nullable(),
  retiredAt: z.string().nullable(),
});
const adminSchema = z.object({
  policy: policySchema,
  items: z.array(itemSchema).max(100),
});

const statusMessages: Record<string, string> = {
  invalid: "Check the submitted values and reason.",
  "mfa-required": "Owner MFA AAL2 is required for shop administration.",
  "stripe-unavailable": "Live Stripe read access is unavailable. No price mapping was saved.",
  "price-not-approved": "The Price must be active, live, one-time GBP, have a valid amount and have explicit tax behaviour.",
  "product-metadata-mismatch": "The Product must be active/live and have snoozer_badge_shop=true plus the exact snoozer_achievement_slug metadata.",
  "save-failed": "The database rejected the configuration. Check the Owner audit log before retrying.",
  "price-saved": "Stripe Price verified and recorded. Checkout remains subject to the separate policy and server release gates.",
  "item-saved": "Cosmetic listing state updated.",
  "policy-saved": "Shop policy saved. Server-side checkout enablement remains a separate release gate.",
  "review-required": "Checkout cannot be enabled until both tax and legal review are marked complete.",
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function priceLabel(amount: number | null, currency: string | null) {
  if (amount === null || currency !== "gbp") return "Not configured";
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(amount / 100);
}

export default async function OwnerAchievementShopPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { client } = await requireOwner();
  const mfa = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  const aal2 = !mfa.error && mfa.data?.currentLevel === "aal2";
  const params = await searchParams;
  const status = first(params.status);
  let adminData: z.infer<typeof adminSchema> | null = null;
  let unavailable = false;

  if (aal2) {
    const { data, error } = await client.rpc("owner_get_achievement_shop_admin_data");
    const parsed = adminSchema.safeParse(data);
    if (!error && parsed.success) adminData = parsed.data;
    else unavailable = true;
  }

  const envReady = Boolean(achievementShopLiveConfig());
  return <main className="stack">
    <div className="actions">
      <Link href="/owner/achievements">← Achievement administration</Link>
      <Link href="/owner/security">Owner MFA</Link>
      <Link href="/owner/revenue">Cosmetic sales reporting</Link>
      <Link href="/studio/shop">Open storefront ↗</Link>
    </div>
    <header>
      <p className="eyebrow">SNOOZER / RECOGNITION</p>
      <h1>Cosmetic shop</h1>
      <p className="muted">Configure the existing cosmetic collectible offers and their one-time Stripe Prices. Owner, Staff, Verified, contribution, event and measured milestones cannot be listed or sold here. Sales summaries are available in the Financial Centre.</p>
    </header>

    {statusMessages[status] && <p role={status === "price-saved" || status === "item-saved" || status === "policy-saved" ? "status" : "alert"}>
      {statusMessages[status]}
    </p>}

    <section className="panel stack">
      <h2>Release gates</h2>
      <p>All gates default to off. The storefront shows items as unavailable until there is an Owner-approved Stripe Price, the item is enabled, tax and legal review are recorded, and the two server-only release variables are configured.</p>
      <p>Server Checkout configuration: <strong>{envReady ? "Enabled by server configuration" : "Disabled by server configuration"}</strong></p>
      {!envReady && <p role="alert">Server checkout is currently locked. The required separate shop environment gates and live Stripe webhook configuration are not all enabled.</p>}
      {!aal2
        ? <p role="alert">Complete Owner MFA AAL2 to view or change private shop configuration.</p>
        : unavailable
          ? <p role="alert">Shop configuration is unavailable. The Phase 7 migration must be present in the connected database before this screen can load.</p>
          : adminData && <>
              <dl className="owner-shop-policy-summary">
                <div><dt>Checkout policy</dt><dd>{adminData.policy.checkout_enabled ? "Enabled" : "Disabled"}</dd></div>
                <div><dt>Tax review</dt><dd>{adminData.policy.tax_reviewed ? "Recorded" : "Required"}</dd></div>
                <div><dt>Legal review</dt><dd>{adminData.policy.legal_reviewed ? "Recorded" : "Required"}</dd></div>
                <div><dt>Automatic tax</dt><dd>{adminData.policy.automatic_tax_enabled ? "On" : "Off"}</dd></div>
              </dl>
              <form action={setCosmeticShopPolicy} className="stack">
                <h3>Shop policy</h3>
                <label>Checkout state
                  <select name="checkout" defaultValue={String(adminData.policy.checkout_enabled)}>
                    <option value="false">Disabled</option>
                    <option value="true">Enabled (requires completed reviews and a listed item)</option>
                  </select>
                </label>
                <label>Tax review
                  <select name="tax" defaultValue={String(adminData.policy.tax_reviewed)}>
                    <option value="false">Not reviewed</option>
                    <option value="true">Reviewed</option>
                  </select>
                </label>
                <label>Legal review
                  <select name="legal" defaultValue={String(adminData.policy.legal_reviewed)}>
                    <option value="false">Not reviewed</option>
                    <option value="true">Reviewed</option>
                  </select>
                </label>
                <label>Stripe automatic tax
                  <select name="automatic_tax" defaultValue={String(adminData.policy.automatic_tax_enabled)}>
                    <option value="false">Off</option>
                    <option value="true">On</option>
                  </select>
                </label>
                <label>Reason for policy change
                  <input name="reason" minLength={8} maxLength={500} required placeholder="Record the review decision and why the setting is changing."/>
                </label>
                <button className="button primary" type="submit">Save shop policy (AAL2 required)</button>
              </form>
              {adminData.policy.reviewed_at && <p className="muted">Tax/legal review last recorded {new Date(adminData.policy.reviewed_at).toLocaleString("en-GB")}.</p>}
            </>}
    </section>

    <section className="stack">
      <div>
        <h2>Cosmetic catalogue</h2>
        <p className="muted">Registering a Price does not create Stripe products, charge an account or enable checkout. Create a dedicated live Product and one-time GBP Price in Stripe first. Set Product metadata <code>snoozer_badge_shop=true</code> and <code>snoozer_achievement_slug=the-exact-slug</code>. The form reads the Price and Product back from Stripe before saving the mapping.</p>
      </div>
      {!aal2
        ? <p role="alert">AAL2 Owner session required.</p>
        : unavailable || !adminData
          ? <p role="alert">Cosmetic catalogue data is unavailable.</p>
          : <div className="owner-shop-items">
              {adminData.items.map((item) => <article className="panel stack" key={item.slug} data-shop-slug={item.slug}>
                <div className="actions owner-shop-item-heading">
                  <div>
                    <h3>{item.name}</h3>
                    <p className="muted">{item.description}</p>
                  </div>
                  <span className={item.enabled ? "owner-shop-state is-enabled" : "owner-shop-state"}>
                    {item.enabled ? "Listed" : "Not listed"}
                  </span>
                </div>
                <dl className="owner-shop-price-details">
                  <div><dt>Slug</dt><dd><code>{item.slug}</code></dd></div>
                  <div><dt>Price</dt><dd>{priceLabel(item.amount,item.currency)}</dd></div>
                  <div><dt>Stripe Price</dt><dd><code>{item.priceId ?? "Not registered"}</code></dd></div>
                  <div><dt>Stripe Product</dt><dd><code>{item.productId ?? "Not registered"}</code></dd></div>
                  <div><dt>Tax behaviour</dt><dd>{item.taxBehavior ?? "Not reviewed"}</dd></div>
                </dl>
                <form action={configureCosmeticShopPrice} className="stack">
                  <input type="hidden" name="slug" value={item.slug}/>
                  <label>Live Stripe Price ID
                    <input name="price" pattern="price_[A-Za-z0-9]{1,128}" required placeholder="price_…" defaultValue={item.priceId ?? ""}/>
                  </label>
                  <label>Reason for this price mapping
                    <input name="reason" minLength={8} maxLength={500} required placeholder="Explain the approved offer and its intended use."/>
                  </label>
                  <button className="button" type="submit">Verify and save Price (AAL2 required)</button>
                </form>
                <form action={setCosmeticShopItem} className="stack">
                  <input type="hidden" name="slug" value={item.slug}/>
                  <input type="hidden" name="enabled" value={String(!item.enabled)}/>
                  <label>Listing reason
                    <input name="reason" minLength={8} maxLength={500} required placeholder="Explain why this cosmetic is being listed or unlisted."/>
                  </label>
                  <button className={item.enabled ? "button danger" : "button"} type="submit" disabled={!item.enabled && !item.priceId}>
                    {item.enabled ? "Unlist cosmetic" : "List cosmetic"}
                  </button>
                </form>
              </article>)}
            </div>}
    </section>
    <p className="muted">Every price mapping, listing decision and policy change is written to the Owner audit log. Checkout is one-time payment only, is reconciled through the existing Snoozer Stripe webhook, and does not touch Premium subscription products or entitlements.</p>
  </main>;
}
