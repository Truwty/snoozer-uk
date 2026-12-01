import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AchievementBadgeGlyph } from "@/components/achievement-badges";
import { requireOwner } from "@/lib/owner/auth";
import { awardAchievement, revokeAchievement } from "./actions";

export const metadata = { title: "Owner · Achievements", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const uuid = z.uuid();
const userSearchResult = z.object({
  id: uuid,
  email: z.string().nullable(),
  verified: z.boolean(),
  created_at: z.string(),
  profile_count: z.number().int().nonnegative(),
  restricted: z.boolean(),
  is_owner: z.boolean(),
});
const userSearchResults = z.array(userSearchResult).max(50);
const targetAccount = z.object({
  id: uuid,
  email: z.string().nullable(),
  verified: z.boolean(),
  created_at: z.string(),
  is_owner: z.boolean(),
  profiles: z.array(z.object({
    id: uuid,
    username: z.string().min(1).max(40),
    published: z.boolean(),
  })).max(100),
});
const achievementCategory = z.enum([
  "identity", "contribution", "community", "reach", "activity", "growth", "seasonal", "collectible",
]);
const achievementRarity = z.enum(["common", "uncommon", "rare", "epic", "legendary", "mythic"]);
const ownerCatalogueEntry = z.object({
  slug: z.string().min(2).max(64),
  name: z.string().min(1).max(64),
  description: z.string().min(1).max(240),
  iconKey: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  category: achievementCategory,
  rarity: achievementRarity,
  scope: z.enum(["account", "profile"]),
  mode: z.enum(["manual", "event"]),
});
const ownerAwardEntry = z.object({
  id: uuid,
  slug: z.string().min(2).max(64),
  name: z.string().min(1).max(64),
  description: z.string().min(1).max(240),
  iconKey: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  category: achievementCategory,
  rarity: achievementRarity,
  scope: z.enum(["account", "profile"]),
  profileId: uuid.nullable(),
  profileUsername: z.string().nullable(),
  source: z.enum(["automatic", "owner", "event", "shop", "legacy"]),
  reason: z.string().nullable(),
  awardedAt: z.string(),
  revokedAt: z.string().nullable(),
  revocationReason: z.string().nullable(),
  isPublic: z.boolean(),
});
const ownerAchievementData = z.object({
  catalogue: z.array(ownerCatalogueEntry).max(200),
  awards: z.array(ownerAwardEntry).max(500),
});

type SearchResult = z.infer<typeof userSearchResult>;
type Account = z.infer<typeof targetAccount>;
type CatalogueEntry = z.infer<typeof ownerCatalogueEntry>;
type AwardEntry = z.infer<typeof ownerAwardEntry>;

const feedback: Record<string, string> = {
  awarded: "Achievement awarded. The database recorded the reason and Owner action in the audit ledger.",
  revoked: "Achievement revoked. The original award remains in the ledger with its revocation reason.",
  "mfa-required": "This action requires an Owner session at AAL2. Complete Owner MFA, then reload this page.",
  invalid: "The submitted values are invalid. Check the selected achievement, profile and reason.",
  denied: "The database rejected the action. Check the account, permissions and audit log before retrying.",
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unknown date"
    : date.toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }) + " UTC";
}

function scopeLabel(entry: CatalogueEntry) {
  return entry.scope === "account" ? "Account award" : "Profile award";
}

function CatalogueCard({
  entry,
  ownerId,
  query,
  profiles,
}: {
  entry: CatalogueEntry;
  ownerId: string;
  query: string;
  profiles: Account["profiles"];
}) {
  return <article className="panel stack" data-achievement={entry.slug}>
    <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
      <span style={{
        display: "grid", placeItems: "center", flex: "0 0 42px", width: 42, height: 42,
        border: "1px solid rgba(216,251,134,.16)", borderRadius: 8,
        background: "rgba(216,251,134,.06)", color: "#d8fb86",
      }}>
        <AchievementBadgeGlyph iconKey={entry.iconKey} label={entry.name + ". " + entry.description} />
      </span>
      <div style={{ minWidth: 0, display: "grid", gap: 4 }}>
        <h3>{entry.name}</h3>
        <p className="muted">{entry.description}</p>
        <small>{scopeLabel(entry)} · {entry.mode === "manual" ? "Manual recognition" : "Verified event / contribution"}</small>
      </div>
    </div>
    <form action={awardAchievement} className="stack">
      <input type="hidden" name="owner" value={ownerId} />
      <input type="hidden" name="slug" value={entry.slug} />
      <input type="hidden" name="q" value={query} />
      {entry.scope === "profile" && <label>
        Target profile
        <select name="profile" defaultValue="" required disabled={profiles.length === 0}>
          <option value="" disabled>Select a profile</option>
          {profiles.map((profile) => <option key={profile.id} value={profile.id}>
            @{profile.username}{profile.published ? " · Published" : " · Draft"}
          </option>)}
        </select>
      </label>}
      {entry.scope === "account" && <input type="hidden" name="profile" value="" />}
      <label>
        Award reason
        <textarea name="reason" minLength={8} maxLength={500} required
          placeholder="Record the specific reason for this recognition." />
      </label>
      <button className="button primary" type="submit" disabled={entry.scope === "profile" && profiles.length === 0}>
        Award {entry.name}
      </button>
    </form>
  </article>;
}

function AwardRecord({
  award,
  ownerId,
  query,
}: {
  award: AwardEntry;
  ownerId: string;
  query: string;
}) {
  const canRevoke = !award.revokedAt && (award.source === "owner" || award.source === "event");
  const scope = award.scope === "account"
    ? "Account"
    : award.profileUsername ? "@" + award.profileUsername : "Profile";
  return <article className="panel stack" data-award={award.id}>
    <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
      <span style={{
        display: "grid", placeItems: "center", flex: "0 0 38px", width: 38, height: 38,
        border: "1px solid rgba(216,251,134,.14)", borderRadius: 8,
        background: "rgba(216,251,134,.05)", color: "#d8fb86",
      }}>
        <AchievementBadgeGlyph iconKey={award.iconKey} label={award.name + ". " + award.description} />
      </span>
      <div style={{ minWidth: 0, display: "grid", gap: 4 }}>
        <h3>{award.name}</h3>
        <p className="muted">{scope} · {award.source} · {award.isPublic ? "Public on eligible profiles" : "Hidden from public profiles"}</p>
        <small>Awarded {dateLabel(award.awardedAt)}</small>
      </div>
    </div>
    {award.reason && <p><strong>Reason:</strong> {award.reason}</p>}
    {award.revokedAt
      ? <p className="muted">Revoked {dateLabel(award.revokedAt)}{award.revocationReason ? " · " + award.revocationReason : ""}</p>
      : canRevoke
        ? <form action={revokeAchievement} className="stack">
            <input type="hidden" name="owner" value={ownerId} />
            <input type="hidden" name="award" value={award.id} />
            <input type="hidden" name="q" value={query} />
            <label>
              Revocation reason
              <input name="reason" minLength={8} maxLength={500} required placeholder="Explain why this award is being revoked." />
            </label>
            <button className="button danger" type="submit">Revoke award</button>
          </form>
        : <small className="muted">Read-only award source. It cannot be revoked from this manual/event panel.</small>}
  </article>;
}

export default async function OwnerAchievementsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; user?: string | string[]; admin?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = first(params.q).trim().slice(0, 120);
  const selectedId = first(params.user);
  const selected = selectedId ? uuid.safeParse(selectedId) : null;
  if (selected && !selected.success) notFound();

  const { client } = await requireOwner();
  let searchResults: SearchResult[] = [];
  let searchError = false;
  if (query) {
    const { data, error } = await client.rpc("owner_user_search_page", {
      p_query: query,
      p_before_created: null,
      p_before_id: null,
      p_limit: 20,
    });
    const parsed = userSearchResults.safeParse(data);
    searchError = Boolean(error) || !parsed.success;
    if (parsed.success) searchResults = parsed.data;
  }

  let account: Account | null = null;
  let accountUnavailable = false;
  let adminData: z.infer<typeof ownerAchievementData> | null = null;
  let adminDataUnavailable = false;
  let aal2 = false;
  if (selected?.success) {
    const { data, error } = await client.rpc("owner_user_detail", { p_user: selected.data });
    const parsed = targetAccount.safeParse(data);
    if (!error && parsed.success) account = parsed.data;
    else accountUnavailable = true;

    if (account?.verified) {
      const mfa = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      aal2 = !mfa.error && mfa.data?.currentLevel === "aal2";
      if (aal2) {
        const { data: achievementData, error: achievementError } = await client.rpc(
          "owner_get_achievement_admin_data",
          { p_owner: account.id },
        );
        const validated = ownerAchievementData.safeParse(achievementData);
        if (!achievementError && validated.success) adminData = validated.data;
        else adminDataUnavailable = true;
      }
    }
  }

  const status = first(params.admin);
  return <main className="stack">
    <header>
      <p className="eyebrow">SNOOZER / RECOGNITION</p>
      <h1>Achievement administration</h1>
      <p className="muted">Find a verified account, review its recognition history, and issue or revoke manual and event awards. Every write is checked again by the AAL2-gated database functions and recorded in the Owner audit ledger.</p>
      <p className="muted"><Link href="/owner/security">Owner MFA settings</Link></p>
    </header>

    {feedback[status] && <p role={status === "awarded" || status === "revoked" ? "status" : "alert"}>{feedback[status]}</p>}

    <section className="panel stack" aria-labelledby="achievement-account-search">
      <h2 id="achievement-account-search">Find an account</h2>
      <form action="/owner/achievements" method="get" className="stack" role="search">
        <label>
          Email, username or account UID
          <input type="search" name="q" maxLength={120} required defaultValue={query}
            placeholder="Search for a Snoozer account" />
        </label>
        <button className="button" type="submit">Search accounts</button>
      </form>
      {query && (searchError
        ? <p role="alert">Account search is temporarily unavailable.</p>
        : searchResults.length === 0
          ? <p className="muted">No matching accounts found.</p>
          : <div className="owner-profiles-list">
              <table>
                <thead><tr><th scope="col">Account</th><th scope="col">Profiles</th><th scope="col">Verification</th><th scope="col">Access</th><th scope="col">Action</th></tr></thead>
                <tbody>{searchResults.map((person) => <tr key={person.id}>
                  <td><strong>{person.email ?? "No email"}</strong><br/><small>{person.id}</small></td>
                  <td>{person.profile_count}</td>
                  <td>{person.verified ? "Verified" : "Unverified"}</td>
                  <td>{person.is_owner ? "Owner" : person.restricted ? "Restricted" : "Standard"}</td>
                  <td><Link href={"/owner/achievements?" + new URLSearchParams({ q: query, user: person.id })}>Manage awards</Link></td>
                </tr>)}</tbody>
              </table>
            </div>)}
    </section>

    {selected?.success && <>
      {accountUnavailable
        ? <p role="alert">The selected account could not be loaded. Return to search and choose another account.</p>
        : account && <>
            <section className="panel stack" aria-labelledby="achievement-target-account">
              <h2 id="achievement-target-account">Selected account</h2>
              <p><strong>{account.email ?? "No email address"}</strong></p>
              <p className="muted"><code>{account.id}</code> · {account.verified ? "Verified" : "Not verified"} · {account.is_owner ? "Platform Owner" : "Member"}</p>
              <div className="actions">
                <span>{account.profiles.length} profile(s)</span>
                {account.profiles.filter((profile) => profile.published).map((profile) =>
                  <Link key={profile.id} href={"/" + profile.username} target="_blank" rel="noreferrer">@{profile.username}</Link>)}
              </div>
            </section>

            {!account.verified
              ? <p role="alert">This account is not email-verified. Manual or event achievements cannot be issued to it.</p>
              : !aal2
                ? <section className="panel stack" role="alert">
                    <h2>Owner MFA required</h2>
                    <p>This data and its controls require an AAL2 Owner session.</p>
                    <Link href="/owner/security">Complete Owner MFA</Link>
                  </section>
                : adminDataUnavailable
                  ? <p role="alert">The private achievement ledger is unavailable. No award controls have been loaded.</p>
                  : adminData && <>
                      <section className="stack" aria-labelledby="owner-achievement-catalogue">
                        <div>
                          <h2 id="owner-achievement-catalogue">Manual and event catalogue</h2>
                          <p className="muted">Only enabled manual/event entries are available here. Automatic milestones and future cosmetics are not manually claimable.</p>
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,310px),1fr))", gap: 12 }}>
                          {adminData.catalogue.map((entry) => <CatalogueCard key={entry.slug} entry={entry}
                            ownerId={account!.id} query={query} profiles={account!.profiles} />)}
                        </div>
                      </section>

                      <section className="stack" aria-labelledby="owner-achievement-ledger">
                        <div>
                          <h2 id="owner-achievement-ledger">Award history</h2>
                          <p className="muted">{adminData.awards.length} manual/event award record(s), including revoked history.</p>
                        </div>
                        {adminData.awards.length === 0
                          ? <div className="panel"><p className="muted">No manual or event awards have been recorded for this account.</p></div>
                          : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,310px),1fr))", gap: 12 }}>
                              {adminData.awards.map((award) => <AwardRecord key={award.id} award={award}
                                ownerId={account!.id} query={query} />)}
                            </div>}
                      </section>
                    </>}
          </>}
    </>}
  </main>;
}
