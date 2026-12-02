import Link from "next/link";
import { requireOwner } from "@/lib/owner/auth";
import { storageAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Community support", robots: { index: false, follow: false } };

type Ticket = {
  id: string; source: "Discord" | "Yapper"; member: string; ownerUserId: string | null;
  category: string; subject: string; details: string; status: string; priority: string;
  assignedTo: string | null; createdAt: string; updatedAt: string;
};
const date = (value: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(value));

export default async function OwnerSupportPage() {
  await requireOwner();
  const db = storageAdmin().schema("snoozer");
  const [discord, yapper] = await Promise.all([
    db.from("discord_bot_tickets").select("id,owner_discord_id,owner_user_id,category,subject,details,status,priority,assigned_to,created_at,updated_at").order("updated_at", { ascending: false }).limit(60),
    db.from("yapper_bot_tickets").select("id,owner_id,category,subject,details,status,priority,assigned_to,created_at,updated_at").order("updated_at", { ascending: false }).limit(60),
  ]);

  const tickets: Ticket[] = [
    ...(discord.data ?? []).map((item) => ({
      id: item.id, source: "Discord" as const, member: item.owner_discord_id,
      ownerUserId: item.owner_user_id, category: item.category, subject: item.subject,
      details: item.details, status: item.status, priority: item.priority, assignedTo: item.assigned_to,
      createdAt: item.created_at, updatedAt: item.updated_at,
    })),
    ...(yapper.data ?? []).map((item) => ({
      id: item.id, source: "Yapper" as const, member: item.owner_id,
      ownerUserId: null, category: item.category, subject: item.subject,
      details: item.details, status: item.status, priority: item.priority, assignedTo: item.assigned_to,
      createdAt: item.created_at, updatedAt: item.updated_at,
    })),
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const open = tickets.filter((ticket) => !["closed", "resolved"].includes(ticket.status));
  const highPriority = open.filter((ticket) => ["high", "urgent", "critical"].includes(ticket.priority.toLowerCase()));

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">COMMUNITY / SUPPORT</p><h1>Support inbox</h1><p className="muted">A consolidated view of the existing Discord and Yapper support queues. Each conversation remains owned by its originating platform worker.</p></div>
      <div className="actions"><Link className="button" href="/owner/discord">Discord operations</Link><Link className="button" href="/owner/yapper">Yapper operations</Link></div>
    </header>
    <section className="owner-dashboard-metrics" aria-label="Support overview">
      <article className="owner-dashboard-metric"><span>Open tickets</span><strong>{open.length.toLocaleString("en-GB")}</strong><small>Across both community platforms</small></article>
      <article className="owner-dashboard-metric"><span>High priority</span><strong>{highPriority.length.toLocaleString("en-GB")}</strong><small>Requires prompt review</small></article>
      <article className="owner-dashboard-metric"><span>Discord queue records</span><strong>{discord.error ? "Unavailable" : (discord.data?.length ?? 0).toLocaleString("en-GB")}</strong><small>Latest 60 records</small></article>
      <article className="owner-dashboard-metric"><span>Yapper queue records</span><strong>{yapper.error ? "Unavailable" : (yapper.data?.length ?? 0).toLocaleString("en-GB")}</strong><small>Latest 60 records</small></article>
    </section>
    {discord.error || yapper.error ? <p role="alert">One or more support queues are unavailable. Other queue records remain visible.</p> : null}
    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">SHARED QUEUE</p><h2>Latest conversations</h2></div><span className="owner-section-note">Up to 120 records · newest activity first</span></div>
      {tickets.length === 0 ? <p className="muted">There are no support tickets in the returned queues.</p> : tickets.map((ticket) => <details className="owner-support-ticket" key={ticket.source + "-" + ticket.id}>
        <summary>
          <span className="owner-support-source">{ticket.source}</span>
          <span className="owner-support-ticket-title"><strong>{ticket.subject}</strong><small>{ticket.category} · {ticket.priority} · {ticket.status}</small></span>
          <span className="owner-support-ticket-date">{date(ticket.updatedAt)}</span>
        </summary>
        <div className="owner-support-ticket-body">
          <p>{ticket.details}</p>
          <dl>
            <div><dt>Ticket reference</dt><dd><code>{ticket.id}</code></dd></div>
            <div><dt>Platform member ID</dt><dd><code>{ticket.member}</code></dd></div>
            <div><dt>Assigned staff</dt><dd>{ticket.assignedTo ?? "Unassigned"}</dd></div>
            <div><dt>Created</dt><dd>{date(ticket.createdAt)}</dd></div>
          </dl>
          {ticket.ownerUserId && <p><Link href={"/owner/users/" + ticket.ownerUserId}>Open linked Snoozer account ↗</Link></p>}
          <p className="owner-dashboard-footnote">Reply, claim and close operations must be dispatched through the matching platform worker. This consolidated page currently provides a shared, read-only view; it does not mark a message sent or mutate an external ticket by itself.</p>
        </div>
      </details>)}
    </section>
    <p className="owner-dashboard-footnote">Ticket contents are private support data and are visible only after the server-side Owner registry check. Avoid copying payment details, passwords or authentication codes into staff notes.</p>
  </main>;
}
