import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Linked identities", robots: { index: false, follow: false } };

const date = (value: string) => new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London",
}).format(new Date(value));
const identitySchema = z.object({
  discord: z.array(z.object({ owner_id: z.uuid(), discord_user_id: z.string(), linked_at: z.string() })),
  yapper: z.array(z.object({ user_id: z.uuid(), yapper_user_id: z.string(), username: z.string(), display_name: z.string().nullable(), linked_at: z.string(), last_authenticated_at: z.string() })),
});

export default async function OwnerIdentitiesPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (raw ?? "").trim().slice(0, 120);
  const { client } = await requireOwner();
  const result = await client.rpc("owner_identity_search", { p_query: query });
  const parsed = identitySchema.safeParse(result.data);
  const data = parsed.success ? parsed.data : null;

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

    {result.error || !data ? <section className="panel"><p role="alert">The protected linked-identity read model is unavailable.</p></section> : <>
      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">DISCORD</p><h2>Discord account links</h2></div><span className="owner-section-note">{data.discord.length} returned</span></div>
        {data.discord.length === 0
          ? <p className="muted">No Discord links matched this search.</p>
          : <div className="owner-profiles-list"><table><thead><tr><th scope="col">Discord user ID</th><th scope="col">Snoozer account</th><th scope="col">Linked</th></tr></thead><tbody>
              {data.discord.map((item) => <tr key={item.discord_user_id}>
                <td><code>{item.discord_user_id}</code></td>
                <td><Link href={"/owner/users/" + item.owner_id}>{item.owner_id}</Link></td>
                <td>{date(item.linked_at)}</td>
              </tr>)}
            </tbody></table></div>}
      </section>

      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">YAPPER</p><h2>Yapper OAuth identities</h2></div><span className="owner-section-note">{data.yapper.length} returned</span></div>
        {data.yapper.length === 0
          ? <p className="muted">No Yapper identities matched this search.</p>
          : <div className="owner-profiles-list"><table><thead><tr><th scope="col">Yapper account</th><th scope="col">Snoozer account</th><th scope="col">Linked</th><th scope="col">Last authenticated</th></tr></thead><tbody>
              {data.yapper.map((item) => <tr key={item.yapper_user_id}>
                <td><strong>{item.display_name || item.username}</strong><br/><span className="muted">@{item.username}</span><br/><code>{item.yapper_user_id}</code></td>
                <td><Link href={"/owner/users/" + item.user_id}>{item.user_id}</Link></td>
                <td>{date(item.linked_at)}</td>
                <td>{date(item.last_authenticated_at)}</td>
              </tr>)}
            </tbody></table></div>}
      </section>
    </>}
    <p className="owner-dashboard-footnote">These are explicit database link records. A matching external display name, avatar or username is not sufficient to establish account ownership. No credentials, access tokens or provider secrets are exposed.</p>
  </main>;
}
