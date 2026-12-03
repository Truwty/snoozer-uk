import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");
const slugs = ["new-year-midnight-frame","new-year-silver-halo","new-year-countdown-background","new-year-champagne-name","new-year-firework-links","new-year-gold-sparks","valentines-rose-frame","valentines-heart-halo","valentines-velvet-background","valentines-rose-name","valentines-petal-links","valentines-heart-glow","halloween-haunted-frame","halloween-bat-halo","halloween-moon-background","halloween-gothic-name","halloween-mist-links","halloween-soul-glow","thanksgiving-autumn-frame","thanksgiving-harvest-halo","thanksgiving-leaves-background","thanksgiving-copper-name","thanksgiving-ember-links","thanksgiving-amber-glow","anniversary-golden-frame","anniversary-crown-halo","anniversary-violet-background","anniversary-royal-name","anniversary-confetti-links","anniversary-gold-glow","christmas-snow-frame","christmas-star-halo","christmas-winter-background","christmas-festive-name","christmas-lights-links","christmas-snowfall-glow"] as const;

describe("Seasonal collection archive", () => {
  it("seeds exactly six cosmetics for each annual event in the existing catalogue", async () => {
    const migration = await read("supabase/migrations/20261203203621_seasonal_cosmetic_foundations.sql");
    expect(slugs).toHaveLength(36);
    expect(new Set(slugs).size).toBe(36);
    for (const slug of slugs) expect(migration).toContain("'" + slug + "'");
    for (const event of ["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]) {
      expect(slugs.filter((slug) => slug.startsWith(event + "-"))).toHaveLength(6);
      expect(migration).toContain('"season":"' + event + '","release_year":2026,"collection":"' + event + '-2026"');
    }
    expect(migration).not.toContain("insert into snoozer.achievement_awards");
  });

  it("publishes only safe catalogue information through a bounded read-only RPC", async () => {
    const migration = await read("supabase/migrations/20261203203644_seasonal_cosmetic_archive.sql");
    expect(migration).toContain("public.get_seasonal_cosmetic_archive");
    expect(migration).toContain("p_to_year - p_from_year > 4");
    expect(migration).toContain("'eventId',c.metadata->>'season'");
    expect(migration).toContain("'releaseYear',(c.metadata->>'release_year')::integer");
    expect(migration).toContain("grant execute on function public.get_seasonal_cosmetic_archive(integer,integer)");
    expect(migration).toContain("revoke all on function public.get_seasonal_cosmetic_archive(integer,integer)");
    expect(migration).not.toContain("'owner_id'");
    expect(migration).not.toContain("'ownedAt'");
    expect(migration).not.toContain("achievement_awards");
  });

  it("loads a validated flat array and keeps the public archive read-only", async () => {
    const [reader,page] = await Promise.all([
      read("src/lib/seasonal-collectibles.ts"),
      read("src/app/collections/page.tsx"),
    ]);
    expect(reader).toContain("z.infer<typeof seasonalCosmeticArchiveSchema>[number]");
    expect(reader).toContain('rpc("get_seasonal_cosmetic_archive"');
    expect(reader).toContain("return parsed.data");
    expect(page).toContain("Seasonal collections");
    expect(page).toContain("items.filter(item=>item.eventId===event.id)");
    expect(page).toContain("Ownership and availability are separate from the archive");
    expect(page).not.toContain("sessionClient");
  });

  it("links the event calendar to the permanent collection archive", async () => {
    const events = await read("src/app/events/page.tsx");
    expect(events).toContain('href="/collections"');
    expect(events).toContain("Browse collection archive");
  });
});
