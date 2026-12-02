import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Discord control", robots: { index: false, follow: false } };

const date = (value: string | null | undefined) => value
  ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(value))
  : "Not recorded";
const count = (value: number | null | undefined) => value === null || value === undefined ? "Unavailable" : value.toLocaleString("en-GB");

const snapshotSchema = z.object({
  resources: z.array(z.object({ guild_id: z.string(), resource_type: z.string(), name: z.string(), updated_at: z.string() })),
  tickets: z.array(z.object({ id: z.string(), subject: z.string(), category: z.string(), status: z.string(), priority: z.string(), updated_at: z.string() })),
  jobs: z.array(z.object({ id: z.string(), job_type: z.string(), status: z.string(), attempts: z.number(), last_error: z.string().nullable(), updated_at: z.string() })),
  cases: z.array(z.object({ id: z.string(), case_number: z.number(), action: z.string(), status: z.string(), created_at: z.string(), expires_at: z.string().nullable() })),
  appeals: z.array(z.object({ id: z.string(), appellant_discord_id: z.string(), status: z.string(), created_at: z.string() })),
  verifications: z.array(z.object({ id: z.string(), discord_user_id: z.string(), profile_url: z.string(), status: z.string(), created_at: z.string() })),
  backups: z.array(z.object({ id: z.string(), guild_id: z.string(), created_by: z.string(), created_at: z.string() })),
  events: z.array(z.object({ id: z.string(), name: z.string(), status: z.string(), starts_at: z.string(), ends_at: z.string(), created_at: z.string() })),
  interactions: z.object({ interaction_type: z.string(), processed_at: z.string() }).nullable(),
});

export default async function OwnerDiscordPage() {
  const { client } = await requireOwner();
  const result = await client.rpc("owner_discord_control_snapshot");
  const parsed = snapshotSchema.safeParse(result.data);
  const data = parsed.success ? parsed.data : null;
  const resourceRows = data?.resources ?? [];
  const ticketRows = data?.tickets ?? [];
  const jobRows = data?.jobs ?? [];
  const guildIds = [...new Set(resourceRows.map((row) => row.guild_id))];
  const openTickets = ticketRows.filter((ticket) => !["closed", "resolved"].includes(ticket.status));
  const failedJobs = jobRows.filter((job) => job.status === "failed");
  const pendingJobs = jobRows.filter((job) => ["pending", "processing"].includes(job.status));
  const lastBackup = data?.backups[0];

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">COMMUNITY / DISCORD</p><h1>Discord control</h1><p className="muted">Owner-side view of the existing Snoozer Discord community worker and its persisted operations.</p></div>
      <div className="actions"><Link className="button" href="/owner/support">Open support inbox</Link><Link className="button" href="/owner/announcements">Announcements</Link></div>
    </header>
    {result.error || !data ? <section className="panel"><p role="alert">The protected Discord operations read model is unavailable. No bot state has been assumed.</p></section> : <>
      <section className="owner-dashboard-metrics" aria-label="Discord overview">
        <article className="owner-dashboard-metric"><span>Mapped resources</span><strong>{count(resourceRows.length)}</strong><small>Channels, roles and managed resources</small></article>
        <article className="owner-dashboard-metric"><span>Open tickets</span><strong>{count(openTickets.length)}</strong><small>Not closed or resolved</small></article>
        <article className="owner-dashboard-metric"><span>Pending jobs</span><strong>{count(pendingJobs.length)}</strong><small>Current page of latest jobs</small></article>
        <article className="owner-dashboard-metric"><span>Failed jobs</span><strong>{count(failedJobs.length)}</strong><small>Review retry state before acting</small></article>
      </section>

      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">SERVER INVENTORY</p><h2>Configured Discord server</h2></div><span className="owner-section-note">{guildIds.length} server reference(s)</span></div>
        {guildIds.length === 0 ? <p className="muted">No Discord resources are registered yet. This is not proof that the bot is offline.</p> :
          guildIds.map((guildId) => {
            const rows = resourceRows.filter((row) => row.guild_id === guildId);
            const categories = [...new Set(rows.map((row) => row.resource_type))];
            const latest = rows.reduce<string | null>((value, row) => !value || row.updated_at > value ? row.updated_at : value, null);
            return <article className="owner-record-card" key={guildId}>
              <strong>Guild {guildId}</strong>
              <p className="muted">{rows.length} mapped resources · {categories.map((type) => type + ": " + rows.filter((row) => row.resource_type === type).length).join(" · ")}</p>
              <small>Most recent mapping update: {date(latest)}</small>
            </article>;
          })}
      </section>

      <section className="owner-operations-grid">
        <section className="panel stack">
          <div className="owner-section-heading"><div><p className="eyebrow">SUPPORT</p><h2>Recent Discord tickets</h2></div><Link href="/owner/support">All tickets ↗</Link></div>
          {ticketRows.length === 0 ? <p className="muted">No Discord tickets recorded.</p> :
            ticketRows.slice(0, 8).map((ticket) => <article className="owner-compact-record" key={ticket.id}>
              <div><strong>{ticket.subject}</strong><small>{ticket.category} · {ticket.priority} · {ticket.status}</small></div>
              <small>{date(ticket.updated_at)}</small>
            </article>)}
        </section>
        <section className="panel stack">
          <div className="owner-section-heading"><div><p className="eyebrow">BACKGROUND WORK</p><h2>Recent bot jobs</h2></div></div>
          {jobRows.length === 0 ? <p className="muted">No Discord jobs recorded.</p> :
            jobRows.slice(0, 10).map((job) => <article className="owner-compact-record" key={job.id}>
              <div><strong>{job.job_type.replaceAll("_", " ")}</strong><small>{job.status} · {job.attempts} attempt(s)</small>{job.last_error && <small className="owner-record-error">{job.last_error}</small>}</div>
              <small>{date(job.updated_at)}</small>
            </article>)}
        </section>
        <section className="panel stack">
          <div className="owner-section-heading"><div><p className="eyebrow">TRUST & SAFETY</p><h2>Moderation and appeals</h2></div></div>
          <p>{count(data.cases.length)} recent moderation cases · {count(data.appeals.filter((item) => ["open", "review"].includes(item.status)).length)} pending appeals in the returned window</p>
          {data.appeals.slice(0, 5).map((appeal) => <article className="owner-compact-record" key={appeal.id}><div><strong>Appeal {appeal.id.slice(0, 8)}</strong><small>{appeal.status}</small></div><small>{date(appeal.created_at)}</small></article>)}
        </section>
        <section className="panel stack">
          <div className="owner-section-heading"><div><p className="eyebrow">CREATOR ACCESS</p><h2>Verification requests</h2></div></div>
          {data.verifications.length === 0 ? <p className="muted">No verification requests in the latest results.</p> :
            data.verifications.slice(0, 8).map((item) => <article className="owner-compact-record" key={item.id}><div><strong>{item.discord_user_id}</strong><small>{item.status} · <a href={item.profile_url} target="_blank" rel="noreferrer">Submitted profile ↗</a></small></div><small>{date(item.created_at)}</small></article>)}
        </section>
        <section className="panel stack">
          <div className="owner-section-heading"><div><p className="eyebrow">COMMUNITY</p><h2>Events and backups</h2></div></div>
          <p>Latest backup: <strong>{date(lastBackup?.created_at)}</strong></p>
          {data.events.slice(0, 5).map((event) => <article className="owner-compact-record" key={event.id}><div><strong>{event.name}</strong><small>{event.status}</small></div><small>{date(event.starts_at)}</small></article>)}
          <p className="owner-dashboard-footnote">Backups are structure snapshots. They do not guarantee recovery of deleted messages, attachments or undocumented server permissions.</p>
        </section>
      </section>

      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">WORKER EVIDENCE</p><h2>Last persisted interaction</h2></div></div>
        <p>{data.interactions?.interaction_type ?? "No interaction recorded"} · {date(data.interactions?.processed_at)}</p>
        <p className="owner-dashboard-footnote">A database interaction receipt is not a live gateway heartbeat. Worker credentials are never displayed here.</p>
      </section>
    </>}
  </main>;
}
