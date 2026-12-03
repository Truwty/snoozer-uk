import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { providerStatuses } from "@/lib/owner/provider-status";
import { getRenderServiceSnapshot } from "@/lib/owner/render-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Infrastructure centre", robots: { index: false, follow: false } };

const cronSchema=z.object({
  jobs:z.array(z.object({jobid:z.number(),jobname:z.string(),schedule:z.string(),active:z.boolean(),username:z.string()})),
  recent_runs:z.array(z.object({jobname:z.string(),status:z.string(),started_at:z.string(),finished_at:z.string().nullable()})),
});

const healthSchema = z.object({
  active_sessions: z.number(), verified_accounts: z.number(), new_accounts_24h: z.number(),
  active_restrictions: z.number(), open_cases: z.number(), latest_admin_action: z.string().nullable(),
});

const date = (value?: string | null) => value
  ? new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/London"}).format(new Date(value))
  : "Not recorded";

function State({ value }: { value: string }) {
  const warning = ["unavailable","degraded","offline","failed","not_configured","unknown"].includes(value.toLowerCase());
  return <span className={warning ? "owner-feature-state" : "owner-feature-state is-enabled"}>{value.replaceAll("_"," ")}</span>;
}

export default async function OwnerInfrastructurePage() {
  const { client } = await requireOwner();
  const [healthResult, cronResult, render, providers] = await Promise.all([
    client.rpc("owner_system_health"),
    client.rpc("owner_cron_jobs_snapshot"),
    getRenderServiceSnapshot(),
    providerStatuses(),
  ]);
  const health = healthSchema.safeParse(healthResult.data);
  const cron = cronSchema.safeParse(cronResult.data);

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">PLATFORM OPERATIONS / INFRASTRUCTURE</p><h1>Infrastructure centre</h1>
        <p className="muted">Read-only operational visibility for the main Render service, application health and provider status. Provider credentials and secret values are never displayed.</p></div>
      <Link className="button" href="/owner/system">Detailed system diagnostics</Link>
    </header>

    <section className="panel stack">
      <div className="owner-section-heading"><div><p className="eyebrow">RENDER / MAIN APPLICATION</p><h2>Production web service</h2></div><State value={render.state}/></div>
      {render.state === "not_configured"
        ? <p className="muted">The Render API integration is not configured in the application runtime. The provider service remains accessible through the Render dashboard. Add a read-only RENDER_API_KEY to enable live service and deployment metadata.</p>
        : render.state === "unavailable"
          ? <p role="alert">{render.reason}</p>
          : render.service
            ? <>
                <div className="owner-dashboard-metrics">
                  <article className="owner-dashboard-metric"><span>Service</span><strong>{render.service.name ?? "Main application"}</strong><small>{render.service.type ?? "Service type unavailable"}</small></article>
                  <article className="owner-dashboard-metric"><span>Plan / region</span><strong>{[render.service.plan,render.service.region].filter(Boolean).join(" · ") || "Unavailable"}</strong><small>Render provider configuration</small></article>
                  <article className="owner-dashboard-metric"><span>Health-check path</span><strong>{render.service.healthCheckPath ?? "Not configured"}</strong><small>Provider-reported configuration</small></article>
                  <article className="owner-dashboard-metric"><span>Service URL</span><strong>{render.service.url ?? "Unavailable"}</strong><small>Provider-reported hostname</small></article>
                </div>
                <p className="owner-dashboard-footnote">Service configuration last updated {date(render.service.updatedAt)} · API snapshot checked {date(render.checkedAt)}</p>
              </>
            : <p role="alert">Render returned no validated service details.</p>}
      {render.latestDeploy && <div className="owner-feature-record">
        <div className="owner-feature-record-heading"><div><strong>Latest deployment</strong><small>{render.latestDeploy.id ?? "Deployment identifier unavailable"}</small></div><State value={render.latestDeploy.status ?? "unknown"}/></div>
        <p>{render.latestDeploy.commitMessage ?? "No commit message was returned."}</p>
        <small className="owner-dashboard-footnote">Commit {render.latestDeploy.commitId ?? "unavailable"} · Started {date(render.latestDeploy.createdAt)} · Finished {date(render.latestDeploy.finishedAt)}</small>
      </div>}
      <div className="actions"><a className="button" href={render.dashboardUrl} target="_blank" rel="noreferrer">Open Render dashboard ↗</a></div>
    </section>

    <section className="panel stack">
      <div><p className="eyebrow">SUPABASE / APPLICATION</p><h2>Application and database signals</h2></div>
      {healthResult.error || !health.success
        ? <p role="alert">The protected application health read model is unavailable. No healthy status has been inferred.</p>
        : <div className="owner-dashboard-metrics">
            <article className="owner-dashboard-metric"><span>Active sessions</span><strong>{health.data.active_sessions.toLocaleString("en-GB")}</strong><small>Owner health snapshot</small></article>
            <article className="owner-dashboard-metric"><span>Verified accounts</span><strong>{health.data.verified_accounts.toLocaleString("en-GB")}</strong><small>Verified account inventory</small></article>
            <article className="owner-dashboard-metric"><span>New accounts · 24h</span><strong>{health.data.new_accounts_24h.toLocaleString("en-GB")}</strong><small>Recent registration activity</small></article>
            <article className="owner-dashboard-metric"><span>Open moderation cases</span><strong>{health.data.open_cases.toLocaleString("en-GB")}</strong><small>Current case inventory</small></article>
          </div>}
      <p className="owner-dashboard-footnote">This is the existing authenticated Owner health projection, not a direct database performance monitor. Query telemetry, migrations and advisor findings remain subject to Supabase provider/API permissions.</p>
      <div className="actions">
        <a className="button" href="https://supabase.com/dashboard/project/edgptbiwswcdmmxzwhxv" target="_blank" rel="noreferrer">Open Supabase project ↗</a>
        <Link className="button" href="/owner/status">Status and incident management</Link>
      </div>
    </section>

    <section className="panel stack">
      <div><p className="eyebrow">SCHEDULING / POSTGRES</p><h2>Scheduled database jobs</h2></div>
      {cronResult.error || !cron.success
        ? <p role="alert">The protected cron inventory is unavailable. No job state has been inferred.</p>
        : <>
            <div className="owner-dashboard-metrics">
              <article className="owner-dashboard-metric"><span>Snoozer jobs</span><strong>{cron.data.jobs.length.toLocaleString("en-GB")}</strong><small>Latest bounded schedule inventory</small></article>
              <article className="owner-dashboard-metric"><span>Active schedules</span><strong>{cron.data.jobs.filter(job=>job.active).length.toLocaleString("en-GB")}</strong><small>PostgreSQL cron configuration</small></article>
              <article className="owner-dashboard-metric"><span>Recent runs</span><strong>{cron.data.recent_runs.length.toLocaleString("en-GB")}</strong><small>Latest 50 run records</small></article>
              <article className="owner-dashboard-metric"><span>Recent failures</span><strong>{cron.data.recent_runs.filter(run=>run.status!=="succeeded").length.toLocaleString("en-GB")}</strong><small>Non-success statuses in the returned sample</small></article>
            </div>
            {cron.data.jobs.length===0 ? <p className="muted">No Snoozer cron jobs were returned.</p> : <div className="owner-profiles-list"><table><thead><tr><th>Job</th><th>Schedule</th><th>State</th><th>Database role</th></tr></thead><tbody>
              {cron.data.jobs.map(job=><tr key={job.jobid}><td><code>{job.jobname}</code></td><td>{job.schedule}</td><td>{job.active?"Active":"Disabled"}</td><td>{job.username}</td></tr>)}
            </tbody></table></div>}
            {cron.data.recent_runs.length>0 && <div className="owner-profiles-list"><table><thead><tr><th>Recent run</th><th>Status</th><th>Started</th><th>Finished</th></tr></thead><tbody>
              {cron.data.recent_runs.map((run,index)=><tr key={run.jobname+"-"+run.started_at+"-"+index}><td>{run.jobname}</td><td>{run.status}</td><td>{date(run.started_at)}</td><td>{date(run.finished_at)}</td></tr>)}
            </tbody></table></div>}
          </>}
    </section>

    <section className="panel stack">
      <div><p className="eyebrow">THIRD-PARTY PROVIDERS</p><h2>Public provider status</h2></div>
      <p className="muted">Public status-page information does not prove the health of Snoozer&apos;s own service, account, credentials or integration.</p>
      {providers.map(provider=><article className="owner-feature-record" key={provider.provider}>
        <div className="owner-feature-record-heading"><strong>{provider.provider}</strong><State value={provider.indicator}/></div>
        <p>{provider.description}</p>
        <small>{provider.checked_at ? "Checked "+date(provider.checked_at) : "Check time unavailable"}</small>
        <a href={provider.url} target="_blank" rel="noreferrer">Open provider status ↗</a>
      </article>)}
    </section>

    <section className="panel stack">
      <h2>Operations shortcuts</h2>
      <div className="owner-quick-links">
        <Link href="/owner/discord">Discord worker and queue diagnostics <span>↗</span></Link>
        <Link href="/owner/yapper">Yapper worker and queue diagnostics <span>↗</span></Link>
        <Link href="/owner/announcements">Community delivery receipts <span>↗</span></Link>
        <Link href="/owner/system">Email, notices and provider diagnostics <span>↗</span></Link>
        <Link href="/owner/audit">Administrative audit history <span>↗</span></Link>
      </div>
    </section>
  </main>;
}
