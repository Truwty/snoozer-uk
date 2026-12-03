import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Draft cosmetic product families", () => {
  it("seeds four static frames, two animated frames, four backgrounds, four name effects and three profile effects", async () => {
    const migration = await read("supabase/migrations/20261203110656_cosmetic_product_families.sql");
    const groups = [
      ["static_frame", ["frame-obsidian","frame-aurora","frame-royal","frame-ember"]],
      ["animated_frame", ["frame-nebula","frame-prism"]],
      ["background", ["background-midnight","background-aurora","background-ember","background-void"]],
      ["name_effect", ["name-neon","name-gold","name-frost","name-cyber"]],
      ["profile_effect", ["effect-stardust","effect-pulse","effect-ethereal"]],
    ] as const;
    for (const [family, slugs] of groups) {
      for (const slug of slugs) expect(migration).toContain("'" + slug + "'");
      expect(migration).toContain('"family":"' + family + '"');
    }
  });

  it("keeps every new product family unlisted with no Stripe Price or Product created", async () => {
    const migration = await read("supabase/migrations/20261203110656_cosmetic_product_families.sql");
    expect(migration).toContain("is_shop_item,shop_enabled,enabled,sort_order,metadata");
    expect(migration).toContain("0,true,false,true,");
    expect(migration).toContain("on conflict (slug) do nothing");
    expect(migration).not.toContain("achievement_shop_prices");
    expect(migration).not.toContain("stripe.prices.create");
    expect(migration).not.toContain("stripe.products.create");
  });

  it("extends the private equipment catalogue without changing ownership or table grants", async () => {
    const migration = await read("supabase/migrations/20261203110656_cosmetic_product_families.sql");
    expect(migration).toContain("profile_cosmetic_catalog_variant_check");
    expect(migration).toContain("profile_cosmetic_catalog_variant_check");
    expect(migration).toContain("insert into snoozer.profile_cosmetic_catalog(slug,slot,variant)");
    expect(migration).toContain("('frame-nebula','border','frame-nebula')");
    expect(migration).toContain("('background-void','background','background-void')");
    expect(migration).toContain("('name-cyber','name','name-cyber')");
    expect(migration).toContain("('effect-ethereal','glow','effect-ethereal')");
    expect(migration).not.toContain("insert into snoozer.achievement_awards");
    expect(migration).not.toContain("grant execute");
  });

  it("exposes a server-authored family value for the storefront category tabs", async () => {
    const [migration, page, browser] = await Promise.all([
      read("supabase/migrations/20261203110702_cosmetic_shop_family_filtering.sql"),
      read("src/app/studio/shop/page.tsx"),
      read("src/components/cosmetic-shop-browser.tsx"),
    ]);
    expect(migration).toContain("'family'");
    expect(migration).toContain("c.metadata->>'family'");
    expect(migration).toContain("else 'collectible'");
    expect(page).toContain('family: z.enum(["collectible","static_frame","animated_frame","background","name_effect","profile_effect","seasonal"])');
    expect(browser).toContain("Avatar Frames");
    expect(browser).toContain("Backgrounds");
    expect(browser).toContain("Name Effects");
    expect(browser).toContain("Profile Effects");
  });

  it("validates the expanded catalogue at public and authenticated Studio boundaries", async () => {
    const [reader, page, action, styles] = await Promise.all([
      read("src/lib/profile-cosmetics.ts"),
      read("src/app/studio/cosmetics/page.tsx"),
      read("src/app/studio/cosmetics/actions.ts"),
      read("src/app/styles.css"),
    ]);
    expect(reader).toContain('"frame-obsidian"');
    expect(reader).toContain('"effect-ethereal"');
    expect(reader).toContain(".max(59)");
    expect(reader).toContain('"new-year-midnight-frame"');
    expect(page).toContain("profileCosmeticSlugs");
    expect(page).toContain("profileCosmeticVariants");
    expect(action).toContain("z.enum(profileCosmeticSlugs)");
    expect(styles).toContain('.profile-card[data-profile-cosmetics~="frame-nebula"]');
    expect(styles).toContain('.profile-card[data-profile-cosmetics~="background-void"]');
    expect(styles).toContain('.profile-card[data-profile-cosmetics~="name-cyber"]');
    expect(styles).toContain('.profile-card[data-profile-cosmetics~="effect-ethereal"]');
    expect(styles).toContain("prefers-reduced-motion:reduce");
  });
});
