import Link from "next/link";
import { AchievementBadgeGlyph } from "@/components/achievement-badges";
import {
  achievementCollection,
  achievementHolderStats,
  type AchievementCatalogueEntry,
  type AchievementHolderStat,
} from "@/lib/achievement-badges";
import { readStudioDraft, type StudioProfileQuery } from "@/lib/profiles-server";
import { sessionClient } from "@/lib/supabase";

export const metadata = { title: "Achievements", robots: { index: false, follow: false } };

const categories = [
  ["identity", "Identity"],
  ["contribution", "Contributions"],
  ["community", "Community"],
  ["reach", "Reach"],
  ["activity", "Activity"],
  ["growth", "Growth"],
  ["seasonal", "Seasonal"],
  ["collectible", "Collectibles"],
] as const;

const views = [
  ["all", "All badges"],
  ["earned", "Earned"],
  ["in_progress", "In progress"],
  ["locked", "Not earned"],
  ["revoked", "Revoked"],
] as const;

type Query = StudioProfileQuery & {
  view?: string | string[];
  category?: string | string[];
  q?: string | string[];
};

type AchievementCardEntry = AchievementCatalogueEntry & { scope: "account" | "profile" };

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function compact(value: number) {
  return value.toLocaleString("en-GB");
}

function filterUrl(profileId: string, view: string, category: string, query: string) {
  const params = new URLSearchParams({ profile: profileId });
  if (view !== "all") params.set("view", view);
  if (category !== "all") params.set("category", category);
  if (query) params.set("q", query);
  return "/studio/badges?" + params.toString();
}

function requirementLabel(entry: AchievementCatalogueEntry) {
  if (entry.awardMode === "manual") return "Awarded by the Snoozer team after review";
  if (entry.awardMode === "event") return "Granted for verified event participation or an approved contribution";
  if (entry.awardMode === "cosmetic") {
    return "Optional cosmetic collectible. It is not an earned performance or trust milestone.";
  }
  return "Earn this by meeting the requirement above";
}

function AchievementCard({
  entry,
  holderStat,
  holderStatsAvailable,
}: {
  entry: AchievementCardEntry;
  holderStat?: { holder_count: number; eligible_accounts: number; holder_percentage: number };
  holderStatsAvailable: boolean;
}) {
  const progress = entry.target && entry.target > 0
    ? Math.min(100, Math.round(entry.progress / entry.target * 100))
    : 0;
  const status = entry.state === "earned" ? "Earned"
    : entry.state === "in_progress" ? "In progress"
    : entry.state === "revoked" ? "Revoked" : "Not earned";
  const earnedDate = entry.earnedAt ? new Date(entry.earnedAt).toLocaleDateString("en-GB") : null;
  const holderLabel = holderStat
    ? holderStat.eligible_accounts > 0
      ? "Earned by " + holderStat.holder_percentage.toFixed(1) + "% · " + compact(holderStat.holder_count) + " accounts"
      : "No verified accounts yet"
    : holderStatsAvailable ? "No holder data" : "Holder statistics unavailable";

  return <article className="studio-achievement-card" data-category={entry.category} data-rarity={entry.rarity}>
    <div className="studio-achievement-icon">
      <AchievementBadgeGlyph iconKey={entry.iconKey} label={entry.name + ". " + entry.description} />
    </div>
    <div className="studio-achievement-copy">
      <div className="studio-achievement-heading">
        <div className="studio-achievement-title-copy">
          <h3>{entry.name}</h3>
          <p>{entry.description}</p>
        </div>
        <span className="studio-achievement-state" data-state={entry.state}>{status}</span>
      </div>
      <div className="studio-achievement-tags">
        <span>{entry.scope === "account" ? "Account" : "Profile"}</span>
        <span data-rarity={entry.rarity}>{entry.rarity}</span>
        <span>{entry.category}</span>
      </div>
      {entry.awardSource === "owner"
        ? <p className="studio-achievement-requirement">
            Included through the platform owner&apos;s complete collection access. This does not change milestone statistics or create a purchase.
          </p>
        : entry.awardMode === "automatic" && entry.target !== null
          ? <div className="studio-achievement-progress">
              <div className="studio-achievement-progress-label">
                <span>{entry.state === "earned" ? "Requirement met" : "Progress"}</span>
                <strong>{compact(entry.progress)} / {compact(entry.target)}</strong>
              </div>
              <div className="studio-achievement-progress-track" role="progressbar"
                aria-label={entry.name + " progress"} aria-valuemin={0} aria-valuemax={entry.target}
                aria-valuenow={Math.min(entry.progress, entry.target)}>
                <span style={{ width: progress + "%" }} />
              </div>
            </div>
          : <p className="studio-achievement-requirement">{requirementLabel(entry)}</p>}
      {entry.isShopItem && <p className="studio-achievement-requirement">
        <Link href="/studio/shop">View cosmetic shop and availability</Link>
      </p>}
      <div className="studio-achievement-footer">
        <span className="studio-achievement-holder" title="Holder percentage uses verified Snoozer accounts as its denominator">
          {holderLabel}
        </span>
        {earnedDate && <time dateTime={entry.earnedAt ?? undefined}>Earned {earnedDate}</time>}
      </div>
    </div>
  </article>;
}

export default async function AchievementsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const params = await searchParams;
  const draft = await readStudioDraft(params.profile);

  if (!draft) {
    return <main className="shell studio-shell studio-achievements-page">
      <header className="studio-page-heading">
        <div>
          <p className="eyebrow">YOUR COLLECTION</p>
          <h1>Achievements</h1>
          <p className="muted">Earn badges by building your profile, growing your reach and contributing to Snoozer.</p>
        </div>
      </header>
      <section className="studio-dashboard-panel studio-achievements-empty">
        <span aria-hidden="true">✧</span>
        <h2>Claim a profile to start collecting achievements</h2>
        <p className="muted">Your account achievements and profile milestones will appear here once you have a Snoozer profile.</p>
        <Link className="button primary" href="/studio">Claim a profile</Link>
      </section>
    </main>;
  }

  const selectedView = first(params.view);
  const view = views.some(([value]) => value === selectedView) ? selectedView : "all";
  const selectedCategory = first(params.category);
  const category = categories.some(([value]) => value === selectedCategory) ? selectedCategory : "all";
  const query = first(params.q).trim().slice(0, 80);
  const client = await sessionClient();
  const [collectionResponse, holderResponse] = await Promise.all([
    client.rpc("get_my_achievements", { p_profile: draft.profile_id }),
    client.rpc("get_public_achievement_holder_stats"),
  ]);
  const parsedCollection = achievementCollection.safeParse(collectionResponse.data);
  const parsedHolderStats = achievementHolderStats.safeParse(holderResponse.data);
  const holderMap = new Map<string, AchievementHolderStat>(
    (parsedHolderStats.success ? parsedHolderStats.data : []).map((item) => [item.slug, item] as const),
  );
  const collection = parsedCollection.success ? parsedCollection.data : null;
  const allEntries: AchievementCardEntry[] = collection
    ? [
      ...collection.account.catalogue.map((entry) => ({ ...entry, scope: "account" as const })),
      ...collection.profile.catalogue.map((entry) => ({ ...entry, scope: "profile" as const })),
    ]
    : [];
  const normalizedQuery = query.toLocaleLowerCase("en-GB");
  const filteredEntries = allEntries.filter((entry) => {
    if (view !== "all" && entry.state !== view) return false;
    if (category !== "all" && entry.category !== category) return false;
    if (normalizedQuery && !(entry.name + " " + entry.description).toLocaleLowerCase("en-GB").includes(normalizedQuery)) return false;
    return true;
  });
  const accountEntries = filteredEntries.filter((entry) => entry.scope === "account");
  const profileEntries = filteredEntries.filter((entry) => entry.scope === "profile");
  const earnedCount = allEntries.filter((entry) => entry.state === "earned").length;
  const inProgressCount = allEntries.filter((entry) => entry.state === "in_progress").length;
  const selectedProfileUrl = "/" + draft.username;
  const categoriesWithAll = [["all", "All categories"] as const, ...categories];
  const buildFilterUrl = (next: { view?: string; category?: string; q?: string }) =>
    filterUrl(draft.profile_id, next.view ?? view, next.category ?? category, next.q ?? query);
  const categoryLabel = categories.find(([value]) => value === category)?.[1] ?? "Badge catalogue";

  return <main className="shell studio-shell studio-achievements-page">
    <header className="studio-page-heading">
      <div>
        <p className="eyebrow">YOUR COLLECTION</p>
        <h1>Achievements</h1>
        <p className="muted">A catalogue of account awards and profile milestones, with your current progress and the rules for earning each one.</p>
      </div>
      {draft.published_revision !== null && <Link className="button" href={selectedProfileUrl} target="_blank" rel="noreferrer">View profile <span aria-hidden="true">↗</span></Link>}
    </header>

    {!collection
      ? <p className="message error" role="alert">
          Your achievement collection is temporarily unavailable. The Phase 2 database migration must be present before Studio can load personal progress.
        </p>
      : <>
          <section className="studio-achievements-summary" aria-label="Achievement totals">
            <article><span>Earned</span><strong>{compact(earnedCount)}</strong><small>Across your account and selected profile</small></article>
            <article><span>In progress</span><strong>{compact(inProgressCount)}</strong><small>Automatic milestones you have started</small></article>
            <article><span>Catalogue</span><strong>{compact(allEntries.length)}</strong><small>Including team awards and future cosmetics</small></article>
          </section>

          <section className="studio-achievements-controls" aria-label="Filter achievements">
            <nav className="studio-achievement-view-filters" aria-label="Achievement status">
              {views.map(([value, label]) => <Link key={value} href={buildFilterUrl({ view: value })}
                aria-current={view === value ? "page" : undefined} className={view === value ? "is-active" : ""}>{label}</Link>)}
            </nav>
            <form action="/studio/badges" method="get" className="studio-achievement-search">
              <input type="hidden" name="profile" value={draft.profile_id} />
              <input type="hidden" name="view" value={view} />
              <label>
                <span className="sr-only">Search achievements</span>
                <input type="search" name="q" maxLength={80} defaultValue={query} placeholder="Search badges..." />
              </label>
              <label>
                <span className="sr-only">Category</span>
                <select name="category" defaultValue={category}>
                  {categoriesWithAll.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <button className="button small" type="submit">Filter</button>
            </form>
          </section>

          <div className="studio-achievement-results-heading">
            <div>
              <h2>{category === "all" ? "Badge catalogue" : categoryLabel + " badges"}</h2>
              <p className="muted">{compact(filteredEntries.length)} of {compact(allEntries.length)} badges shown</p>
            </div>
            {holderResponse.error && <span className="studio-achievement-stats-note">Holder percentages temporarily unavailable</span>}
          </div>

          {filteredEntries.length === 0
            ? <section className="studio-dashboard-panel studio-achievements-empty">
                <h2>No matching achievements</h2>
                <p className="muted">Try another category or clear your search.</p>
                <Link className="button" href={buildFilterUrl({ view: "all", category: "all", q: "" })}>Clear filters</Link>
              </section>
            : <>
                {accountEntries.length > 0 && <section className="studio-achievement-section" aria-labelledby="studio-account-achievements-title">
                  <div className="studio-achievement-section-heading">
                    <h2 id="studio-account-achievements-title">Account achievements</h2>
                    <span>{compact(accountEntries.length)}</span>
                  </div>
                  <div className="studio-achievement-grid">
                    {accountEntries.map((entry) => <AchievementCard key={"account:" + entry.slug} entry={entry}
                      holderStat={holderMap.get(entry.slug)} holderStatsAvailable={parsedHolderStats.success} />)}
                  </div>
                </section>}
                {profileEntries.length > 0 && <section className="studio-achievement-section" aria-labelledby="studio-profile-achievements-title">
                  <div className="studio-achievement-section-heading">
                    <h2 id="studio-profile-achievements-title">@{draft.username} achievements</h2>
                    <span>{compact(profileEntries.length)}</span>
                  </div>
                  <div className="studio-achievement-grid">
                    {profileEntries.map((entry) => <AchievementCard key={"profile:" + entry.slug} entry={entry}
                      holderStat={holderMap.get(entry.slug)} holderStatsAvailable={parsedHolderStats.success} />)}
                  </div>
                </section>}
              </>}
          <p className="studio-achievement-disclaimer">Progress updates when Snoozer records a relevant activity or when this catalogue is refreshed. Platform-owner collection access is complimentary and does not alter milestone statistics or create shop purchases. Team and event awards remain restricted to authorised review. Cosmetic collectibles can be purchased when checkout is available in the shop.</p>
        </>}
  </main>;
}
