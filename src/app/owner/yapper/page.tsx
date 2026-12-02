import Link from "next/link";
import { requireOwner } from "@/lib/owner/auth";
import { storageAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Yapper control", robots: { index: false, follow: false } };

const date = (value: string | null | undefined) => value
  ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(value))
  : "Not recorded";
const count = (value: number | null | undefined) => value === null || value === undefined ? "Unavailable" : value.toLocaleString("en-GB");

export default async function OwnerYapperPage() {
  await requireOwner();
  const db = storageAdmin().schema("snoozer");
  const [resources, state, tickets, queue, cases, appeals, backups] = await Promise.all([
    db.from("yapper_bot_resources").select("server_id,resource_key,resource_type,external_id,name,updated_at").order("resource_type").order("name").limit(120),
    db.from("yapper_bot_state").select("server_id,bot_user_id,updated_at").order("updated_at", { ascending: false }).limit(10),
    db.from("yapper_bot_tickets").select("id,server_id,owner_id,category,subject,status,priority,assigned_to,created_at,updated_at").order("updated_at", { ascending: false }).limit(20),
    db.from("yapper_bot_announcement_queue").select("id,server_id,channel_key,title,status,attempts,last_error,updated_at").order("updated_at", { ascending: false }).limit(20),
    db.from("yapper_bot_moderation_cases").select("id,case_number,action,status,target_id,created_at").order("created_at", { ascending: false }).limit(12),
    db.from("yapper_bot_appeals").select("id,case_id,appellant_id,status,created_at").order("created_at", { ascending: false }).limit(12),
    db.from("yapper_bot_backups").select("id,server_id,created_by,created_at").order("created_at", { ascending: false }).limit(8),
  ]);
  const failed = [resources, state, tickets, queue, cases, appeals, backups].some((result) => result.error);
  const resourceRows = resources.data ?? [];
  const ticketRows = tickets.data ?? [];
  const queueRows = queue.data ?? [];
  const latestState = state.data?.[0];
  const serverIds = [...new Set(resourceRows.map((row) => row.server_id))];
  const failedQueue = queueRows.filter((item) => item.status === "failed");
  const pendingQueue = queueRows.filter((item) => ["pending", "processing"].includes(item.status));
  const openTickets = ticketRows.filter((ticket) => !["closed", "resolved"].includes(ticket.status));

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">COMMUNITY / YAPPER</p><h1>Yapper control</h1><p className="muted">Owner-side view of the existing Yapper community worker, server mappings and persisted operations.</p></div>
      <div className="actions"><Link className="button" href="/owner/support">Open support inbox</Link><Link className="button" href="/owner/announcements">Announcements</Link></div>
    </header>
    <section className="owner-dashboard-metrics" aria-label="Yapper overview">
      <article className="owner-dashboard-metric"><span>Mapped resources</span><strong>{count(resources.error ? null : resourceRows.length)}</strong><small>Channels, roles and managed resources</small></article>
      <article className="owner-dashboard-metric"><span>Open tickets</span><strong>{count(tickets.error ? null : openTickets.length)}</strong><small>Private support ticket queue</small></article>
      <article className="owner-dashboard-metric"><span>Pending announcements</span><strong>{count(queue.error ? null : pendingQueue.length)}</strong><small>Legacy Yapper queue</small></article>
      <article className="owner-dashboard-metric"><span>Failed announcements</span><strong>{count(queue.error ? null : failedQueue.length)}</strong><small>Review before retrying</small></article>
    </section>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">SERVER INVENTORY</p><h2>Configured Yapper server</h2></div><span className="owner-section-note">{serverIds.length} server reference(s)</span></div>
      {resources.error ? <p role="alert">Yapper resource inventory is unavailable.</p> : serverIds.length === 0 ? <p className="muted">No Yapper resources are registered yet.</p> :
        serverIds.map((serverId) => {
          const rows = resourceRows.filter((row) => row.server_id === serverId);
          const categories = [...new Set(rows.map((row) => row.resource_type))];
          const latest = rows.reduce<string | null>((value, row) => !value || row.updated_at > value ? row.updated_at : value, null);
          return <article className="owner-record-card" key={serverId}>
            <strong>Server {serverId}</strong>
            <p className="muted">{rows.length} mapped resources · {categories.map((type) => type + ": " + rows.filter((row) => row.resource_type === type).length).join(" · ")}</p>
            <small>Most recent mapping update: {date(latest)}</small>
          </article>;
        })}
    </section>

    <section className="owner-operations-grid">
      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">SUPPORT</p><h2>Recent Yapper tickets</h2></div><Link href="/owner/support">All tickets ↗</Link></div>
        {tickets.error ? <p role="alert">Yapper ticket queue is unavailable.</p> : ticketRows.length === 0 ? <p className="muted">No Yapper tickets recorded.</p> :
          ticketRows.slice(0, 8).map((ticket) => <article className="owner-compact-record" key={ticket.id}>
            <div><strong>{ticket.subject}</strong><small>{ticket.category} · {ticket.priority} · {ticket.status}</small></div><small>{date(ticket.updated_at)}</small>
          </article>)}
      </section>
      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">ANNOUNCEMENTS</p><h2>Recent Yapper queue</h2></div><Link href="/owner/announcements">Publishing centre ↗</Link></div>
        {queue.error ? <p role="alert">Yapper queue is unavailable.</p> : queueRows.length === 0 ? <p className="muted">No legacy Yapper announcements recorded.</p> :
          queueRows.slice(0, 10).map((item) => <article className="owner-compact-record" key={item.id}>
            <div><strong>{item.title}</strong><small>{item.channel_key} · {item.status} · {item.attempts} attempt(s)</small>{item.last_error && <small className="owner-record-error">{item.last_error}</small>}</div><small>{date(item.updated_at)}</small>
          </article>)}
      </section>
      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">TRUST & SAFETY</p><h2>Moderation and appeals</h2></div></div>
        {cases.error || appeals.error ? <p role="alert">Yapper moderation history is unavailable.</p> : <>
          <p>{count(cases.data?.length)} recent moderation cases · {count(appeals.data?.filter((item) => ["open", "review"].includes(item.status)).length)} pending appeals in the returned window</p>
          {(appeals.data ?? []).slice(0, 5).map((appeal) => <article className="owner-compact-record" key={appeal.id}><div><strong>Appeal {appeal.id.slice(0, 8)}</strong><small>{appeal.status}</small></div><small>{date(appeal.created_at)}</small></article>)}
        </>}
      </section>
      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">RECOVERY</p><h2>Backup history</h2></div></div>
        {backups.error ? <p role="alert">Yapper backup history is unavailable.</p> : (backups.data ?? []).length === 0 ? <p className="muted">No backup snapshots recorded.</p> :
          (backups.data ?? []).slice(0, 8).map((backup) => <article className="owner-compact-record" key={backup.id}><div><strong>Server structure snapshot</strong><small>Created by {backup.created_by}</small></div><small>{date(backup.created_at)}</small></article>)}
        <p className="owner-dashboard-footnote">A backup contains the recorded structure snapshot. It does not restore messages, role definitions or every per-user permission. Use the non-destructive worker reconciliation for normal repair.</p>
      </section>
    </section>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">WORKER EVIDENCE</p><h2>Latest persisted worker state</h2></div></div>
      {state.error ? <p role="alert">Yapper worker state is unavailable.</p> : latestState ? <>
        <p>Last state update: <strong>{date(latestState.updated_at)}</strong></p>
        <p>Bot identity: <code>{latestState.bot_user_id ?? "Not registered"}</code></p>
        <p className="owner-dashboard-footnote">A state update proves that a worker wrote to the database at that time. It is not a guarantee that the worker is still connected now.</p>
      </> : <p className="muted">No Yapper worker state has been saved.</p>}
    </section>
    {failed && <p className="owner-dashboard-footnote">One or more inventory queries failed. Each section reports its own availability.</p>}
  </main>;
}
