import Link from "next/link";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { dispatchSupportReply } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Community support", robots: { index: false, follow: false } };


const queueSchema = z.object({
  discord: z.array(z.object({
    id: z.string(), owner_discord_id: z.string(), owner_user_id: z.string().nullable(),
    category: z.string(), subject: z.string(), details: z.string(), transcript: z.array(z.unknown()).nullable().optional(),
    status: z.string(), priority: z.string(), assigned_to: z.string().nullable(), created_at: z.string(), updated_at: z.string(),
  })),
  yapper: z.array(z.object({
    id: z.string(), owner_id: z.string(), category: z.string(), subject: z.string(),
    details: z.string(), transcript: z.array(z.unknown()).nullable().optional(),
    status: z.string(), priority: z.string(), assigned_to: z.string().nullable(), created_at: z.string(), updated_at: z.string(),
  })),
});
const dispatchSchema = z.array(z.object({
  id: z.string(), platform: z.enum(["discord", "yapper"]), ticket_id: z.string(),
  status: z.enum(["queued", "processing", "delivered", "failed"]), attempts: z.number(),
  provider_message_id: z.string().nullable(), last_error: z.string().nullable(),
  created_at: z.string(), updated_at: z.string(), delivered_at: z.string().nullable(),
}));

type Ticket = {
  id: string; source: "Discord" | "Yapper"; member: string; ownerUserId: string | null; requestToken: string;
  category: string; subject: string; details: string; transcript: unknown[];
  status: string; priority: string; assignedTo: string | null; createdAt: string; updatedAt: string;
  dispatches: z.infer<typeof dispatchSchema>;
};
const date = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(parsed);
};
const dispatchLabels: Record<z.infer<typeof dispatchSchema>[number]["status"], string> = {
  queued: "Queued", processing: "Sending", delivered: "Delivered", failed: "Failed",
};
const dispatchLabel = (status: z.infer<typeof dispatchSchema>[number]["status"]) => dispatchLabels[status];

export default async function OwnerSupportPage({ searchParams }: { searchParams: Promise<{ dispatch?: string }> }) {
  const query = await searchParams;
  const { client } = await requireOwner();
  const [result, dispatchResult] = await Promise.all([
    client.rpc("owner_support_queue", { p_limit: 60 }),
    client.rpc("owner_community_dispatch_recent", { p_limit: 200 }),
  ]);
  const parsed = queueSchema.safeParse(result.data);
  const dispatchParsed = dispatchSchema.safeParse(dispatchResult.data);
  const dispatches = dispatchParsed.success ? dispatchParsed.data : [];
  const dispatchIndex = new Map<string, typeof dispatches>();
  for (const dispatch of dispatches) {
    const key = dispatch.platform + ":" + dispatch.ticket_id;
    dispatchIndex.set(key, [...(dispatchIndex.get(key) ?? []), dispatch]);
  }

  const tickets: Ticket[] = parsed.success ? [
    ...parsed.data.discord.map((item) => ({
      id: item.id, source: "Discord" as const, member: item.owner_discord_id,
      ownerUserId: item.owner_user_id, requestToken: randomUUID(), category: item.category, subject: item.subject,
      details: item.details, transcript: item.transcript ?? [], status: item.status,
      priority: item.priority, assignedTo: item.assigned_to, createdAt: item.created_at,
      updatedAt: item.updated_at, dispatches: dispatchIndex.get("discord:" + item.id) ?? [],
    })),
    ...parsed.data.yapper.map((item) => ({
      id: item.id, source: "Yapper" as const, member: item.owner_id,
      ownerUserId: null, requestToken: randomUUID(), category: item.category, subject: item.subject,
      details: item.details, transcript: item.transcript ?? [], status: item.status,
      priority: item.priority, assignedTo: item.assigned_to, createdAt: item.created_at,
      updatedAt: item.updated_at, dispatches: dispatchIndex.get("yapper:" + item.id) ?? [],
    })),
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : [];

  const open = tickets.filter((ticket) => !["closed", "resolved"].includes(ticket.status));
  const highPriority = open.filter((ticket) => ["high", "urgent", "critical"].includes(ticket.priority.toLowerCase()));

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">COMMUNITY / SUPPORT</p><h1>Support inbox</h1><p className="muted">A consolidated view of Discord and Yapper support, including provider-confirmed Owner replies.</p></div>
      <div className="actions"><Link className="button" href="/owner/discord">Discord operations</Link><Link className="button" href="/owner/yapper">Yapper operations</Link></div>
    </header>
    {query.dispatch === "queued" && <p role="status">Reply queued. The existing provider worker will send it; it is marked delivered only after the platform confirms a message ID.</p>}
    {query.dispatch === "mfa" && <p role="alert">Complete Owner MFA (AAL2), then retry the reply.</p>}
    {query.dispatch === "stale" && <p role="alert">That ticket is no longer open or its provider destination changed. Refresh the inbox before retrying.</p>}
    {query.dispatch === "invalid" && <p role="alert">Check the ticket and reply text. Replies must be between 1 and 1,800 characters.</p>}
    {query.dispatch === "failed" && <p role="alert">The reply could not be queued. No message has been marked as sent.</p>}
    {result.error || !parsed.success ? <section className="panel"><p role="alert">The protected support read model is unavailable. Ticket data has not been inferred.</p></section> : <>
      <section className="owner-dashboard-metrics" aria-label="Support overview">
        <article className="owner-dashboard-metric"><span>Open tickets</span><strong>{open.length.toLocaleString("en-GB")}</strong><small>Across both community platforms</small></article>
        <article className="owner-dashboard-metric"><span>High priority</span><strong>{highPriority.length.toLocaleString("en-GB")}</strong><small>Requires review</small></article>
        <article className="owner-dashboard-metric"><span>Discord queue records</span><strong>{parsed.data.discord.length.toLocaleString("en-GB")}</strong><small>Latest 60 records</small></article>
        <article className="owner-dashboard-metric"><span>Yapper queue records</span><strong>{parsed.data.yapper.length.toLocaleString("en-GB")}</strong><small>Latest 60 records</small></article>
      </section>
      {dispatchResult.error || !dispatchParsed.success
        ? <p role="alert">Reply delivery history is unavailable. Existing ticket records remain visible, but delivery state cannot be confirmed from this view.</p>
        : null}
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

            <section className="owner-support-transcript" aria-label="Recent ticket transcript">
              <strong>Recent conversation</strong>
              {ticket.transcript.length === 0
                ? <p className="muted">No transcript messages are recorded.</p>
                : ticket.transcript.map((rawMessage, index) => {
                    const message = typeof rawMessage === "object" && rawMessage !== null && !Array.isArray(rawMessage)
                      ? rawMessage as Record<string, unknown>
                      : {};
                    const body = typeof message.content === "string" ? message.content : "";
                    const direction = typeof message.direction === "string" ? message.direction : "message";
                    const timestamp = typeof message.at === "string" ? message.at : null;
                    return <article className="owner-support-message" key={String(message.dispatch_id ?? message.provider_message_id ?? index)}>
                      <div><span>{direction === "staff" ? "Snoozer support" : direction === "member" ? "Member" : "Ticket event"}</span>
                        {timestamp && <time dateTime={timestamp}>{date(timestamp)}</time>}
                      </div>
                      <p>{body || (typeof message.content_length === "number" ? "Message recorded (" + message.content_length + " characters)." : "No message text recorded.")}</p>
                    </article>;
                  })}
            </section>

            <section className="owner-support-deliveries" aria-label="Owner reply delivery history">
              <strong>Owner reply delivery</strong>
              {dispatchResult.error || !dispatchParsed.success
                ? <p className="muted">Delivery history is unavailable.</p>
                : ticket.dispatches.length === 0
                  ? <p className="muted">No Owner replies have been queued for this ticket.</p>
                  : ticket.dispatches.slice(0, 4).map((dispatch) => <article className="owner-compact-record" key={dispatch.id}>
                      <div><strong>{dispatchLabel(dispatch.status)}</strong>
                        <small>{dispatch.platform.toUpperCase()} · Attempt {dispatch.attempts} · Queued {date(dispatch.created_at)}</small>
                        {dispatch.status === "delivered" && dispatch.delivered_at && <small>Provider confirmed {date(dispatch.delivered_at)} · Message ID {dispatch.provider_message_id}</small>}
                        {dispatch.status === "failed" && dispatch.last_error && <small className="owner-record-error">{dispatch.last_error}</small>}
                      </div>
                    </article>)}
            </section>

            {ticket.ownerUserId && <p><Link href={"/owner/users/" + ticket.ownerUserId}>Open linked Snoozer account ↗</Link></p>}
            {!["closed", "resolved"].includes(ticket.status) && <form action={dispatchSupportReply} className="owner-support-reply-form">
              <input type="hidden" name="platform" value={ticket.source}/>
              <input type="hidden" name="ticket_id" value={ticket.id}/>
              <input type="hidden" name="request_token" value={ticket.requestToken}/>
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
