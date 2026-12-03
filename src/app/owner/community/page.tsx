import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Community operations", robots: { index: false, follow: false } };

const discordSchema=z.object({
  resources:z.array(z.unknown()),tickets:z.array(z.object({status:z.string()})),
  jobs:z.array(z.object({status:z.string()})),cases:z.array(z.unknown()),appeals:z.array(z.unknown()),
  verifications:z.array(z.unknown()),backups:z.array(z.unknown()),events:z.array(z.unknown()),
});
const yapperSchema=z.object({
  resources:z.array(z.unknown()),states:z.array(z.unknown()),tickets:z.array(z.object({status:z.string()})),
  queue:z.array(z.object({status:z.string()})),cases:z.array(z.unknown()),appeals:z.array(z.unknown()),backups:z.array(z.unknown()),
});
const supportSchema=z.object({
  discord:z.array(z.object({id:z.string(),subject:z.string(),status:z.string(),priority:z.string(),updated_at:z.string()})),
  yapper:z.array(z.object({id:z.string(),subject:z.string(),status:z.string(),priority:z.string(),updated_at:z.string()})),
});

function countOpen(rows:Array<{status:string}>) {
  return rows.filter(row=>!["closed","resolved"].includes(row.status)).length;
}
function countFailed(rows:Array<{status:string}>) {
  return rows.filter(row=>["failed","error"].includes(row.status)).length;
}

export default async function OwnerCommunityPage() {
  const {client}=await requireOwner();
  const [discordResult,yapperResult,supportResult]=await Promise.all([
    client.rpc("owner_discord_control_snapshot"),
    client.rpc("owner_yapper_control_snapshot"),
    client.rpc("owner_support_queue",{p_limit:40}),
  ]);
  const discord=discordSchema.safeParse(discordResult.data);
  const yapper=yapperSchema.safeParse(yapperResult.data);
  const support=supportSchema.safeParse(supportResult.data);

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">COMMUNITY / CROSS-PLATFORM OPERATIONS</p><h1>Community operations</h1>
        <p className="muted">One operational overview for the existing Snoozer, Discord and Yapper community systems. Provider-specific operations remain in their dedicated workspaces.</p></div>
      <Link className="button" href="/owner/announcements">Create announcement</Link>
    </header>
    <section className="owner-dashboard-metrics">
      <article className="owner-dashboard-metric"><span>Discord open tickets</span><strong>{discord.error||!discord.success?"Unavailable":countOpen(discord.data.tickets).toLocaleString("en-GB")}</strong><small>From protected Discord inventory</small></article>
      <article className="owner-dashboard-metric"><span>Yapper open tickets</span><strong>{yapper.error||!yapper.success?"Unavailable":countOpen(yapper.data.tickets).toLocaleString("en-GB")}</strong><small>From protected Yapper inventory</small></article>
      <article className="owner-dashboard-metric"><span>Discord failed jobs</span><strong>{discord.error||!discord.success?"Unavailable":countFailed(discord.data.jobs).toLocaleString("en-GB")}</strong><small>Recent returned job sample</small></article>
      <article className="owner-dashboard-metric"><span>Yapper failed announcements</span><strong>{yapper.error||!yapper.success?"Unavailable":countFailed(yapper.data.queue).toLocaleString("en-GB")}</strong><small>Recent returned queue sample</small></article>
    </section>
    <section className="owner-operations-grid">
      <section className="panel stack">
        <div><p className="eyebrow">DISCORD</p><h2>Discord community</h2></div>
        {discord.error||!discord.success ? <p role="alert">The protected Discord snapshot is unavailable.</p> : <>
          <p>{discord.data.resources.length} registered resources · {discord.data.events.length} scheduled events · {discord.data.verifications.length} verification records · {discord.data.backups.length} backups in the latest returned inventory.</p>
          <p className="muted">Inventory counts are bounded query results, not necessarily the complete lifetime total.</p>
        </>}
        <Link className="button" href="/owner/discord">Open Discord operations</Link>
      </section>
      <section className="panel stack">
        <div><p className="eyebrow">YAPPER</p><h2>Yapper community</h2></div>
        {yapper.error||!yapper.success ? <p role="alert">The protected Yapper snapshot is unavailable.</p> : <>
          <p>{yapper.data.resources.length} registered resources · {yapper.data.states.length} state records · {yapper.data.backups.length} backups in the latest returned inventory.</p>
          <p className="muted">Inventory counts are bounded query results, not necessarily the complete lifetime total.</p>
        </>}
        <Link className="button" href="/owner/yapper">Open Yapper operations</Link>
      </section>
    </section>
    <section className="panel stack">
      <div><p className="eyebrow">UNIFIED SUPPORT</p><h2>Support backlog</h2></div>
      {support.error||!support.success ? <p role="alert">The protected cross-platform support inbox is unavailable.</p> : <>
        <div className="owner-dashboard-metrics">
          <article className="owner-dashboard-metric"><span>Discord tickets returned</span><strong>{support.data.discord.length.toLocaleString("en-GB")}</strong><small>Bounded support queue</small></article>
          <article className="owner-dashboard-metric"><span>Yapper tickets returned</span><strong>{support.data.yapper.length.toLocaleString("en-GB")}</strong><small>Bounded support queue</small></article>
        </div>
        <div className="owner-profiles-list"><table><thead><tr><th>Platform</th><th>Subject</th><th>Status</th><th>Priority</th><th>Updated</th></tr></thead><tbody>
          {[...support.data.discord.map(item=>({...item,platform:"Discord" as const})),...support.data.yapper.map(item=>({...item,platform:"Yapper" as const}))].sort((a,b)=>b.updated_at.localeCompare(a.updated_at)).slice(0,20).map(item=><tr key={item.platform+item.id}>
            <td>{item.platform}</td><td>{item.subject}</td><td>{item.status}</td><td>{item.priority}</td><td>{new Date(item.updated_at).toLocaleString("en-GB",{timeZone:"Europe/London"})}</td>
          </tr>)}
        </tbody></table></div>
      </>}
      <Link className="button" href="/owner/support">Open unified support inbox</Link>
    </section>
    <section className="panel stack">
      <h2>Cross-platform tools</h2>
      <div className="owner-quick-links">
        <Link href="/owner/announcements">Announcements and delivery receipts <span>↗</span></Link>
        <Link href="/owner/notifications">Community and platform attention inbox <span>↗</span></Link>
        <Link href="/owner/identities">Linked Discord and Yapper identities <span>↗</span></Link>
        <Link href="/owner/status">Public incidents and maintenance <span>↗</span></Link>
      </div>
    </section>
  </main>;
}
