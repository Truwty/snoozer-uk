import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Global search", robots: { index: false, follow: false } };

const accountSchema = z.array(z.object({
  id: z.uuid(), email: z.string().nullable(), verified: z.boolean(),
  created_at: z.string(), profile_count: z.number(), restricted: z.boolean(), is_owner: z.boolean(),
}));
const profileSchema = z.array(z.object({
  id: z.uuid(), owner_id: z.uuid(), username: z.string(), display_name: z.string(),
  published: z.boolean(), moderated: z.boolean(), created_at: z.string(),
}));
const ticketSchema = z.object({
  discord: z.array(z.object({ id: z.string(), owner_discord_id: z.string(), subject: z.string(), category: z.string(), status: z.string(), updated_at: z.string() })),
  yapper: z.array(z.object({ id: z.string(), owner_id: z.string(), subject: z.string(), category: z.string(), status: z.string(), updated_at: z.string() })),
});
type TicketResult = {
  id: string; platform: "Discord" | "Yapper"; member: string;
  subject: string; category: string; status: string; updated_at: string;
};
const date = (value: string) => new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London",
}).format(new Date(value));

export default async function OwnerGlobalSearch({ searchParams }: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (raw ?? "").trim().slice(0, 120);
  const searchable = query.length >= 2;
  const { client } = await requireOwner();

  if (!searchable) {
    return <main className="owner-operations-page stack">
      <header className="owner-operations-hero">
        <div><p className="eyebrow">OWNER / SEARCH</p><h1>Global search</h1>
          <p className="muted">Search accounts, creator profiles and support records from one place.</p></div>
      </header>
      <section className="panel stack">
        <h2>Search the platform</h2>
        <form action="/owner/search" className="owner-global-search-form">
          <label htmlFor="owner-global-search">Search term</label>
          <input id="owner-global-search" type="search" name="q" minLength={2} maxLength={120} required defaultValue={query} placeholder="Email, username, account ID, ticket subject…"/>
          <button className="button primary" type="submit">Search</button>
        </form>
        <p className="owner-dashboard-footnote">Enter at least two characters. Search results are visible only to authenticated platform Owners.</p>
      </section>
    </main>;
  }

  const [accountsResult, profilesResult, ticketsResult] = await Promise.all([
    client.rpc("owner_user_search_page", { p_query: query, p_before_created: null, p_before_id: null, p_limit: 12 }),
    client.rpc("owner_profile_inventory_page", { p_query: query, p_before_created: null, p_before_id: null, p_limit: 12 }),
    client.rpc("owner_ticket_search", { p_query: query }),
  ]);
  const accounts = accountSchema.safeParse(accountsResult.data);
  const profiles = profileSchema.safeParse(profilesResult.data);
  const ticketData = ticketSchema.safeParse(ticketsResult.data);
  const tickets: TicketResult[] = ticketData.success ? [
    ...ticketData.data.discord.map((item) => ({
      id: item.id, platform: "Discord" as const, member: item.owner_discord_id,
      subject: item.subject, category: item.category, status: item.status, updated_at: item.updated_at,
    })),
    ...ticketData.data.yapper.map((item) => ({
      id: item.id, platform: "Yapper" as const, member: item.owner_id,
      subject: item.subject, category: item.category, status: item.status, updated_at: item.updated_at,
    })),
  ].sort((a, b) => b.updated_at.localeCompare(a.updated_at)) : [];

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">OWNER / SEARCH</p><h1>Global search</h1>
        <p className="muted">Results for “{query}” across account, profile and support inventories.</p></div>
      <Link className="button" href="/owner">Overview</Link>
    </header>
    <section className="panel stack">
      <form action="/owner/search" className="owner-global-search-form">
        <label htmlFor="owner-global-search-results">Search again</label>
        <input id="owner-global-search-results" type="search" name="q" minLength={2} maxLength={120} required defaultValue={query}/>
        <button className="button primary" type="submit">Search</button>
      </form>
    </section>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">PEOPLE</p><h2>Accounts</h2></div><Link href={"/owner/users?q=" + encodeURIComponent(query)}>Open full account search ↗</Link></div>
      {accountsResult.error || !accounts.success ? <p role="alert">Account search is unavailable.</p> : accounts.data.length === 0
        ? <p className="muted">No accounts matched this query.</p>
        : accounts.data.map((item) => <article className="owner-compact-record" key={item.id}>
            <div><strong>{item.email ?? item.id}</strong><small>{item.id} · {item.profile_count} profile(s) · {item.verified ? "Verified" : "Unverified"}{item.restricted ? " · Restricted" : ""}{item.is_owner ? " · Owner" : ""}</small></div>
            <Link href={"/owner/users/" + item.id}>Open account ↗</Link>
          </article>)}
    </section>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">CREATORS</p><h2>Profiles</h2></div><Link href={"/owner/profiles?q=" + encodeURIComponent(query)}>Open full profile search ↗</Link></div>
      {profilesResult.error || !profiles.success ? <p role="alert">Profile search is unavailable.</p> : profiles.data.length === 0
        ? <p className="muted">No profiles matched this query.</p>
        : profiles.data.map((item) => <article className="owner-compact-record" key={item.id}>
            <div><strong>{item.display_name} · @{item.username}</strong><small>{item.published ? "Published" : "Draft"} · {item.moderated ? "Moderated" : "Not moderated"} · Created {date(item.created_at)}</small></div>
            <Link href={"/owner/users/" + item.owner_id}>Open owner ↗</Link>
          </article>)}
    </section>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">COMMUNITY</p><h2>Support tickets</h2></div><Link href="/owner/support">Unified inbox ↗</Link></div>
      {ticketsResult.error || !ticketData.success
        ? <p role="alert">Support search is unavailable.</p>
        : tickets.length === 0
          ? <p className="muted">No support tickets matched this query.</p>
          : tickets.map((item) => <article className="owner-compact-record" key={item.platform + "-" + item.id}>
              <div><strong>{item.subject}</strong><small>{item.platform} · {item.category} · {item.status} · Member {item.member}</small></div>
              <small>{date(item.updated_at)}</small>
            </article>)}
      <p className="owner-dashboard-footnote">Only ticket subject, source, member reference and state are searched here. Conversation bodies and private staff notes are not indexed in global search.</p>
    </section>
  </main>;
}
