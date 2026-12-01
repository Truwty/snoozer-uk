import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AchievementBadgeGlyph } from "@/components/achievement-badges";
import { sessionClient } from "@/lib/supabase";
import { achievementShopLiveConfig } from "@/lib/achievement-shop-config";
import { startAchievementShopCheckout } from "./actions";

export const metadata = {
  title: "Cosmetic shop · Snoozer",
  description: "Browse Snoozer cosmetic achievement collectibles.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const catalogueSchema = z.array(z.object({
  slug: z.string().min(2).max(64),
  name: z.string().min(1).max(64),
  description: z.string().min(1).max(240),
  iconKey: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  category: z.string(),
  rarity: z.string(),
  shopEnabled: z.boolean(),
  available: z.boolean(),
  price: z.object({
    currency: z.literal("gbp"),
    amount: z.number().int().positive(),
    taxBehavior: z.enum(["inclusive", "exclusive"]),
  }).nullable(),
  owned: z.boolean(),
  ownedAt: z.string().nullable(),
})).max(100);

type CatalogueItem = z.infer<typeof catalogueSchema>[number];

function CosmeticCard({ item }: { item: CatalogueItem }) {
  const price = item.price
    ? new Intl.NumberFormat("en-GB", { style: "currency", currency: item.price.currency.toUpperCase() })
        .format(item.price.amount / 100)
    : null;
  return <article className="studio-shop-card" data-rarity={item.rarity}>
    <div className="studio-shop-card-top">
      <span className="studio-shop-icon">
        <AchievementBadgeGlyph iconKey={item.iconKey} label={item.name + ". " + item.description} />
      </span>
      <span className="studio-shop-rarity">{item.rarity}</span>
    </div>
    <div className="studio-shop-copy">
      <h2>{item.name}</h2>
      <p>{item.description}</p>
    </div>
    <div className="studio-shop-card-bottom">
      {item.owned
        ? <span className="studio-shop-owned" role="status">Owned</span>
        : item.available && price
          ? <div className="studio-shop-price">{price}<span> one-time</span></div>
          : <span className="studio-shop-coming-soon">Coming soon</span>}
      {item.owned
        ? <Link className="button small" href="/studio/badges">View collection</Link>
        : item.available && price
          ? <form action={startAchievementShopCheckout} className="studio-shop-purchase-form">
              <input type="hidden" name="slug" value={item.slug}/>
              <label className="studio-shop-consent">
                <input type="checkbox" name="digital_content_consent" value="on" required/>
                <span>
                  I expressly request immediate digital delivery after payment and acknowledge that I lose my 14-day right to cancel once supply begins. Read the <Link href="/terms">Terms and Conditions</Link>.
                </span>
              </label>
              <button className="button primary small" type="submit">Purchase</button>
            </form>
          : <button className="button small" type="button" disabled>Unavailable</button>}
    </div>
  </article>;
}

export default async function AchievementShopPage({
  searchParams,
}: {
  searchParams: Promise<{ purchase?: string | string[] }>;
}) {
  const client = await sessionClient();
  const { data: auth } = await client.auth.getUser();
  if (!auth.user?.email_confirmed_at) redirect("/sign-in");

  const params = await searchParams;
  const status = Array.isArray(params.purchase) ? params.purchase[0] : params.purchase;
  const { data, error } = await client.rpc("get_my_achievement_shop_catalogue");
  const parsed = catalogueSchema.safeParse(data);
  const serverCheckoutReady = Boolean(achievementShopLiveConfig());
  const items = parsed.success
    ? parsed.data.map((item) => ({
        ...item,
        available: item.available && serverCheckoutReady,
        price: item.available && serverCheckoutReady ? item.price : null,
      }))
    : [];

  return <main className="shell studio-shell stack studio-shop-page">
      <header className="studio-shop-heading">
        <div>
          <p className="eyebrow">SNOOZER / COLLECTIBLES</p>
          <h1>Cosmetic shop</h1>
          <p className="muted">Optional cosmetic collectibles for your Snoozer account. Purchases never unlock Owner, Staff, Verified, contribution or earned milestone achievements.</p>
        </div>
        <Link className="button small" href="/studio/badges">Your achievements</Link>
      </header>

      {status === "processing" && <p role="status">
        Stripe has returned you to Snoozer. Your collectible appears as owned only after the signed payment webhook verifies the completed purchase. Refresh this page in a moment.
      </p>}
      {status === "cancelled" && <p role="status">Checkout was cancelled. No collectible was granted.</p>}
      {status === "consent-required" && <p role="alert">Please confirm the immediate digital delivery and cancellation-right acknowledgement before continuing.</p>}
      {status === "unavailable" && <p role="alert">
        Cosmetic checkout is unavailable. No purchase was confirmed. Check your collection before retrying if a previous payment may have completed.
      </p>}

      {error || !parsed.success
        ? <p role="alert">The cosmetic catalogue is temporarily unavailable.</p>
        : items.length === 0
          ? <section className="studio-dashboard-panel studio-achievements-empty">
              <h2>No cosmetics are listed yet</h2>
              <p className="muted">The cosmetic catalogue is being prepared. No payment can be started until each item has an approved Stripe product and price, tax and legal review are complete, and the separate server checkout gates are enabled.</p>
            </section>
          : <>
              <div className="studio-shop-grid">
                {items.map((item) => <CosmeticCard key={item.slug} item={item}/>)}
              </div>
              <p className="studio-shop-disclaimer">
                All items are optional cosmetic account achievements. Prices are one-time GBP payments where shown. Ownership is granted only after Snoozer verifies the live Stripe payment and confirms the billing country is the United Kingdom; non-UK payments are automatically refunded. Returning from Checkout alone does not confirm a purchase. Refunds, disputes and confirmed fraud alerts can revoke shop ownership pending review.
              </p>
            </>}
  </main>;
}
