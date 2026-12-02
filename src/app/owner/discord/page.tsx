import Link from "next/link";
import { requireOwner } from "@/lib/owner/auth";
import { storageAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Discord control", robots: { index: false, follow: false } };

const date = (value: string | null | undefined) => value
  ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(value))
  : "Not recorded";
const count = (value: number | null | undefined) => value === null || value === undefined ? "Unavailable" : value.toLocaleString("en-GB");

export default async function OwnerDiscordPage() {
  await requireOwner();
  const db = storageAdmin().schema("snoozer");
  const [resources, tickets, jobs, cases, appeals, verifications, backups, events, interactions] = await Promise.all([
    db.from("discord_bot_resources").select("guild_id,resource_key,resource_type,discord_id,name,updated_at").order("resource_type").order("name").limit(120),
    db.from("discord_bot_tickets").select("id,guild_id,owner_discord_id,owner_user_id,category,subject,status,priority,assigned_to,claimed_by,created_at,updated_at").order("updated_at", { ascending: false }).limit(20),
    db.from("discord_bot_jobs").select("id,guild_id,job_type,status,attempts,run_at,last_error,updated_at").order("updated_at", { ascending: false }).limit(20),
    db.from("discord_bot_moderation_cases").select("id,case_number,action,status,created_at,expires_at").order("created_at", { ascending: false }).limit(12),
    db.from("discord_bot_appeals").select("id,case_id,appellant_discord_id,status,created_at").order("created_at", { ascending: false }).limit(12),
    db.from("discord_bot_creator_verifications").select("id,discord_user_id,profile_url,status,created_at").order("created_at", { ascending: false }).limit(12),
    db.from("discord_bot_server_backups").select("id,guild_id,created_by,created_at").order("created_at", { ascending: false }).limit(8),
    db.from("discord_bot_scheduled_events").select("id,name,status,starts_at,ends_at,created_at").order("starts_at", { ascending: false }).limit(10),
    db.from("discord_bot_interaction_receipts").select("interaction_type,processed_at").order("processed_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const failed = [resources, tickets, jobs, cases, appeals, verifications, backups, events].some((result) => result.error);
  const resourceRows = resources.data ?? [];
  const ticketRows = tickets.data ?? [];
  const jobRows = jobs.data ?? [];
  const guildIds = [...new Set(resourceRows.map((row) => row.guild_id))];
  const openTickets = ticketRows.filter((ticket) => !["closed", "resolved"].includes(ticket.status));
  const failedJobs = jobRows.filter((job) => job.status === "failed");
  const pendingJobs = jobRows.filter((job) => ["pending", "processing"].includes(job.status));
  const lastBackup = backups.data?.[0];

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">COMMUNITY / DISCORD</p><h1>Discord control</h1><p className="muted">Owner-side view of the existing Snoozer Discord community worker and its persisted operations.</p></div>
      <div className="actions"><Link className="button" href="/owner/support">Open support inbox</Link><Link className="button" href="/owner/announcements">Announcements</Link></div>
    </header>
    <section className="owner-dashboard-metrics" aria-label="Discord overview">
      <article className="owner-dashboard-metric"><span>Mapped resources</span><strong>{count(resources.error ? null : resourceRows.length)}</strong><small>Channels, roles and managed resources</small></article>
      <article className="owner-dashboard-metric"><span>Open tickets</span><strong>{count(tickets.error ? null : openTickets.length)}</strong><small>Not closed or resolved</small></article>
      <article className="owner-dashboard-metric"><span>Pending jobs</span><strong>{count(jobs.error ? null : pendingJobs.length)}</strong><small>Current page of latest jobs</small></article>
      <article className="owner-dashboard-metric"><span>Failed jobs</span><strong>{count(jobs.error ? null : failedJobs.length)}</strong><small>Review retry state before acting</small></article>
    </section>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">SERVER INVENTORY</p><h2>Configured Discord server</h2></div><span className="owner-section-note">{guildIds.length} server reference(s)</span></div>
      {resources.error ? <p role="alert">Discord resource inventory is unavailable.</p> : guildIds.length === 0 ? <p className="muted">No Discord resources are registered yet. This is not proof that the bot is offline.</p> :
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
        {tickets.error ? <p role="alert">Discord ticket queue is unavailable.</p> : ticketRows.length === 0 ? <p className="muted">No Discord tickets recorded.</p> :
          ticketRows.slice(0, 8).map((ticket) => <article className="owner-compact-record" key={ticket.id}>
            <div><strong>{ticket.subject}</strong><small>{ticket.category} · {ticket.priority} · {ticket.status}</small></div>
            <small>{date(ticket.updated_at)}</small>
          </article>)}
      </section>
      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">BACKGROUND WORK</p><h2>Recent bot jobs</h2></div></div>
        {jobs.error ? <p role="alert">Discord job history is unavailable.</p> : jobRows.length === 0 ? <p className="muted">No Discord jobs recorded.</p> :
          jobRows.slice(0, 10).map((job) => <article className="owner-compact-record" key={job.id}>
            <div><strong>{job.job_type.replaceAll("_", " ")}</strong><small>{job.status} · {job.attempts} attempt(s)</small>{job.last_error && <small className="owner-record-error">{job.last_error}</small>}</div>
            <small>{date(job.updated_at)}</small>
          </article>)}
      </section>
      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">TRUST & SAFETY</p><h2>Moderation and appeals</h2></div></div>
        {cases.error || appeals.error ? <p role="alert">Discord moderation history is unavailable.</p> : <>
          <p>{count(cases.data?.length)} recent moderation cases · {count(appeals.data?.filter((item) => ["open", "review"].includes(item.status)).length)} pending appeals in the returned window</p>
          {(appeals.data ?? []).slice(0, 5).map((appeal) => <article className="owner-compact-record" key={appeal.id}><div><strong>Appeal {appeal.id.slice(0, 8)}</strong><small>{appeal.status}</small></div><small>{date(appeal.created_at)}</small></article>)}
        </>}
      </section>
      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">CREATOR ACCESS</p><h2>Verification requests</h2></div></div>
        {verifications.error ? <p role="alert">Creator verification queue is unavailable.</p> : (verifications.data ?? []).length === 0 ? <p className="muted">No verification requests in the latest results.</p> :
          verifications.data?.slice(0, 8).map((item) => <article className="owner-compact-record" key={item.id}><div><strong>{item.discord_user_id}</strong><small>{item.status} · <a href={item.profile_url} target="_blank" rel="noreferrer">Submitted profile ↗</a></small></div><small>{date(item.created_at)}</small></article>)}
      </section>
      <section className="panel stack">
        <div className="owner-section-heading"><div><p className="eyebrow">COMMUNITY</p><h2>Events and backups</h2></div></div>
        {events.error || backups.error ? <p role="alert">Discord event or backup history is unavailable.</p> : <>
          <p>Latest backup: <strong>{date(lastBackup?.created_at)}</strong></p>
          {(events.data ?? []).slice(0, 5).map((event) => <article className="owner-compact-record" key={event.id}><div><strong>{event.name}</strong><small>{event.status}</small></div><small>{date(event.starts_at)}</small></article>)}
          <p className="owner-dashboard-footnote">Backups are structure snapshots. They do not guarantee recovery of deleted messages, attachments or undocumented server permissions.</p>
        </>}
      </section>
    </section>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">WORKER EVIDENCE</p><h2>Last persisted interaction</h2></div></div>
      {interactions.error ? <p role="alert">Discord interaction receipts are unavailable.</p> : <p>{interactions.data?.interaction_type ?? "No interaction recorded"} · {date(interactions.data?.processed_at)}</p>}
      <p className="owner-dashboard-footnote">A database interaction receipt is not a live gateway heartbeat. Check the Render worker logs before declaring the bot connected or disconnected. Worker credentials are never displayed here.</p>
    </section>
    {failed && <p className="owner-dashboard-footnote">One or more inventory queries failed. A failed section remains visibly unavailable and does not affect the others.</p>}
  </main>;
}
