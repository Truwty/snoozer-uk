import Link from "next/link";
import { redirect } from "next/navigation";
import { linkGoogleIdentity } from "@/app/auth/actions";
import { ClaimForm } from "@/components/claim-form";
import { readStudioDraft, studioHref, type StudioProfileQuery } from "@/lib/profiles-server";
import { sessionClient } from "@/lib/supabase";
import { supabaseKey, supabaseUrl } from "@/lib/env";
import { aliasInventory } from "@/lib/aliases";
import { analyticsRangeStart, dailyAnalytics, overviewDeviceAnalytics } from "@/lib/analytics";
import { accountPlan } from "@/lib/entitlements";
import { discordPresenceSettings } from "@/lib/discord-presence";
import { StudioSetupAssistant } from "@/components/studio-setup-assistant";

export const metadata = { title: "Studio Overview", robots: { index: false, follow: false } };

type Search = StudioProfileQuery & { logout?: string; deleted?: string; restored?: string };

const DEVICE_COLOURS = ["#d8fb86", "#a4b987", "#738c69", "#596a52", "#a5aaa1"];

function profileChart(rows: { day: string; views: number; clicks: number }[]) {
  if (rows.length === 0) return null;
  const points = rows.map((row, index) => ({
    x: rows.length === 1 ? 500 : 18 + (index / (rows.length - 1)) * 964,
    y: 170 - row.views / Math.max(1, ...rows.map((item) => item.views)) * 145,
  }));
  const line = points.map((point, index) =>
    (index === 0 ? "M" : "L") + " " + point.x.toFixed(1) + " " + point.y.toFixed(1)
  ).join(" ");
  return {
    line,
    area: line + " L 982 184 L 18 184 Z",
    first: rows[0].day,
    last: rows[rows.length - 1].day,
  };
}

function deviceLabel(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatBytes(bytes: number) {
  if (bytes < 1_000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}

function usagePercent(used: number, limit: number) {
  return limit > 0 ? Math.max(0, Math.min(100, used / limit * 100)) : 0;
}

const planLabels = { free: "Free", plus: "Plus", pro: "Pro", studio: "Studio" };

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  if (!supabaseUrl || !supabaseKey) redirect("/sign-in");
  const params = await searchParams;
  const draft = await readStudioDraft(params.profile);

  if (!draft) return <main className="shell studio-shell studio-overview studio-overview-empty">
    {params.deleted === "1" && <p className="message" role="status">Your profile was deleted. Its images are queued for removal.</p>}
    <header className="studio-page-heading">
      <div>
        <p className="eyebrow">YOUR WORKSPACE</p>
        <h1>Welcome to Snoozer</h1>
        <p className="muted">Claim your first address to start building your profile.</p>
      </div>
    </header>
    <section className="studio-dashboard-panel studio-claim-panel stack">
      <div className="studio-panel-icon" aria-hidden="true">☾</div>
      <h2>Claim your address</h2>
      <p className="muted">Choose the username people will use to find your page.</p>
      <ClaimForm/>
    </section>
  </main>;

  const selected = params.profile === undefined ? undefined : draft.profile_id;
  const client = await sessionClient();
  const [planResponse, aliasesResponse, viewsResponse, deviceResponse, userResponse, uidResponse, discordResponse, onboardingResponse] = await Promise.all([
    client.rpc("get_my_plan"),
    client.rpc("list_my_aliases", { p_profile: draft.profile_id }),
    client.rpc("get_my_profile_view_days", { p_profile: draft.profile_id }),
    client.rpc("get_my_profile_device_views_7d", { p_profile: draft.profile_id }),
    client.auth.getUser(),
    client.rpc("get_my_profile_uid", { p_profile: draft.profile_id }),
    client.rpc("discord_presence_get_my_settings", { p_profile: draft.profile_id }),
    client.rpc("get_my_profile_onboarding", {
      p_profile: draft.profile_id,
      p_initialise: draft.published_revision === null && draft.revision <= 1,
    }),
  ]);

  const plan = accountPlan.safeParse(planResponse.data);
  const aliases = aliasInventory.safeParse(aliasesResponse.data);
  const views = dailyAnalytics.safeParse(viewsResponse.data);
  const deviceAnalytics = overviewDeviceAnalytics.safeParse(deviceResponse.data);
  const viewRows = views.success ? views.data : [];
  const viewTotal = viewRows.reduce((sum, row) => sum + row.views, 0);
  const clickTotal = viewRows.reduce((sum, row) => sum + row.clicks, 0);
  const sevenDayStart = analyticsRangeStart("7d");
  const previousSevenDayStart = new Date(Date.parse(sevenDayStart + "T00:00:00.000Z") - 7 * 86400000).toISOString().slice(0, 10);
  const sevenDayViews = viewRows.filter((row) => row.day >= sevenDayStart).reduce((sum, row) => sum + row.views, 0);
  const previousSevenDayViews = viewRows.filter((row) => row.day >= previousSevenDayStart && row.day < sevenDayStart)
    .reduce((sum, row) => sum + row.views, 0);
  const canCompareSevenDays = plan.success && plan.data.quotas.analyticsDays >= 14;
  const sevenDayDelta = sevenDayViews - previousSevenDayViews;
  const uid = typeof uidResponse.data === "number" && Number.isSafeInteger(uidResponse.data)
    ? uidResponse.data.toLocaleString("en-GB") : "—";

  const user = userResponse.data.user;
  const providers = Array.isArray(user?.app_metadata?.providers)
    ? user.app_metadata.providers.filter((provider): provider is string => typeof provider === "string")
    : typeof user?.app_metadata?.provider === "string" ? [user.app_metadata.provider] : [];
  const discordConnected = discordPresenceSettings.safeParse(discordResponse.data);
  const onboardingData = onboardingResponse.data as { current_step?: unknown; completed?: unknown; dismissed?: unknown } | null;
  const onboardingProgress = !onboardingResponse.error && onboardingData
    && Number.isInteger(onboardingData.current_step)
    && typeof onboardingData.completed === "boolean"
    && typeof onboardingData.dismissed === "boolean"
    ? { current_step: onboardingData.current_step as number, completed: onboardingData.completed, dismissed: onboardingData.dismissed }
    : null;
  const googleConnected = providers.includes("google")
    || Boolean(user?.identities?.some((identity) => identity.provider === "google"));

  const completionItems = [
    { label: "Upload Avatar", done: Boolean(draft.avatar), href: studioHref("/studio/customize", selected) },
    { label: "Add Description", done: Boolean(draft.bio.trim()), href: studioHref("/studio/customize", selected) },
    { label: "Configure Discord Presence", done: discordConnected.success && discordConnected.data.connected, href: studioHref("/studio/discord", selected) },
    { label: "Add Social Links", done: draft.links.some((link) => !link.hidden), href: studioHref("/studio/links", selected) },
    { label: "Reach 10 recorded views", done: viewTotal >= 10, href: studioHref("/studio/analytics", selected) },
  ];
  const completed = completionItems.filter((item) => item.done).length;
  const percentage = Math.round(completed / completionItems.length * 100);
  const status = draft.published_revision === null ? "Draft · not published"
    : draft.revision === draft.published_revision ? "Live · up to date" : "Live · unpublished changes";
  const statusClass = draft.published_revision === null ? "is-draft"
    : draft.revision === draft.published_revision ? "is-live" : "is-changed";

  const devices = deviceAnalytics.success ? deviceAnalytics.data.map((row) => [row.device, row.views] as const) : [];
  const deviceTotal = devices.reduce((sum, [, count]) => sum + count, 0);
  let deviceCursor = 0;
  const deviceGradient = deviceTotal > 0
    ? devices.map(([, count], index) => {
      const start = deviceCursor;
      deviceCursor += count / deviceTotal * 100;
      return DEVICE_COLOURS[index % DEVICE_COLOURS.length] + " " + start.toFixed(2) + "% " + deviceCursor.toFixed(2) + "%";
    }).join(", ")
    : "#252a25";
  const viewsByDay = new Map(viewRows.filter((row) => row.day >= analyticsRangeStart("7d")).map((row) => [row.day, row]));
  const chartRows = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(Date.parse(analyticsRangeStart("7d") + "T00:00:00.000Z") + index * 86400000).toISOString().slice(0, 10);
    return viewsByDay.get(date) ?? { day: date, views: 0, clicks: 0 };
  });
  const hasRecentViews = viewRows.some((row) => row.day >= analyticsRangeStart("7d"));
  const chart = hasRecentViews ? profileChart(chartRows) : null;

  const publishedProfiles = plan.success ? plan.data.usage.publishedProfiles : null;
  const profileLimit = plan.success ? plan.data.quotas.profiles : null;
  const mediaUsed = plan.success ? plan.data.usage.mediaBytes : null;
  const mediaLimit = plan.success ? plan.data.quotas.mediaBytes : null;
  const pageHref = "/" + draft.username;

  return (
    <main className="shell studio-shell studio-overview studio-overview-v2">
      {params.logout === "failed" && <p className="message error" role="alert">Could not sign out. Try again.</p>}
      {params.deleted === "1" && <p className="message" role="status">Your profile was deleted. Its images are queued for removal.</p>}
      {params.restored === "1" && <p className="message" role="status">Version restored to your draft.</p>}

      <header className="studio-page-heading studio-overview-heading">
        <div>
          <p className="eyebrow">YOUR WORKSPACE</p>
          <h1>Overview</h1>
          <p className="muted">A clear view of your profile, performance and next steps.</p>
        </div>
        <div className="studio-page-heading-actions">
          <Link className="button" href={studioHref("/studio/analytics", selected)}>View analytics <span aria-hidden="true">↗</span></Link>
          <Link className="button primary" href={studioHref("/studio/builder", selected)}>Open Page Builder <span aria-hidden="true">↗</span></Link>
        </div>
      </header>

      <section className="studio-dashboard-profile-hero" aria-labelledby="studio-active-profile-title">
        <div className="studio-dashboard-profile-identity">
          <div className="studio-dashboard-profile-avatar" aria-hidden="true">{draft.username.slice(0, 1).toUpperCase()}</div>
          <div className="studio-dashboard-profile-copy">
            <p className="eyebrow">ACTIVE PROFILE</p>
            <h2 id="studio-active-profile-title">@{draft.username}</h2>
            {draft.published_revision !== null
              ? <Link href={pageHref} className="studio-dashboard-profile-url">{`snoozer.uk/${draft.username}`}</Link>
              : <span className="studio-dashboard-profile-url">{`snoozer.uk/${draft.username}`}</span>}
            <div className="studio-dashboard-profile-meta">
              <span className={"studio-dashboard-profile-status " + statusClass}><i aria-hidden="true"/>{status}</span>
              <span className="studio-dashboard-profile-uid">UID {uid}</span>
            </div>
          </div>
        </div>
        <div className="studio-dashboard-profile-actions">
          {draft.published_revision !== null
            ? <Link className="button" href={pageHref} target="_blank" rel="noreferrer">View live profile <span aria-hidden="true">↗</span></Link>
            : <Link className="button" href={studioHref("/studio/customize", selected)}>Customise profile <span aria-hidden="true">↗</span></Link>}
          <Link className="button primary" href={studioHref("/studio/builder", selected)}>Edit profile <span aria-hidden="true">→</span></Link>
        </div>
      </section>

      {onboardingProgress && <StudioSetupAssistant profileId={draft.profile_id} progress={onboardingProgress} />}

      <section className="studio-overview-stats studio-overview-kpis" aria-label="Profile performance summary">
        <article className="studio-stat-card">
          <span className="studio-stat-icon" aria-hidden="true">◉</span>
          <div>
            <span className="studio-stat-label">Recorded profile views</span>
            <strong>{viewTotal.toLocaleString("en-GB")}</strong>
            <small>Within your plan&apos;s analytics retention</small>
          </div>
        </article>
        <article className="studio-stat-card">
          <span className="studio-stat-icon" aria-hidden="true">↗</span>
          <div>
            <span className="studio-stat-label">Link clicks</span>
            <strong>{clickTotal.toLocaleString("en-GB")}</strong>
            <small>Within your plan&apos;s analytics retention</small>
          </div>
        </article>
        <article className="studio-stat-card">
          <span className="studio-stat-icon" aria-hidden="true">◷</span>
          <div>
            <span className="studio-stat-label">Views · last 7 days</span>
            <strong>{sevenDayViews.toLocaleString("en-GB")}</strong>
            <small>{canCompareSevenDays
              ? `${sevenDayDelta >= 0 ? "+" : ""}${sevenDayDelta.toLocaleString("en-GB")} against the previous 7 days`
              : "Previous week is outside your analytics retention"}</small>
          </div>
        </article>
        <article className="studio-stat-card">
          <span className="studio-stat-icon" aria-hidden="true">⌑</span>
          <div>
            <span className="studio-stat-label">Aliases</span>
            <strong>{aliases.success ? `${aliases.data.used} / ${aliases.data.limit}` : "—"}</strong>
            <small>{aliases.success ? `${Math.max(0, aliases.data.limit - aliases.data.used)} available` : "Alias data unavailable"}</small>
          </div>
        </article>
      </section>

      <section className="studio-dashboard-panel studio-dashboard-usage" aria-labelledby="studio-usage-title">
        <div className="studio-panel-heading">
          <div>
            <p className="eyebrow">ACCOUNT CAPACITY</p>
            <h2 id="studio-usage-title">Plan & usage</h2>
          </div>
          {plan.success && <span className="studio-dashboard-plan-pill">{planLabels[plan.data.plan]}</span>}
          <Link className="studio-dashboard-inline-link" href={studioHref("/studio/plan", selected)}>Manage plan <span aria-hidden="true">↗</span></Link>
        </div>
        {plan.success ? (
          <div className="studio-dashboard-usage-grid">
            <div className="studio-dashboard-usage-item">
              <div className="studio-dashboard-usage-heading">
                <span>Published profiles</span>
                <strong>{publishedProfiles?.toLocaleString("en-GB")} / {profileLimit?.toLocaleString("en-GB")}</strong>
              </div>
              <div className="studio-progress-track" role="progressbar" aria-label="Published profiles used" aria-valuemin={0} aria-valuemax={profileLimit ?? 0} aria-valuenow={publishedProfiles ?? 0}>
                <span style={{ width: usagePercent(publishedProfiles ?? 0, profileLimit ?? 0) + "%" }}/>
              </div>
            </div>
            <div className="studio-dashboard-usage-item">
              <div className="studio-dashboard-usage-heading">
                <span>Media storage</span>
                <strong>{formatBytes(mediaUsed ?? 0)} / {formatBytes(mediaLimit ?? 0)}</strong>
              </div>
              <div className="studio-progress-track" role="progressbar" aria-label="Media storage used" aria-valuemin={0} aria-valuemax={mediaLimit ?? 0} aria-valuenow={mediaUsed ?? 0}>
                <span style={{ width: usagePercent(mediaUsed ?? 0, mediaLimit ?? 0) + "%" }}/>
              </div>
            </div>
          </div>
        ) : (
          <p className="studio-dashboard-usage-unavailable" role="status">Plan usage is temporarily unavailable. Your existing plan and profile settings have not been changed.</p>
        )}
      </section>

      <div className="studio-overview-grid studio-overview-main-grid">
        <section className="studio-dashboard-panel studio-completion-panel" aria-labelledby="studio-checklist-title">
          <div className="studio-panel-heading">
            <div>
              <p className="eyebrow">PROFILE HEALTH</p>
              <h2 id="studio-checklist-title">Your checklist</h2>
              <p className="muted">Small steps to make your page ready for visitors.</p>
            </div>
            <strong className="studio-completion-percent">{percentage}% <small>complete</small></strong>
          </div>
          <div className="studio-progress-track" role="progressbar" aria-label="Profile checklist completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}>
            <span style={{ width: percentage + "%" }}/>
          </div>
          <div className="studio-completion-callout">
            <span aria-hidden="true">{completed === completionItems.length ? "✓" : "↗"}</span>
            <div>
              <strong>{completed === completionItems.length ? "Your profile checklist is complete" : "Keep building your profile"}</strong>
              <p>{completed === completionItems.length
                ? "Your page has the essentials in place. You can keep refining it whenever you like."
                : `${completionItems.length - completed} steps left. Choose a task to jump straight to the right setting.`}</p>
            </div>
          </div>
          <ul className="studio-completion-list">
            {completionItems.map((item) => <li key={item.label}>
              <span className={item.done ? "is-complete" : ""} aria-hidden="true">{item.done ? "✓" : "○"}</span>
              <span>{item.label}</span>
              {!item.done && <Link href={item.href}>Complete <span aria-hidden="true">↗</span></Link>}
            </li>)}
          </ul>
        </section>

        <aside className="studio-dashboard-panel studio-manage-panel studio-dashboard-actions" aria-labelledby="studio-quick-actions-title">
          <p className="eyebrow">QUICK ACTIONS</p>
          <h2 id="studio-quick-actions-title">Manage your profile</h2>
          <Link href={studioHref("/studio/builder", selected)}><span>▧</span>Page Builder <b>↗</b></Link>
          <Link href={studioHref("/studio/customize", selected)}><span>✧</span>Appearance <b>↗</b></Link>
          <Link href={studioHref("/studio/links", selected)}><span>↗</span>Manage links <b>↗</b></Link>
          <Link href={studioHref("/studio/image-host", selected)}><span>▧</span>Media Library <b>↗</b></Link>
          <Link href={studioHref("/studio/history", selected)}><span>◷</span>Publish History <b>↗</b></Link>
          <div className="studio-dashboard-connections">
            <div className="studio-dashboard-connections-heading">
              <div><strong>Connections</strong><span>Sign-in identity and profile integration status</span></div>
              <Link href={studioHref("/studio/account", selected)} aria-label="Open account connections">Manage</Link>
            </div>
            <div className="studio-connection-status">
              <span>Discord Presence</span>
              <strong className={discordConnected.success && discordConnected.data.connected ? "is-connected" : ""}>
                {discordConnected.success && discordConnected.data.connected ? "Configured" : "Not configured"}
              </strong>
              <Link href={studioHref("/studio/discord", selected)} aria-label="Discord Presence settings">↗</Link>
            </div>
            <div className="studio-connection-status">
              <span>Google sign-in</span>
              <strong className={googleConnected ? "is-connected" : ""}>{googleConnected ? "Connected" : "Not connected"}</strong>
              {googleConnected
                ? <Link href={studioHref("/studio/account", selected)} aria-label="Google sign-in settings">↗</Link>
                : <form action={linkGoogleIdentity}><button type="submit">Connect</button></form>}
            </div>
          </div>
        </aside>
      </div>

      <section className="studio-dashboard-panel studio-overview-analytics studio-dashboard-performance" aria-labelledby="studio-performance-title">
        <div className="studio-panel-heading">
          <div>
            <p className="eyebrow">PROFILE PERFORMANCE</p>
            <h2 id="studio-performance-title">Last 7 days</h2>
            <p className="muted">Recorded views and broad device categories. These are event totals, not unique people.</p>
          </div>
          <Link className="button small" href={studioHref("/studio/analytics", selected)}>Full analytics <span aria-hidden="true">↗</span></Link>
        </div>
        <div className="studio-video-analytics-grid">
          <section className="studio-video-analytics-card" aria-labelledby="studio-device-title">
            <h3 id="studio-device-title">Visitor devices</h3>
            <div className="studio-device-chart-wrap">
              <div className="studio-device-donut" role="img"
                aria-label={deviceTotal > 0 ? devices.map(([device, count]) => deviceLabel(device) + " " + count).join(", ") : "No visitor device data yet"}
                style={{ background: "conic-gradient(" + deviceGradient + ")" }}>
                <div className="studio-device-donut-copy"><strong>{deviceTotal.toLocaleString("en-GB")}</strong><span>Recorded views</span></div>
              </div>
            </div>
            <div className="studio-device-legend">
              {devices.length ? devices.map(([device, count], index) => <span key={device}>
                <i style={{ background: DEVICE_COLOURS[index % DEVICE_COLOURS.length] }}/>{deviceLabel(device)} {count.toLocaleString("en-GB")}
              </span>) : <span>No device data available yet</span>}
            </div>
            {deviceResponse.error && <p className="message error" role="alert">Visitor device data could not be loaded right now.</p>}
            <p className="muted">Recorded profile views across the last 7 UTC calendar days.</p>
          </section>
          <section className="studio-video-analytics-card" aria-labelledby="studio-views-title">
            <h3 id="studio-views-title">Profile views</h3>
            {viewsResponse.error && <p className="message error" role="alert">Profile views could not be loaded right now.</p>}
            {chart ? <div className="studio-profile-chart">
              <svg viewBox="0 0 1000 200" role="img" aria-label={"Profile views from " + chart.first + " to " + chart.last}>
                {[25, 95, 165].map((y) => <line key={y} className="chart-grid" x1="18" y1={y} x2="982" y2={y}/>)}
                <path className="chart-area" d={chart.area}/>
                <path className="chart-line" d={chart.line}/>
              </svg>
              <div className="studio-profile-chart-dates"><span>{chart.first}</span><span>{chart.last}</span></div>
            </div> : <div className="studio-device-chart-wrap"><div className="studio-empty-state">
              <strong>No profile views yet</strong><span>Views will appear here when visitors allow analytics on your published profile.</span>
            </div></div>}
            <p className="muted">Consented profile views across the last 7 UTC calendar days; dates without views show as zero.</p>
          </section>
        </div>
      </section>
    </main>
  );
}
