import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Owned profile cosmetics", () => {
  it("maps only the six existing cosmetic collectibles to fixed visual slots", async () => {
    const migration = await read("supabase/migrations/20261203090000_profile_cosmetic_equipment.sql");
    for (const slug of ["rich","vampire","ghost","fairy","mysterious","lucky-number"]) {
      expect(migration).toContain("('" + slug + "'");
    }
    expect(migration).toContain("profile_cosmetic_catalog_slug_slot_unique");
    expect(migration).toContain("unique (profile_id,slot)");
    expect(migration).not.toContain("create product");
    expect(migration).not.toContain("stripe.prices.create");
  });

  it("keeps account ownership in the existing achievement award ledger", async () => {
    const migration = await read("supabase/migrations/20261203090000_profile_cosmetic_equipment.sql");
    expect(migration).toContain("aw.owner_id=actor and aw.profile_id is null");
    expect(migration).toContain("aw.achievement_slug=c.slug and aw.revoked_at is null");
    expect(migration).toContain("This cosmetic is not owned by your account");
    expect(migration).toContain("aw.achievement_slug=c.slug and aw.revoked_at is null");
    expect(migration).not.toContain("insert into snoozer.achievement_awards");
    expect(migration).not.toContain("delete from snoozer.achievement_awards");
  });

  it("keeps catalogue and equipment tables private with no direct client table grants", async () => {
    const migration = await read("supabase/migrations/20261203090000_profile_cosmetic_equipment.sql");
    for (const table of ["profile_cosmetic_catalog","profile_cosmetic_equipment"]) {
      expect(migration).toContain("alter table snoozer." + table + " enable row level security");
    }
    expect(migration).toContain("revoke all on snoozer.profile_cosmetic_catalog,snoozer.profile_cosmetic_equipment");
    expect(migration).toContain("from public,anon,authenticated,service_role");
    expect(migration).toContain("set search_path = ''");
  });

  it("checks verified profile ownership on inventory and equipment mutations", async () => {
    const migration = await read("supabase/migrations/20261203090000_profile_cosmetic_equipment.sql");
    expect(migration).toContain("actor uuid := snoozer.verified_user()");
    expect(migration).toContain("p.id=p_profile and p.owner_id=actor");
    expect(migration).toContain("for update");
    expect(migration).toContain("on conflict (profile_id,slot) do update");
    expect(migration).toContain("grant execute on function public.get_my_profile_cosmetic_inventory(uuid) to authenticated");
    expect(migration).toContain("grant execute on function public.set_profile_cosmetic_equipped(uuid,text,boolean) to authenticated");
  });

  it("only exposes equipped cosmetics on a published profile while ownership remains active", async () => {
    const migration = await read("supabase/migrations/20261203090000_profile_cosmetic_equipment.sql");
    const publicRead = migration.slice(
      migration.indexOf("create function public.get_published_profile_cosmetics"),
      migration.indexOf("revoke all on function public.get_my_profile_cosmetic_inventory"),
    );
    expect(publicRead).toContain("published.revision=p.published_revision");
    expect(publicRead).toContain("public.resolve_public_address(p_username)");
    expect(publicRead).toContain("not snoozer.public_profile_blocked(p.id,p.owner_id)");
    expect(publicRead).toContain("aw.owner_id=p.owner_id and aw.profile_id is null");
    expect(publicRead).toContain("aw.achievement_slug=c.slug and aw.revoked_at is null");
    expect(migration).toContain("grant execute on function public.get_published_profile_cosmetics(text) to anon,authenticated");
  });

  it("adds an authenticated Studio collection and uses the server action for equip changes", async () => {
    const [page, action, navigation] = await Promise.all([
      read("src/app/studio/cosmetics/page.tsx"),
      read("src/app/studio/cosmetics/actions.ts"),
      read("src/lib/studio-navigation.ts"),
    ]);
    expect(page).toContain('requireAccount("/studio/cosmetics")');
    expect(page).toContain('client.rpc("get_my_profile_cosmetic_inventory"');
    expect(page).toContain("name=\"profile\"");
    expect(page).toContain("name=\"slug\"");
    expect(action).toContain('requireAccount(nextPath)');
    expect(action).toContain('client.rpc("set_profile_cosmetic_equipped"');
    expect(action).toContain('p_equipped: state.data === "equip"');
    expect(navigation).toContain('href: "/studio/cosmetics"');
  });

  it("renders only server-verified owned cosmetics on public profiles", async () => {
    const [page, card, reader, styles] = await Promise.all([
      read("src/app/[username]/page.tsx"),
      read("src/components/profile-card.tsx"),
      read("src/lib/profile-cosmetics.ts"),
      read("src/app/styles.css"),
    ]);
    expect(page).toContain("readPublicProfileCosmetics(profile.username)");
    expect(page).toContain("cosmetics={cosmetics}");
    expect(reader).toContain('rpc("get_published_profile_cosmetics"');
    expect(reader).toContain("publicProfileCosmeticsSchema.safeParse(data)");
    expect(card).toContain("cosmetics.map((cosmetic) => cosmetic.slug)");
    expect(card).toContain("data-profile-cosmetics");
    expect(styles).toContain('.profile-card[data-profile-cosmetics~="rich"]');
    expect(styles).toContain("prefers-reduced-motion:reduce");
  });

  it("does not modify Premium subscriptions, plan entitlements or the existing live Stripe catalogue", async () => {
    const migration = await read("supabase/migrations/20261203090000_profile_cosmetic_equipment.sql");
    const page = await read("src/app/studio/cosmetics/page.tsx");
    expect(migration).not.toContain("snoozer.premium_live_prices");
    expect(migration).not.toContain("snoozer.entitlement_grants");
    expect(migration).not.toContain("premium_live_subscriptions");
    expect(page).not.toContain("stripe");
    expect(page).toContain("/studio/shop");
  });
});
