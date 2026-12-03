import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

export const metadata = { title: "Owner Control Centre 4.0", robots: { index: false, follow: false } };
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
const operationsSchema = z.object({
  discord_failed_jobs: z.number().int().nonnegative(),
  yapper_failed_announcements: z.number().int().nonnegative(),
  failed_community_deliveries: z.number().int().nonnegative(),
  discord_open_tickets: z.number().int().nonnegative(),
  yapper_open_tickets: z.number().int().nonnegative(),
  discord_latest_interaction: z.string().nullable(),
  yapper_latest_state: z.string().nullable(),
});

type Metric = { key: string; label: string; value: string; hint: string; href?: string };
const preferenceSchema=z.object({hidden_widgets:z.array(z.string()),default_days:z.number().int(),pinned_paths:z.array(z.string()),updated_at:z.string().nullable()});
const number = (value: number) => value.toLocaleString("en-GB");
const shortDate = (value?: string | null) => value
  ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(value))
  : "Not recorded";

export default async function OwnerPage() {
  const { client } = await requireOwner();
  const preferenceResult = await client.rpc("owner_dashboard_preferences_get");
  const parsedPreferences = preferenceSchema.safeParse(preferenceResult.data);
  const preferences = parsedPreferences.success
    ? parsedPreferences.data
    : { hidden_widgets: [], default_days: 30, pinned_paths: [], updated_at: null };
  const hiddenWidgets = new Set(preferences.hidden_widgets);
  const dashboardDays = [7,30,90].includes(preferences.default_days) ? preferences.default_days : 30;
  const [overviewResult, activityResult, recentResult, auditResult, operationsResult] = await Promise.all([
    client.rpc("owner_overview"),
    client.rpc("owner_analytics_days", { p_days: dashboardDays }),
    client.rpc("owner_recent_profiles", { p_limit: 8 }),
    client.rpc("owner_audit_page", { p_before: null, p_limit: 8 }),
    client.rpc("owner_control_centre_dashboard"),
  ]);

  const overview = overviewSchema.safeParse(overviewResult.data);
  const activity = activitySchema.safeParse(activityResult.data);
  const recent = profileSchema.safeParse(recentResult.data);
  const audit = auditSchema.safeParse(auditResult.data);
  const operations = operationsSchema.safeParse(operationsResult.data);
  const views30 = activity.success ? activity.data.reduce((sum, day) => sum + day.views, 0) : null;
  const clicks30 = activity.success ? activity.data.reduce((sum, day) => sum + day.clicks, 0) : null;

  const metrics: Metric[] = [
    { key: "accounts", label: "Registered accounts", value: overview.success ? number(overview.data.accounts) : "Unavailable", hint: "All Snoozer accounts", href: "/owner/users" },
    { key: "profiles", label: "Creator profiles", value: overview.success ? number(overview.data.profiles) : "Unavailable", hint: overview.success ? number(overview.data.published) + " published" : "Inventory unavailable", href: "/owner/profiles" },
    { key: "views", label: "Profile views · " + dashboardDays + " days", value: views30 === null ? "Unavailable" : number(views30), hint: "Aggregated profile view events", href: "/owner/analytics" },
    { key: "clicks", label: "Link clicks · " + dashboardDays + " days", value: clicks30 === null ? "Unavailable" : number(clicks30), hint: "Aggregated link click events", href: "/owner/analytics" },
  ];

  const alerts = [
    { label: "Failed Discord jobs", value: operations.success ? number(operations.data.discord_failed_jobs) : "Unavailable", hint: "Bot job queue", href: "/owner/discord", failed: operations.success && operations.data.discord_failed_jobs > 0 },
    { label: "Failed Yapper announcements", value: operations.success ? number(operations.data.yapper_failed_announcements) : "Unavailable", hint: "Yapper legacy announcement queue", href: "/owner/yapper", failed: operations.success && operations.data.yapper_failed_announcements > 0 },
    { label: "Failed community deliveries", value: operations.success ? number(operations.data.failed_community_deliveries) : "Unavailable", hint: "Website, Discord and Yapper", href: "/owner/announcements", failed: operations.success && operations.data.failed_community_deliveries > 0 },
    { label: "Open Discord tickets", value: operations.success ? number(operations.data.discord_open_tickets) : "Unavailable", hint: "Awaiting support action", href: "/owner/support", failed: false },
    { label: "Open Yapper tickets", value: operations.success ? number(operations.data.yapper_open_tickets) : "Unavailable", hint: "Awaiting support action", href: "/owner/support", failed: false },
  ];

  return <main className="owner-dashboard stack">
    <header className="owner-dashboard-hero">
      <div className="owner-dashboard-hero-copy">
        <p className="eyebrow">SNOOZER / PLATFORM ADMINISTRATION</p>
        <h1>Owner Control Centre <span className="owner-version-mark">4.0</span></h1>
        <p className="muted">One place to oversee the platform, its creators, finances, community, infrastructure and scheduled operations.</p>
      </div>
      <div className="owner-dashboard-hero-actions">
        <Link className="button primary" href="/owner/users">Find an account</Link>
        <Link className="button" href="/owner/announcements">Create announcement</Link>
      </div>
    </header>

    <section className="owner-dashboard-metrics" aria-label="Platform overview">
      {metrics.filter(metric => !hiddenWidgets.has(metric.key)).map((metric) => <Link className="owner-dashboard-metric" href={metric.href ?? "/owner"} key={metric.label}>
        <span>{metric.label}</span>
        <strong>{metric.value}</strong>
        <small>{metric.hint}</small>
      </Link>)}
    </section>

    <section className="owner-dashboard-grid">
      <div className="owner-dashboard-main-column">
        {!hiddenWidgets.has("alerts") && <section className="panel stack" aria-labelledby="owner-attention-title">
          <div className="owner-section-heading">
            <div><p className="eyebrow">OPERATIONS</p><h2 id="owner-attention-title">Attention required</h2></div>
            <span className="owner-section-note">Owner-verified queue counts</span>
          </div>
          <div className="owner-alert-list">
            {alerts.map((alert) => <Link href={alert.href} className="owner-alert-row" key={alert.label}>
              <span className={alert.failed ? "owner-alert-indicator is-warning" : "owner-alert-indicator"} aria-hidden="true"/>
              <span className="owner-alert-copy"><strong>{alert.label}</strong><small>{alert.hint}</small></span>
              <strong className="owner-alert-value">{alert.value}</strong>
              <span aria-hidden="true" className="owner-alert-arrow">↗</span>
            </Link>)}
          </div>
          <p className="owner-dashboard-footnote">A failed Owner read model is shown as unavailable, never as a zero count. Queue counts are not a live provider connection guarantee.</p>
        </section>}

        {!hiddenWidgets.has("activity") && <section className="panel stack" aria-labelledby="owner-activity-title">
          <div className="owner-section-heading">
            <div><p className="eyebrow">ADMINISTRATION</p><h2 id="owner-activity-title">Recent Owner activity</h2></div>
            <Link href="/owner/audit">Full audit log ↗</Link>
          </div>
          {auditResult.error || !audit.success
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
        </section>}

        {!hiddenWidgets.has("recent_profiles") && <section className="panel stack" aria-labelledby="owner-recent-profiles-title">
          <div className="owner-section-heading">
            <div><p className="eyebrow">CREATORS</p><h2 id="owner-recent-profiles-title">Recently created profiles</h2></div>
            <Link href="/owner/profiles">All profiles ↗</Link>
          </div>
          {recentResult.error || !recent.success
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
        </section>}
      </div>

      <aside className="owner-dashboard-side-column">
        {!hiddenWidgets.has("community") && <section className="panel stack" aria-labelledby="owner-community-title">
          <div><p className="eyebrow">COMMUNITY</p><h2 id="owner-community-title">Discord & Yapper</h2></div>
          <article className="owner-integration-summary">
            <div><strong>Discord</strong><small>Last persisted interaction</small></div>
            <span>{operations.error || !operations.success ? "Unavailable" : shortDate(operations.data.discord_latest_interaction)}</span>
            <Link href="/owner/discord">Open Discord control ↗</Link>
          </article>
          <article className="owner-integration-summary">
            <div><strong>Yapper</strong><small>Last persisted bot state update</small></div>
            <span>{operations.error || !operations.success ? "Unavailable" : shortDate(operations.data.yapper_latest_state)}</span>
            <Link href="/owner/yapper">Open Yapper control ↗</Link>
          </article>
          <p className="owner-dashboard-footnote">These timestamps are database activity evidence, not a live provider connection guarantee.</p>
        </section>}

        <section className="panel stack" aria-labelledby="owner-quick-actions-title">
          <div><p className="eyebrow">SHORTCUTS</p><h2 id="owner-quick-actions-title">Quick actions</h2></div>
          <Link href="/owner/preferences">Customise dashboard ↗</Link>
          {preferences.pinned_paths.length > 0 && <div className="owner-quick-links">
            {preferences.pinned_paths.map(path => <Link key={path} href={path}>{path.replace("/owner/","").replaceAll("-"," ").replaceAll("/"," · ")} <span>↗</span></Link>)}
          </div>}
          <div className="owner-quick-links">
            <Link href="/owner/users">Search accounts <span>↗</span></Link>
            <Link href="/owner/moderation">Review moderation <span>↗</span></Link>
            <Link href="/owner/support">Open support inbox <span>↗</span></Link>
            <Link href="/owner/announcements">Publish an update <span>↗</span></Link>
            <Link href="/owner/gifts">Create a Premium gift <span>↗</span></Link>
            <Link href="/owner/security">Owner security <span>↗</span></Link>
            <Link href="/owner/infrastructure">Infrastructure centre <span>↗</span></Link>
            <Link href="/owner/community">Unified community operations <span>↗</span></Link>
            <Link href="/owner/features">Feature management <span>↗</span></Link>
            <Link href="/owner/automations">Automation engine <span>↗</span></Link>
            <Link href="/owner/revenue">Financial centre <span>↗</span></Link>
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
