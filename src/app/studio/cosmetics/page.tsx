import Link from "next/link";
import { z } from "zod";
import { requireAccount } from "@/lib/profiles-server";
import { studioProfileList } from "@/lib/studio-profile-list";
import { AchievementBadgeGlyph } from "@/components/achievement-badges";
import { setProfileCosmetic } from "./actions";

export const metadata = {
  title: "Profile Cosmetics · Snoozer Studio",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const inventorySchema = z.array(z.strictObject({
  slug: z.enum(["rich","vampire","ghost","fairy","mysterious","lucky-number"]),
  name: z.string().min(1).max(64),
  description: z.string().min(1).max(240),
  iconKey: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  rarity: z.string(),
  slot: z.enum(["avatar","border","name","background","links","glow"]),
  variant: z.enum(["rich-gold","vampire-crimson","ghost-mist","fairy-sparkle","mysterious-veil","lucky-emerald"]),
  owned: z.boolean(),
  ownedAt: z.string().nullable(),
  equipped: z.boolean(),
})).max(6);

const slotLabels = {
  avatar: "Avatar treatment",
  border: "Profile border",
  name: "Name effect",
  background: "Background treatment",
  links: "Link treatment",
  glow: "Profile glow",
} as const;

function statusMessage(status: string) {
  switch (status) {
    case "equipped": return "Cosmetic equipped. Your published profile will show it immediately.";
    case "removed": return "Cosmetic removed from this profile.";
    case "not-owned": return "That cosmetic is not currently owned by this account.";
    case "unavailable": return "That cosmetic is no longer available to equip.";
    case "save-failed": return "The cosmetic could not be saved. Your existing profile settings are unchanged.";
    case "invalid": return "The cosmetic selection was invalid.";
    default: return "";
  }
}

export default async function ProfileCosmeticsPage({
  searchParams,
}: {
  searchParams: Promise<{ profile?: string | string[]; status?: string | string[] }>;
}) {
  const { client } = await requireAccount("/studio/cosmetics");
  const params = await searchParams;
  const requestedProfile = Array.isArray(params.profile) ? params.profile[0] : params.profile;
  const status = Array.isArray(params.status) ? params.status[0] ?? "" : params.status ?? "";

  const { data: profileData, error: profileError } = await client.rpc("list_my_profiles");
  const profiles = studioProfileList.safeParse(profileData);
  if (profileError || !profiles.success) {
    return <main className="shell studio-shell studio-cosmetics-page stack">
      <h1>Profile Cosmetics</h1>
      <p role="alert">Your profile list is temporarily unavailable. No settings have been changed.</p>
    </main>;
  }

  if (profiles.data.length === 0) {
    return <main className="shell studio-shell studio-cosmetics-page stack">
      <header className="studio-page-heading">
        <div><p className="eyebrow">SNOOZER / COLLECTION</p><h1>Profile Cosmetics</h1></div>
      </header>
      <section className="studio-dashboard-panel studio-achievements-empty">
        <h2>Create a profile first</h2>
        <p className="muted">Claim your Snoozer address before equipping profile cosmetics.</p>
        <Link className="button primary" href="/studio">Open Studio overview</Link>
      </section>
    </main>;
  }

  const requested = requestedProfile && z.uuid().safeParse(requestedProfile).success
    ? profiles.data.find((item) => item.id === requestedProfile)
    : undefined;
  const activeProfile = requested ?? profiles.data[0]!;
  const { data, error } = await client.rpc("get_my_profile_cosmetic_inventory", {
    p_profile: activeProfile.id,
  });
  const inventory = inventorySchema.safeParse(data);
  const message = statusMessage(status);

  return <main className="shell studio-shell studio-cosmetics-page stack">
    <header className="studio-page-heading studio-cosmetics-heading">
      <div>
        <p className="eyebrow">SNOOZER / PROFILE PERSONALISATION</p>
        <h1>Profile Cosmetics</h1>
        <p className="muted">Equip cosmetic collectibles you already own. Each collectible only changes appearance; it never grants a plan, role, badge or account permission.</p>
      </div>
      <div className="studio-cosmetics-heading-actions">
        {activeProfile.published
          ? <Link className="button" href={"/" + activeProfile.username} target="_blank" rel="noreferrer">View profile ↗</Link>
          : <Link className="button" href={"/studio/builder?profile=" + encodeURIComponent(activeProfile.id)}>Open Page Builder ↗</Link>}
        <Link className="button primary" href="/studio/shop">Open cosmetic shop</Link>
      </div>
    </header>

    {message && <p className="message" role="status">{message}</p>}

    <section className="studio-dashboard-panel studio-cosmetics-profile-picker" aria-label="Choose profile">
      <div>
        <p className="eyebrow">EQUIPPING ON</p>
        <strong>@{activeProfile.username}</strong>
        <span>{activeProfile.published ? "Published profile" : "Draft profile"}</span>
      </div>
      <nav aria-label="Your profiles">
        {profiles.data.map((item) => <Link
          key={item.id}
          href={"/studio/cosmetics?profile=" + encodeURIComponent(item.id)}
          aria-current={item.id === activeProfile.id ? "page" : undefined}
          className={item.id === activeProfile.id ? "is-active" : ""}
        >@{item.username}</Link>)}
      </nav>
    </section>

    {error || !inventory.success
      ? <section className="studio-dashboard-panel studio-achievements-empty" role="alert">
          <h2>Your cosmetic collection is unavailable</h2>
          <p className="muted">The collection could not be loaded. Your purchases and equipped profile settings have not been changed.</p>
        </section>
      : <>
          <div className="studio-cosmetics-summary">
            <span><strong>{inventory.data.filter((item) => item.owned).length}</strong> owned</span>
            <span><strong>{inventory.data.filter((item) => item.equipped).length}</strong> equipped</span>
            <span><strong>{inventory.data.length}</strong> cosmetics in this collection</span>
          </div>
          <section className="studio-cosmetics-grid" aria-label="Cosmetic collection">
            {inventory.data.map((item) => <article className="studio-cosmetic-card" data-owned={item.owned ? "true" : "false"} key={item.slug}>
              <div className="studio-cosmetic-card-top">
                <span className="studio-cosmetic-glyph" data-variant={item.variant}>
                  <AchievementBadgeGlyph iconKey={item.iconKey} label={item.name + ". " + item.description}/>
                </span>
                <span className="studio-cosmetic-rarity">{item.rarity}</span>
              </div>
              <div className="studio-cosmetic-copy">
                <p className="eyebrow">{slotLabels[item.slot]}</p>
                <h2>{item.name}</h2>
                <p>{item.description}</p>
              </div>
              <div className="studio-cosmetic-card-bottom">
                {!item.owned
                  ? <><span className="studio-cosmetic-state">Not owned</span><Link className="button small" href="/studio/shop">Visit shop</Link></>
                  : item.equipped
                    ? <><span className="studio-cosmetic-state is-equipped" role="status">Equipped</span>
                        <form action={setProfileCosmetic}>
                          <input type="hidden" name="profile" value={activeProfile.id}/>
                          <input type="hidden" name="slug" value={item.slug}/>
                          <input type="hidden" name="state" value="remove"/>
                          <button className="button small" type="submit">Unequip</button>
                        </form></>
                    : <><span className="studio-cosmetic-state">Owned</span>
                        <form action={setProfileCosmetic}>
                          <input type="hidden" name="profile" value={activeProfile.id}/>
                          <input type="hidden" name="slug" value={item.slug}/>
                          <input type="hidden" name="state" value="equip"/>
                          <button className="button primary small" type="submit">Equip cosmetic</button>
                        </form></>}
              </div>
            </article>)}
          </section>
          <p className="studio-cosmetic-disclaimer">You can equip one cosmetic per visual slot on each profile. Ownership belongs to your Snoozer account, so you can use the same collectible on any profile you own. If an award is revoked after a verified refund or dispute, the cosmetic is automatically hidden from the public profile.</p>
        </>}
  </main>;
}
