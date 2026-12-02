import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { storageAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Linked identities", robots: { index: false, follow: false } };

type YapperIdentity = {
  user_id: string;
  yapper_user_id: string;
  username: string;
  display_name: string | null;
  linked_at: string;
  last_authenticated_at: string;
};

const date = (value: string) => new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London",
}).format(new Date(value));

export default async function OwnerIdentitiesPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  await requireOwner();
  const params = await searchParams;
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (raw ?? "").trim().slice(0, 120);
  const uuid = z.uuid().safeParse(query);
  const pattern = "%" + query.replace(/[\\%_]/g, "\\$&") + "%";
  const db = storageAdmin().schema("snoozer");

  let discordQuery = db.from("discord_presence_links")
    .select("owner_id,discord_user_id,linked_at")
    .order("linked_at", { ascending: false }).limit(100);
  if (query) discordQuery = uuid.success
    ? discordQuery.eq("owner_id", query)
    : discordQuery.eq("discord_user_id", query);

  const yapperRequests = query
    ? uuid.success
      ? [db.from("yapper_auth_identities").select("user_id,yapper_user_id,username,display_name,linked_at,last_authenticated_at").eq("user_id", query).limit(100)]
      : [
          db.from("yapper_auth_identities").select("user_id,yapper_user_id,username,display_name,linked_at,last_authenticated_at").eq("yapper_user_id", query).limit(100),
          db.from("yapper_auth_identities").select("user_id,yapper_user_id,username,display_name,linked_at,last_authenticated_at").ilike("username", pattern).limit(100),
          db.from("yapper_auth_identities").select("user_id,yapper_user_id,username,display_name,linked_at,last_authenticated_at").ilike("display_name", pattern).limit(100),
        ]
    : [db.from("yapper_auth_identities").select("user_id,yapper_user_id,username,display_name,linked_at,last_authenticated_at").order("linked_at", { ascending: false }).limit(100)];

  const [discordResult, ...yapperResults] = await Promise.all([discordQuery, ...yapperRequests]);
  const discordLinks = discordResult.data ?? [];
  const yapperMap = new Map<string, YapperIdentity>();
  for (const result of yapperResults) {
    for (const item of result.data ?? []) yapperMap.set(item.user_id, item);
  }
  const yapperLinks = [...yapperMap.values()].sort((a, b) => b.linked_at.localeCompare(a.linked_at));
  const failures = Number(Boolean(discordResult.error)) + yapperResults.filter((result) => result.error).length;

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">PEOPLE / ACCOUNT CONNECTIONS</p><h1>Linked identities</h1>
        <p className="muted">Verified links between Snoozer accounts and their connected Discord or Yapper identities. This view does not infer identity matches.</p></div>
      <Link className="button" href="/owner/users">Account inventory</Link>
    </header>

    <section className="panel stack">
      <form action="/owner/identities" className="owner-global-search-form">
        <label htmlFor="owner-identity-search">Search exact account/external ID or Yapper username</label>
        <input id="owner-identity-search" name="q" type="search" minLength={2} maxLength={120} defaultValue={query} placeholder="Snoozer UID, Discord ID, Yapper ID or username…"/>
        <button className="button primary" type="submit">Search identities</button>
      </form>
      {query && <p className="owner-dashboard-footnote">Showing exact ID matches and Yapper username/display-name matches for the supplied query.</p>}
    </section>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">DISCORD</p><h2>Discord account links</h2></div><span className="owner-section-note">{discordResult.error ? "Unavailable" : discordLinks.length + " returned"}</span></div>
      {discordResult.error
        ? <p role="alert">Discord identity links could not be loaded.</p>
        : discordLinks.length === 0
          ? <p className="muted">No Discord links matched this search.</p>
          : <div className="owner-profiles-list"><table><thead><tr><th scope="col">Discord user ID</th><th scope="col">Snoozer account</th><th scope="col">Linked</th></tr></thead><tbody>
              {discordLinks.map((item) => <tr key={item.discord_user_id}>
                <td><code>{item.discord_user_id}</code></td>
                <td><Link href={"/owner/users/" + item.owner_id}>{item.owner_id}</Link></td>
                <td>{date(item.linked_at)}</td>
              </tr>)}
            </tbody></table></div>}
    </section>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">YAPPER</p><h2>Yapper OAuth identities</h2></div><span className="owner-section-note">{yapperResults.some((result) => result.error) ? "Partially unavailable" : yapperLinks.length + " returned"}</span></div>
      {yapperResults.every((result) => result.error)
        ? <p role="alert">Yapper identity links could not be loaded.</p>
        : yapperLinks.length === 0
          ? <p className="muted">No Yapper identities matched this search.</p>
          : <div className="owner-profiles-list"><table><thead><tr><th scope="col">Yapper account</th><th scope="col">Snoozer account</th><th scope="col">Linked</th><th scope="col">Last authenticated</th></tr></thead><tbody>
              {yapperLinks.map((item) => <tr key={item.yapper_user_id}>
                <td><strong>{item.display_name || item.username}</strong><br/><span className="muted">@{item.username}</span><br/><code>{item.yapper_user_id}</code></td>
                <td><Link href={"/owner/users/" + item.user_id}>{item.user_id}</Link></td>
                <td>{date(item.linked_at)}</td>
                <td>{date(item.last_authenticated_at)}</td>
              </tr>)}
            </tbody></table></div>}
    </section>

    {failures > 0 && <p role="alert">{failures} identity source(s) could not be queried. Available results are shown separately.</p>}
    <p className="owner-dashboard-footnote">These are explicit database link records. A matching external display name, avatar or username is not sufficient to establish account ownership. No credentials, access tokens or provider secrets are exposed.</p>
  </main>;
}
