import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { storageAdmin } from "@/lib/supabase";

export const metadata = { title: "Owner Control Centre 3.0", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const overviewSchema = z.object({
  accounts: z.number().int().nonnegative(),
  profiles: z.number().int().nonnegative(),
  published: z.number().int().nonnegative(),
  owners: z.number().int().nonnegative(),
});
const profileSchema = z.array(z.object({
  username: z.string(),
  display_name: z.string(),
  published: z.boolean(),
  created_at: z.string(),
})).max(100);
const activitySchema = z.array(z.object({
  day: z.string(),
  views: z.number().nonnegative(),
  clicks: z.number().nonnegative(),
}));
const auditSchema = z.array(z.object({
  id: z.number(),
  actor_id: z.uuid().nullable(),
  target_id: z.uuid().nullable(),
  action: z.string(),
  reason: z.string().nullable(),
  details: z.record(z.string(), z.unknown()),
  occurred_at: z.string(),
}));

type Metric = { label: string; value: string; hint: string; href?: string };
const number = (value: number) => value.toLocaleString("en-GB");
const shortDate = (value?: string | null) => value
  ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(value))
  : "Not recorded";

export default async function OwnerPage() {
  const { client } = await requireOwner();
  const [overviewResult, activityResult, recentResult, auditResult] = await Promise.all([
    client.rpc("owner_overview"),
    client.rpc("owner_analytics_days", { p_days: 30 }),
    client.rpc("owner_recent_profiles", { p_limit: 8 }),
    client.rpc("owner_audit_page", { p_before: null, p_limit: 8 }),
  ]);

  const overview = overviewSchema.safeParse(overviewResult.data);
  const activity = activitySchema.safeParse(activityResult.data);
  const recent = profileSchema.safeParse(recentResult.data);
  const audit = auditSchema.safeParse(auditResult.data);
  const views30 = activity.success ? activity.data.reduce((sum, day) => sum + day.views, 0) : null;
  const clicks30 = activity.success ? activity.data.reduce((sum, day) => sum + day.clicks, 0) : null;

  // The service-role client is used only after the Owner session is verified.
  // Counts are deliberately queried independently so one integration outage
  // cannot make the rest of the control centre unavailable.
  const db = storageAdmin().schema("snoozer");
  const [discordJobs, yapperQueue, deliveryFailures, discordTickets, yapperTickets, discordHeartbeat, yapperHeartbeat] = await Promise.all([
    db.from("discord_bot_jobs").select("id", { count: "exact", head: true }).eq("status", "failed"),
    db.from("yapper_bot_announcement_queue").select("id", { count: "exact", head: true }).eq("status", "failed"),
    db.from("community_announcement_deliveries").select("id", { count: "exact", head: true }).eq("status", "failed"),
    db.from("discord_bot_tickets").select("id", { count: "exact", head: true }).not("status", "in", '("closed","resolved")'),
    db.from("yapper_bot_tickets").select("id", { count: "exact", head: true }).not("status", "in", '("closed","resolved")'),
    db.from("discord_bot_interaction_receipts").select("processed_at").order("processed_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("yapper_bot_state").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const metrics: Metric[] = [
    { label: "Registered accounts", value: overview.success ? number(overview.data.accounts) : "Unavailable", hint: "All Snoozer accounts", href: "/owner/users" },
    { label: "Creator profiles", value: overview.success ? number(overview.data.profiles) : "Unavailable", hint: overview.success ? number(overview.data.published) + " published" : "Inventory unavailable", href: "/owner/profiles" },
    { label: "Profile views · 30 days", value: views30 === null ? "Unavailable" : number(views30), hint: "Aggregated profile view events", href: "/owner/analytics" },
    { label: "Link clicks · 30 days", value: clicks30 === null ? "Unavailable" : number(clicks30), hint: "Aggregated link click events", href: "/owner/analytics" },
  ];

  const alerts = [
    { label: "Failed Discord jobs", value: discordJobs.error ? "Unavailable" : number(discordJobs.count ?? 0), hint: "Bot job queue", href: "/owner/discord", failed: (discordJobs.count ?? 0) > 0 },
    { label: "Failed Yapper announcements", value: yapperQueue.error ? "Unavailable" : number(yapperQueue.count ?? 0), hint: "Yapper legacy announcement queue", href: "/owner/yapper", failed: (yapperQueue.count ?? 0) > 0 },
    { label: "Failed community deliveries", value: deliveryFailures.error ? "Unavailable" : number(deliveryFailures.count ?? 0), hint: "Website, Discord and Yapper", href: "/owner/announcements", failed: (deliveryFailures.count ?? 0) > 0 },
    { label: "Open Discord tickets", value: discordTickets.error ? "Unavailable" : number(discordTickets.count ?? 0), hint: "Awaiting support action", href: "/owner/support", failed: false },
    { label: "Open Yapper tickets", value: yapperTickets.error ? "Unavailable" : number(yapperTickets.count ?? 0), hint: "Awaiting support action", href: "/owner/support", failed: false },
  ];

  return <main className="owner-dashboard stack">
    <header className="owner-dashboard-hero">
      <div className="owner-dashboard-hero-copy">
        <p className="eyebrow">SNOOZER / PLATFORM ADMINISTRATION</p>
        <h1>Owner Control Centre <span className="owner-version-mark">3.0</span></h1>
        <p className="muted">One place to oversee the platform, its creators, payments, community and operations.</p>
      </div>
      <div className="owner-dashboard-hero-actions">
        <Link className="button primary" href="/owner/users">Find an account</Link>
        <Link className="button" href="/owner/announcements">Create announcement</Link>
      </div>
    </header>

    <section className="owner-dashboard-metrics" aria-label="Platform overview">
      {metrics.map((metric) => <Link className="owner-dashboard-metric" href={metric.href ?? "/owner"} key={metric.label}>
        <span>{metric.label}</span>
        <strong>{metric.value}</strong>
        <small>{metric.hint}</small>
      </Link>)}
    </section>

    <section className="owner-dashboard-grid">
      <div className="owner-dashboard-main-column">
        <section className="panel stack" aria-labelledby="owner-attention-title">
          <div className="owner-section-heading">
            <div><p className="eyebrow">OPERATIONS</p><h2 id="owner-attention-title">Attention required</h2></div>
            <span className="owner-section-note">Live database queue counts</span>
          </div>
          <div className="owner-alert-list">
            {alerts.map((alert) => <Link href={alert.href} className="owner-alert-row" key={alert.label}>
              <span className={alert.failed ? "owner-alert-indicator is-warning" : "owner-alert-indicator"} aria-hidden="true"/>
              <span className="owner-alert-copy"><strong>{alert.label}</strong><small>{alert.hint}</small></span>
              <strong className="owner-alert-value">{alert.value}</strong>
              <span aria-hidden="true" className="owner-alert-arrow">↗</span>
            </Link>)}
          </div>
          <p className="owner-dashboard-footnote">Unavailable means the source query failed; it is not treated as zero. Provider worker health is shown separately from the existence of queued records.</p>
        </section>

        <section className="panel stack" aria-labelledby="owner-activity-title">
          <div className="owner-section-heading">
            <div><p className="eyebrow">ADMINISTRATION</p><h2 id="owner-activity-title">Recent Owner activity</h2></div>
            <Link href="/owner/audit">Full audit log ↗</Link>
          </div>
          {audit.error || !audit.success
            ? <p role="alert">The administrative activity feed is unavailable.</p>
            : audit.data.length === 0
              ? <p className="muted">No audited Owner actions have been recorded yet.</p>
              : <div className="owner-timeline">
                  {audit.data.map((event) => <article className="owner-timeline-item" key={event.id}>
                    <span className="owner-timeline-dot" aria-hidden="true"/>
                    <div><strong>{event.action.replaceAll(".", " ").replaceAll("_", " ")}</strong>
                      <p>{event.reason ?? "No reason supplied"}</p>
                      <small>{shortDate(event.occurred_at)} · {event.target_id ? "Target " + event.target_id : "Platform operation"}</small>
                    </div>
                  </article>)}
                </div>}
        </section>

        <section className="panel stack" aria-labelledby="owner-recent-profiles-title">
          <div className="owner-section-heading">
            <div><p className="eyebrow">CREATORS</p><h2 id="owner-recent-profiles-title">Recently created profiles</h2></div>
            <Link href="/owner/profiles">All profiles ↗</Link>
          </div>
          {recent.error || !recent.success
            ? <p role="alert">The profile inventory is unavailable.</p>
            : recent.data.length === 0
              ? <p className="muted">No creator profiles have been created yet.</p>
              : <div className="owner-profiles-list"><table><thead><tr><th scope="col">Profile</th><th scope="col">State</th><th scope="col">Created</th></tr></thead><tbody>
                  {recent.data.map((profile) => <tr key={profile.username}>
                    <td><strong>{profile.display_name}</strong><br/><span className="muted">@{profile.username}</span></td>
                    <td>{profile.published ? "Published" : "Draft"}</td>
                    <td><time dateTime={profile.created_at}>{new Date(profile.created_at).toLocaleDateString("en-GB", { timeZone: "UTC", dateStyle: "medium" })}</time></td>
                  </tr>)}
                </tbody></table></div>}
        </section>
      </div>

      <aside className="owner-dashboard-side-column">
        <section className="panel stack" aria-labelledby="owner-community-title">
          <div><p className="eyebrow">COMMUNITY</p><h2 id="owner-community-title">Discord & Yapper</h2></div>
          <article className="owner-integration-summary">
            <div><strong>Discord</strong><small>Last persisted interaction</small></div>
            <span>{discordHeartbeat.error ? "Unavailable" : shortDate(discordHeartbeat.data?.processed_at)}</span>
            <Link href="/owner/discord">Open Discord control ↗</Link>
          </article>
          <article className="owner-integration-summary">
            <div><strong>Yapper</strong><small>Last persisted bot state update</small></div>
            <span>{yapperHeartbeat.error ? "Unavailable" : shortDate(yapperHeartbeat.data?.updated_at)}</span>
            <Link href="/owner/yapper">Open Yapper control ↗</Link>
          </article>
          <p className="owner-dashboard-footnote">These timestamps are database activity evidence, not a live provider connection guarantee.</p>
        </section>

        <section className="panel stack" aria-labelledby="owner-quick-actions-title">
          <div><p className="eyebrow">SHORTCUTS</p><h2 id="owner-quick-actions-title">Quick actions</h2></div>
          <div className="owner-quick-links">
            <Link href="/owner/users">Search accounts <span>↗</span></Link>
            <Link href="/owner/moderation">Review moderation <span>↗</span></Link>
            <Link href="/owner/support">Open support inbox <span>↗</span></Link>
            <Link href="/owner/announcements">Publish an update <span>↗</span></Link>
            <Link href="/owner/gifts">Create a Premium gift <span>↗</span></Link>
            <Link href="/owner/security">Owner security <span>↗</span></Link>
            <Link href="/studio/billing-diagnostics">Billing diagnostics <span>↗</span></Link>
          </div>
        </section>

        <section className="panel stack">
          <div><p className="eyebrow">PLATFORM ACCESS</p><h2>Owner session</h2></div>
          <p className="owner-access-status"><span aria-hidden="true"/> Authenticated Owner registry access</p>
          <p className="owner-dashboard-footnote">Privileged changes remain protected by the existing database-side Owner checks and AAL2 requirements.</p>
          <Link href="/owner/security">Review security settings ↗</Link>
        </section>
      </aside>
    </section>
  </main>;
}
