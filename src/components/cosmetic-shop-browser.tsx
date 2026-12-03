"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AchievementBadgeGlyph } from "@/components/achievement-badges";
import { startAchievementShopCheckout } from "@/app/studio/shop/actions";

type ShopPrice = {
  currency: "gbp";
  amount: number;
  taxBehavior: "inclusive" | "exclusive";
} | null;

export type CosmeticShopItem = {
  slug: string;
  name: string;
  description: string;
  iconKey: string;
  category: string;
  rarity: string;
  shopEnabled: boolean;
  available: boolean;
  price: ShopPrice;
  owned: boolean;
  ownedAt: string | null;
  checkoutReady: boolean;
};

type Filter = "all" | "collectibles" | "owned";
type Sort = "featured" | "name" | "price-low" | "price-high" | "rarity";
const rarityOrder: Record<string, number> = {
  common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5,
};

function formatPrice(price: NonNullable<ShopPrice>) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: price.currency.toUpperCase(),
  }).format(price.amount / 100);
}

function CosmeticCard({ item }: { item: CosmeticShopItem }) {
  const price = item.price ? formatPrice(item.price) : null;
  return <article className="studio-shop-card" data-rarity={item.rarity} data-owned={item.owned ? "true" : "false"}>
    <div className="studio-shop-card-top">
      <span className="studio-shop-icon">
        <AchievementBadgeGlyph iconKey={item.iconKey as never} label={item.name + ". " + item.description} />
      </span>
      <span className="studio-shop-rarity">{item.rarity}</span>
    </div>
    <div className="studio-shop-copy">
      <h2>{item.name}</h2>
      <p>{item.description}</p>
      <span className="studio-shop-category">{item.category.replaceAll("_", " ")}</span>
    </div>
    <div className="studio-shop-card-bottom">
      <div className="studio-shop-offer">
        {item.owned
          ? <span className="studio-shop-owned" role="status">Owned</span>
          : price
            ? <div className="studio-shop-price">{price}<span> one-time</span></div>
            : <span className="studio-shop-coming-soon">Price not configured</span>}
        {price && !item.owned && !item.available && <span className="studio-shop-availability">Not currently available</span>}
      </div>
      {item.owned
        ? <Link className="button primary small" href="/studio/cosmetics">Equip on profile</Link>
        : item.available && item.checkoutReady && price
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
          : <button className="button small" type="button" disabled>
              {price ? "Checkout unavailable" : "Coming soon"}
            </button>}
    </div>
  </article>;
}

export function CosmeticShopBrowser({
  items,
}: {
  items: CosmeticShopItem[];
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("featured");
  const [search, setSearch] = useState("");

  const counts = useMemo(() => ({
    all: items.length,
    collectibles: items.filter((item) => item.category === "collectible").length,
    owned: items.filter((item) => item.owned).length,
  }), [items]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (filter === "owned" && !item.owned) return false;
      if (filter === "collectibles" && item.category !== "collectible") return false;
      if (!query) return true;
      return [item.name, item.slug, item.description, item.category, item.rarity]
        .some((value) => value.toLowerCase().includes(query));
    });
    if (sort === "name") filtered.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "price-low") filtered.sort((a, b) => (a.price?.amount ?? Number.MAX_SAFE_INTEGER) - (b.price?.amount ?? Number.MAX_SAFE_INTEGER));
    if (sort === "price-high") filtered.sort((a, b) => (b.price?.amount ?? -1) - (a.price?.amount ?? -1));
    if (sort === "rarity") filtered.sort((a, b) => (rarityOrder[b.rarity.toLowerCase()] ?? -1) - (rarityOrder[a.rarity.toLowerCase()] ?? -1));
    return filtered;
  }, [items, filter, sort, search]);

  return <section className="studio-shop-browser" aria-label="Cosmetic catalogue">
    <div className="studio-shop-toolbar">
      <div className="studio-shop-filters" role="group" aria-label="Filter cosmetics">
        <button type="button" aria-pressed={filter === "all"} className={filter === "all" ? "is-active" : ""} onClick={() => setFilter("all")}>
          All <span>{counts.all}</span>
        </button>
        <button type="button" aria-pressed={filter === "collectibles"} className={filter === "collectibles" ? "is-active" : ""} onClick={() => setFilter("collectibles")}>
          Collectibles <span>{counts.collectibles}</span>
        </button>
        <button type="button" aria-pressed={filter === "owned"} className={filter === "owned" ? "is-active" : ""} onClick={() => setFilter("owned")}>
          Owned <span>{counts.owned}</span>
        </button>
      </div>
      <div className="studio-shop-controls">
        <label className="studio-shop-search">
          <span>Search</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, rarity or description"/>
        </label>
        <label className="studio-shop-sort">
          <span>Sort by</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
            <option value="featured">Featured</option>
            <option value="name">Name A–Z</option>
            <option value="price-low">Price: low to high</option>
            <option value="price-high">Price: high to low</option>
            <option value="rarity">Rarity</option>
          </select>
        </label>
      </div>
    </div>
    {visible.length
      ? <div className="studio-shop-grid">
          {visible.map((item) => <CosmeticCard key={item.slug} item={item}/>)}
        </div>
      : <section className="studio-dashboard-panel studio-shop-no-results" role="status">
          <h2>No cosmetics match that search</h2>
          <p className="muted">Try another term or clear the current filters.</p>
          <button className="button small" type="button" onClick={() => { setFilter("all"); setSort("featured"); setSearch(""); }}>
            Clear filters
          </button>
        </section>}
  </section>;
}
