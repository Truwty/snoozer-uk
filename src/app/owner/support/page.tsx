import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { dispatchSupportReply } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Community support", robots: { index: false, follow: false } };

type Ticket = {
  id: string; source: "Discord" | "Yapper"; member: string; ownerUserId: string | null;
  category: string; subject: string; details: string; status: string; priority: string;
  assignedTo: string | null; createdAt: string; updatedAt: string;
};
const date = (value: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(value));
const queueSchema = z.object({
  discord: z.array(z.object({
    id: z.string(), owner_discord_id: z.string(), owner_user_id: z.string().nullable(),
    category: z.string(), subject: z.string(), details: z.string(), status: z.string(),
    priority: z.string(), assigned_to: z.string().nullable(), created_at: z.string(), updated_at: z.string(),
  })),
  yapper: z.array(z.object({
    id: z.string(), owner_id: z.string(), category: z.string(), subject: z.string(),
    details: z.string(), status: z.string(), priority: z.string(),
    assigned_to: z.string().nullable(), created_at: z.string(), updated_at: z.string(),
  })),
});

export default async function OwnerSupportPage({ searchParams }: { searchParams: Promise<{ dispatch?: string }> }) {
  const query = await searchParams;
  const { client } = await requireOwner();
  const result = await client.rpc("owner_support_queue", { p_limit: 60 });
  const parsed = queueSchema.safeParse(result.data);
  const tickets: Ticket[] = parsed.success ? [
    ...parsed.data.discord.map((item) => ({
      id: item.id, source: "Discord" as const, member: item.owner_discord_id,
      ownerUserId: item.owner_user_id, category: item.category, subject: item.subject,
      details: item.details, status: item.status, priority: item.priority, assignedTo: item.assigned_to,
      createdAt: item.created_at, updatedAt: item.updated_at,
    })),
    ...parsed.data.yapper.map((item) => ({
      id: item.id, source: "Yapper" as const, member: item.owner_id,
      ownerUserId: null, category: item.category, subject: item.subject,
      details: item.details, status: item.status, priority: item.priority, assignedTo: item.assigned_to,
      createdAt: item.created_at, updatedAt: item.updated_at,
    })),
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : [];

  const open = tickets.filter((ticket) => !["closed", "resolved"].includes(ticket.status));
  const highPriority = open.filter((ticket) => ["high", "urgent", "critical"].includes(ticket.priority.toLowerCase()));

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">COMMUNITY / SUPPORT</p><h1>Support inbox</h1><p className="muted">A consolidated view of the existing Discord and Yapper support queues. Each conversation remains owned by its originating platform worker.</p></div>
      <div className="actions"><Link className="button" href="/owner/discord">Discord operations</Link><Link className="button" href="/owner/yapper">Yapper operations</Link></div>
    </header>
    {query.dispatch === "queued" && <p role="status">Reply queued. The existing provider worker will send it; the ticket is marked delivered only after the platform confirms the message.</p>}
    {query.dispatch === "mfa" && <p role="alert">Complete Owner MFA (AAL2), then retry the reply.</p>}
    {query.dispatch === "stale" && <p role="alert">That ticket is no longer open or its provider destination changed. Refresh the inbox before retrying.</p>}
    {query.dispatch === "invalid" && <p role="alert">Check the ticket and reply text. Replies must be between 1 and 1,800 characters.</p>}
    {query.dispatch === "failed" && <p role="alert">The reply could not be queued. No message has been marked as sent.</p>}
    {result.error || !parsed.success ? <section className="panel"><p role="alert">The protected support read model is unavailable. Ticket data has not been inferred.</p></section> : <>
      <section className="owner-dashboard-metrics" aria-label="Support overview">
        <article className="owner-dashboard-metric"><span>Open tickets</span><strong>{open.length.toLocaleString("en-GB")}</strong><small>Across both community platforms</small></article>
        <article className="owner-dashboard-metric"><span>High priority</span><strong>{highPriority.length.toLocaleString("en-GB")}</strong><small>Requires prompt review</small></article>
        <article className="owner-dashboard-metric"><span>Discord queue records</span><strong>{parsed.data.discord.length.toLocaleString("en-GB")}</strong><small>Latest 60 records</small></article>
        <article className="owner-dashboard-metric"><span>Yapper queue records</span><strong>{parsed.data.yapper.length.toLocaleString("en-GB")}</strong><small>Latest 60 records</small></article>
      </section>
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
            {!["closed", "resolved"].includes(ticket.status) && <form action={dispatchSupportReply} className="owner-support-reply-form">
              <input type="hidden" name="platform" value={ticket.source}/>
              <input type="hidden" name="ticket_id" value={ticket.id}/>
              <label>Reply to this ticket
                <textarea name="body" minLength={1} maxLength={1800} required rows={4} placeholder="Write a support reply…"/>
              </label>
              <button className="button primary" type="submit">Queue reply · Owner MFA required</button>
              <small>Discord and Yapper workers send the message. Delivery is recorded only after the provider returns a message ID.</small>
            </form>}
            <p className="owner-dashboard-footnote">Replies are audited at request time and in the delivery result. The web app never holds Discord or Yapper bot credentials.</p>
          </div>
        </details>)}
      </section>
    </>}
    <p className="owner-dashboard-footnote">Ticket contents are private support data and are visible only after the database Owner registry check. Never copy passwords, authentication codes or full payment details into staff notes.</p>
  </main>;
}
