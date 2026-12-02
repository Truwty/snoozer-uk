import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Yapper control", robots: { index: false, follow: false } };

const date = (value: string | null | undefined) => value
  ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(value))
  : "Not recorded";
const count = (value: number | null | undefined) => value === null || value === undefined ? "Unavailable" : value.toLocaleString("en-GB");

const snapshotSchema = z.object({
  resources: z.array(z.object({ server_id: z.string(), resource_type: z.string(), name: z.string(), updated_at: z.string() })),
  states: z.array(z.object({ server_id: z.string(), bot_user_id: z.string().nullable(), updated_at: z.string() })),
  tickets: z.array(z.object({ id: z.string(), subject: z.string(), category: z.string(), status: z.string(), priority: z.string(), updated_at: z.string() })),
  queue: z.array(z.object({ id: z.string(), title: z.string(), channel_key: z.string(), status: z.string(), attempts: z.number(), last_error: z.string().nullable(), updated_at: z.string() })),
  cases: z.array(z.object({ id: z.string(), case_number: z.number(), action: z.string(), status: z.string(), target_id: z.string(), created_at: z.string() })),
  appeals: z.array(z.object({ id: z.string(), case_id: z.string(), appellant_id: z.string(), status: z.string(), created_at: z.string() })),
  backups: z.array(z.object({ id: z.string(), server_id: z.string(), created_by: z.string(), created_at: z.string() })),
});

export default async function OwnerYapperPage() {
  const { client } = await requireOwner();
  const result = await client.rpc("owner_yapper_control_snapshot");
  const parsed = snapshotSchema.safeParse(result.data);
  const data = parsed.success ? parsed.data : null;
  const resourceRows = data?.resources ?? [];
  const ticketRows = data?.tickets ?? [];
  const queueRows = data?.queue ?? [];
  const latestState = data?.states[0];
  const serverIds = [...new Set(resourceRows.map((row) => row.server_id))];
  const failedQueue = queueRows.filter((item) => item.status === "failed");
  const pendingQueue = queueRows.filter((item) => ["pending", "processing"].includes(item.status));
  const openTickets = ticketRows.filter((ticket) => !["closed", "resolved"].includes(ticket.status));

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">COMMUNITY / YAPPER</p><h1>Yapper control</h1><p className="muted">Owner-side view of the existing Yapper community worker, server mappings and persisted operations.</p></div>
      <div className="actions"><Link className="button" href="/owner/support">Open support inbox</Link><Link className="button" href="/owner/announcements">Announcements</Link></div>
    </header>
    {result.error || !data ? <section className="panel"><p role="alert">The protected Yapper operations read model is unavailable. No bot state has been assumed.</p></section> : <>
      <section className="owner-dashboard-metrics" aria-label="Yapper overview">
        <article className="owner-dashboard-metric"><span>Mapped resources</span><strong>{count(resourceRows.length)}</strong><small>Channels, roles and managed resources</small></article>
        <article className="owner-dashboard-metric"><span>Open tickets</span><strong>{count(openTickets.length)}</strong><small>Private support ticket queue</small></article>
        <article className="owner-dashboard-metric"><span>Pending announcements</span><strong>{count(pendingQueue.length)}</strong><small>Legacy Yapper queue</small></article>
        <article className="owner-dashboard-metric"><span>Failed announcements</span><strong>{count(failedQueue.length)}</strong><small>Review before retrying</small></article>
      </section>

      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">SERVER INVENTORY</p><h2>Configured Yapper server</h2></div><span className="owner-section-note">{serverIds.length} server reference(s)</span></div>
        {serverIds.length === 0 ? <p className="muted">No Yapper resources are registered yet.</p> :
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
          {ticketRows.length === 0 ? <p className="muted">No Yapper tickets recorded.</p> :
            ticketRows.slice(0, 8).map((ticket) => <article className="owner-compact-record" key={ticket.id}>
              <div><strong>{ticket.subject}</strong><small>{ticket.category} · {ticket.priority} · {ticket.status}</small></div><small>{date(ticket.updated_at)}</small>
            </article>)}
        </section>
        <section className="panel stack">
          <div className="owner-section-heading"><div><p className="eyebrow">ANNOUNCEMENTS</p><h2>Recent Yapper queue</h2></div><Link href="/owner/announcements">Publishing centre ↗</Link></div>
          {queueRows.length === 0 ? <p className="muted">No legacy Yapper announcements recorded.</p> :
            queueRows.slice(0, 10).map((item) => <article className="owner-compact-record" key={item.id}>
              <div><strong>{item.title}</strong><small>{item.channel_key} · {item.status} · {item.attempts} attempt(s)</small>{item.last_error && <small className="owner-record-error">{item.last_error}</small>}</div><small>{date(item.updated_at)}</small>
            </article>)}
        </section>
        <section className="panel stack">
          <div className="owner-section-heading"><div><p className="eyebrow">TRUST & SAFETY</p><h2>Moderation and appeals</h2></div></div>
          <p>{count(data.cases.length)} recent moderation cases · {count(data.appeals.filter((item) => ["open", "review"].includes(item.status)).length)} pending appeals in the returned window</p>
          {data.appeals.slice(0, 5).map((appeal) => <article className="owner-compact-record" key={appeal.id}><div><strong>Appeal {appeal.id.slice(0, 8)}</strong><small>{appeal.status}</small></div><small>{date(appeal.created_at)}</small></article>)}
        </section>
        <section className="panel stack">
          <div className="owner-section-heading"><div><p className="eyebrow">RECOVERY</p><h2>Backup history</h2></div></div>
          {data.backups.length === 0 ? <p className="muted">No backup snapshots recorded.</p> :
            data.backups.slice(0, 8).map((backup) => <article className="owner-compact-record" key={backup.id}><div><strong>Server structure snapshot</strong><small>Created by {backup.created_by}</small></div><small>{date(backup.created_at)}</small></article>)}
          <p className="owner-dashboard-footnote">A backup contains the recorded structure snapshot. It does not restore messages, role definitions or every per-user permission.</p>
        </section>
      </section>

      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">WORKER EVIDENCE</p><h2>Latest persisted worker state</h2></div></div>
        {latestState ? <>
          <p>Last state update: <strong>{date(latestState.updated_at)}</strong></p>
          <p>Bot identity: <code>{latestState.bot_user_id ?? "Not registered"}</code></p>
          <p className="owner-dashboard-footnote">A state update proves that a worker wrote to the database at that time. It is not a guarantee that the worker is still connected now.</p>
        </> : <p className="muted">No Yapper worker state has been saved.</p>}
      </section>
    </>}
  </main>;
}
